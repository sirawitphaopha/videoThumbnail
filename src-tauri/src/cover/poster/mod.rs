//! หน้าใส่โปสเตอร์ (แผนขั้น 4 · สเปกข้อ 7) · คำสั่งของหน้าจอทั้งหมดอยู่ที่นี่ งานรูปอยู่ poster_image.rs
//! ① MKV อยู่แล้ว → เปลี่ยนแค่รูปแนบด้วย mkvpropedit (เช็กก่อนว่าไฟล์ไม่ถูกเปิดอยู่)
//! ② ไฟล์อื่น → mkvmerge ห่อเป็นไฟล์ .partial ในโฟลเดอร์เดียวกัน → ตรวจเทียบต้นทาง → เปลี่ยนเป็นไฟล์จริง
//! ③ ส่งออก MP4 → ffmpeg ไม่แปลงภาพเสียงใหม่ ปกติดป้ายภาพปก · แทร็กที่ MP4 ใส่ไม่ได้ต้องบอกก่อน
//! 🔴 ไฟล์เดิมไม่ถูกแตะจนกว่าไฟล์ใหม่ตรวจผ่าน · ย้ายทุกครั้งใช้ move_no_replace ไม่เขียนทับ (TECH-REVIEW ข้อ 1)
//! 🔴 กดหยุดกลางทาง ไฟล์ที่ทำค้างถูกลบ ไฟล์เดิมไม่ถูกแตะ · เครื่องมือตายตามโปรแกรมด้วย Job Object
//! 🔴 MKVToolNix ตอบรหัส 1 = สำเร็จแต่มีคำเตือน · ffmpeg ใช้ -n ไม่ใช้ -y (TECH-REVIEW ข้อ 2 ข้อ 3)

use crate::app::finish::{Output, Trouble};
use crate::app::lock::LockExt;
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use image::RgbImage;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::app::outfile::{
    ApplyProblem, Counts, Run, StreamInfo, cancelled, count, drive_letter, duration_of, eta, fail,
    ffprobe_json, finish_output, free_space, has_attached_pic, kind_word, mkv_attachments,
    run_live, scopeguard, streams_of,
};
use crate::app::tools::tool_succeeded;
use crate::cover::poster_image::{self as pi, Geometry};
use crate::cover::rename::{self, RenameProblem};

// ---------------------------------------------------------------- ที่เก็บสถานะของหน้า

#[derive(Clone)]
struct Source {
    img: Arc<RgbImage>,
}

#[derive(Default)]
pub struct PosterState {
    source: Mutex<Option<Source>>,
    /// ผลหมุน ครอป ย่อ ของค่าล่าสุด · เลื่อนแถบคุณภาพไม่ต้องคิดรูปใหม่ เข้ารหัสใหม่อย่างเดียว
    /// รูปที่ทำแล้ว · จำคู่กับค่าย่อรูปที่ใหญ่เกินตอนทำ เปลี่ยนสวิตช์แล้วทำใหม่
    rendered: Mutex<Rendered>,
    /// รูปที่กด ใช้รูปนี้ แล้ว (ไบต์ที่จะแนบจริง)
    chosen: Mutex<Option<(Vec<u8>, String)>>,
    /// ไฟล์ภาพตัวอย่างที่โปรแกรมสร้าง แยกตามชนิด สร้างใหม่แล้วลบของเก่า ไม่ให้กองในเครื่อง
    previews: Mutex<HashMap<String, PathBuf>>,
    thumbs: Mutex<HashMap<String, FolderImage>>,
    /// ที่เก็บรูปของช่องปกในหน้าเสียงและซับ แยกจากของหน้าใส่โปสเตอร์ · ครอปรูปในหน้าหนึ่งไม่ทับรูปที่ค้างในอีกหน้า
    m_source: Mutex<Option<Source>>,
    m_rendered: Mutex<Rendered>,
    /// รูปที่กดใช้ไว้ก่อนเปิดรูปใหม่ ยกเลิกหน้าครอปของรูปใหม่แล้วคืนได้ (AUDIT ข้อ 42)
    prev: Mutex<Option<prev::Prev>>,
    cancel: AtomicBool,
    running: AtomicBool,
}

impl PosterState {
    fn keep_preview(&self, kind: &str, p: PathBuf) {
        if let Some(old) = self.previews.lock_or_recover().insert(kind.to_string(), p) {
            let _ = std::fs::remove_file(old);
        }
    }
}

struct Dirs {
    tools: PathBuf,
    work: PathBuf,
    previews: PathBuf,
}

fn dirs(app: &AppHandle) -> Result<Dirs, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(Dirs {
        tools: crate::app::tools::tools_dir(app)?,
        work: local.join("tmp"),
        previews: local.join("previews"),
    })
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FolderImage {
    path: String,
    name: String,
    ext: String,
    width: u32,
    height: u32,
    thumb: Option<String>,
    attachable: bool,
    error: Option<String>,
}

// ---------------------------------------------------------------- ไฟล์หนัง

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MovieInfo {
    path: String,
    name: String,
    ext: String,
    /// เปลี่ยนแค่รูปแนบได้ ไม่ต้องห่อใหม่ · ดูข้างในไฟล์ด้วย ไม่ใช่แค่นามสกุล
    takes_cover: bool,
    size: u64,
    duration: Option<f64>,
    width: u64,
    height: u64,
    streams: Vec<StreamInfo>,
    counts: Counts,
    /// ที่ว่างในไดรฟ์ของไฟล์นี้
    free: u64,
    drive: String,
}

/// ข้อมูลไฟล์หนังสำหรับการ์ด 1 และคำเตือน MP4
#[tauri::command]
pub async fn poster_inspect(app: AppHandle, path: String) -> Result<MovieInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let p = PathBuf::from(&path);
        let ext = p
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if !crate::app::library::ACCEPTED.contains(&ext.as_str()) {
            return Err(format!("ไฟล์ .{ext} ใช้ไม่ได้"));
        }
        crate::app::library::can_mux(&ext)?;
        let size = std::fs::metadata(&p)
            .map_err(|_| "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string())?
            .len();
        let j = ffprobe_json(&d.tools, &p)?;
        let streams = streams_of(&j);
        let v = j["streams"]
            .as_array()
            .and_then(|a| {
                a.iter()
                    .find(|s| {
                        s["codec_type"] == "video"
                            && s["disposition"]["attached_pic"].as_i64() != Some(1)
                    })
                    .cloned()
            })
            .unwrap_or(Value::Null);
        let dir = p.parent().unwrap_or(Path::new(""));
        Ok(MovieInfo {
            name: p
                .file_stem()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            ext,
            takes_cover: takes_cover(&p),
            size,
            duration: duration_of(&j),
            width: v["width"].as_u64().unwrap_or(0),
            height: v["height"].as_u64().unwrap_or(0),
            counts: count(&streams),
            streams,
            free: free_space(dir),
            drive: drive_letter(dir),
            path,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- เครื่องช่วยฝั่ง Windows (ย้ายไป outfile.rs แล้ว)

/// ตัวหลอกที่ว่างในไดรฟ์ ใช้ในเทส (0 = ไม่หลอก) · ตัวติดตั้งจริงตั้งค่านี้ไม่ได้
#[cfg(debug_assertions)]
#[tauri::command]
pub fn dev_fake_free(bytes: u64) {
    crate::app::outfile::FAKE_FREE.store(bytes, Ordering::SeqCst);
}

/// เช็กชื่อไฟล์ใหม่ตอนพิมพ์ในหน้าใส่โปสเตอร์ · ไม่มีปัญหาคืนค่าว่าง · ตอนกดเริ่มเช็กซ้ำอีกรอบใน apply
/// ทำนอกเธรดหน้าจอ ไดรฟ์หนังหลับแล้วพิมพ์ไม่ค้าง (BUGS ข้อ 601.5)
#[tauri::command(async)]
pub fn poster_check_name(path: &str, output: Output, name: &str) -> Option<RenameProblem> {
    let src = PathBuf::from(&path);
    match new_target(&src, output, Some(name)) {
        Err(p) => Some(p),
        Ok(target) => target_problem(&src, &target),
    }
}

#[tauri::command]
pub fn poster_cancel(st: State<'_, PosterState>) {
    st.cancel.store(true, Ordering::SeqCst);
}

/// ใส่โปสเตอร์ตามที่เลือก · คืนผลเมื่อเสร็จ ความคืบหน้าส่งทางเหตุการณ์ poster-progress
#[tauri::command]
pub async fn poster_apply(app: AppHandle, req: ApplyReq) -> Result<ApplyResult, ApplyProblem> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<PosterState>();
        // ธงคืนเองตอนออกจากขอบเขต รวมตอนงานใส่ปกพังกลางทาง (AUDIT 2026-12-12 ข้อ 39 · เดิมคืนหลังบรรทัด apply พังครั้งเดียวปุ่มค้างจนปิดโปรแกรม)
        let Some(_running) = crate::app::lock::Running::take(&st.running) else {
            return Err(fail(
                Trouble::Other,
                "กำลังใส่โปสเตอร์อีกเรื่องอยู่",
                vec!["รอให้เสร็จก่อน".into()],
            ));
        };
        st.cancel.store(false, Ordering::SeqCst);
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        apply(&app, &req, &jobs)
    })
    .await
    .map_err(|e| fail(Trouble::Other, "ใส่โปสเตอร์ไม่สำเร็จ", vec![e.to_string()]))?
}

/// เวลารอ mkvpropedit ตอนแก้ไฟล์ต้นฉบับตรง ๆ · MKVToolNix GUI ไม่ตัดเลย ตั้ง 6 ชั่วโมงกันค้างตลอดไป (AUDIT 2026-12-12 ข้อ 38 · เดิม 5 นาที ไดรฟ์ช้าโดนตัดกลางคัน)
pub(crate) const PROPEDIT_LIMIT: Duration = Duration::from_secs(6 * 3600);
/// ข้อความต่อท้ายเมื่อ mkvpropedit หยุดกลางทาง
pub(crate) const PROPEDIT_CUT: &str =
    "mkvpropedit หยุดกลางทาง ไฟล์หนังอาจถูกแก้ไปบางส่วนแล้ว ตรวจไฟล์นี้ในหน้าตรวจไฟล์ก่อนใช้";

mod apply;
pub use apply::*;
mod apply_cover;
use apply_cover::{ApplyJob, replace_cover};
mod apply_new;
mod attached;
mod precheck;
mod propedit;
pub(crate) use precheck::{mp4_refusal, new_target, takes_cover, target_problem};
/// แผนแก้ไฟล์แนบ (AUDIT-2026-12-12 ข้อ 81) กับปกเดิมที่เก็บไว้ (ข้อ 77)
mod cover_plan;
mod folder;
mod picture;
mod prev;
pub use folder::*;
pub use picture::*;
pub mod oldcover;
pub use oldcover::*;
mod oldcover_files;
pub(crate) use oldcover_files::*;
mod oldcover_list;
pub use oldcover_list::*;

#[cfg(test)]
mod name_tests;

#[cfg(test)]
mod state_tests;

/// ลองกับไฟล์หนังสั้นที่สร้างเอง (BUGS ข้อ 840.5)
#[cfg(test)]
mod apply_tests;
#[cfg(test)]
mod oldcover_files_tests;

#[cfg(test)]
#[path = "cover_plan_tests.rs"]
mod cover_plan_tests;

#[cfg(test)]
#[path = "oldcover_tests.rs"]
mod oldcover_tests;

/// ภาพปกที่วาดไว้แล้ว ค่าครอป ภาพ ขนาด และธง (clippy type_complexity BUGS ข้อ 500.7)
type Rendered = Option<(Geometry, Arc<RgbImage>, (u32, u32), bool)>;
