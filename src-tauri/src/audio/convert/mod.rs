//! แปลงไฟล์เสียงเป็นคิวที่หน้ากราฟเสียง (แผนเสียงและซับ ขั้น 8 · มอคอัปหัวข้อ 7)
//! หน้าจอถือคิว (src/lib/convertJob.ts) เรียก convert_one ทีละไฟล์ตามลำดับ · หยุดทั้งคิว = convert_cancel แล้วหน้าจอไม่เรียกไฟล์ถัดไป
//! ไฟล์ใหม่วางข้างไฟล์เดิม หรือโฟลเดอร์ที่เลือก ชื่อเดิมนามสกุลใหม่ ชื่อชนต่อท้าย (2) ไม่เขียนทับ · ไฟล์เดิมไม่ถูกแตะ
//! ทำงานลงไฟล์ .partial ข้างปลายทาง ตรวจด้วย ffprobe ผ่านแล้วค่อยย้ายชื่อแบบไม่เขียนทับ · หยุดหรือพัง ไฟล์ทำค้างลบเอง
//! ข้อมูลเพลงกับรูปปกติดไป · FLAC MP3 M4A ให้ ffmpeg ใส่หลังแปลง · Opus ส่งให้ opusenc ตอนแปลง
//! WavPack Monkey's Audio TAK เขียนแท็ก APEv2 เอง (ape.rs) · AC-3 ไม่มีที่เก็บ บอกในผล

use crate::app::finish::Trouble;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::app::outfile::{
    ApplyProblem, drive_letter, fail, fmt_gb, free_name, free_space, scopeguard,
};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::audio::encode::{self, EncodeSpec};

#[derive(Default)]
pub struct ConvertState {
    cancel: AtomicBool,
    running: AtomicBool,
}

/// ถือธงกำลังแปลง · ย้ายไป app/lock.rs ให้งานใส่ปกใช้ด้วย (AUDIT ข้อ 116 · AUDIT 2026-12-12 ข้อ 39)
pub(crate) use crate::app::lock::Running;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    /// ชื่อกลาง title artist album album_artist date track disc genre composer comment replaygain_*
    pub key: String,
    pub value: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CoverInfo {
    /// mjpeg png bmp ตามที่ ffprobe เห็น
    pub codec: String,
    pub width: u32,
    pub height: u32,
    /// เลขสตรีมของรูปปกในไฟล์
    pub stream: u64,
}

/// ข้อมูลไฟล์เสียงหนึ่งไฟล์ในคิว · แทร็กเสียงที่เลือก (ค่าตั้งต้นแทร็กแรก)
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AudioFile {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub duration: f64,
    pub audio_only: bool,
    /// เลขสตรีมเสียงในไฟล์ (ffprobe) ที่จะแปลง
    pub stream: u64,
    /// ชื่อ codec ของ ffprobe เช่น flac pcm_s16le dts
    pub codec: String,
    pub profile: String,
    pub layout: String,
    pub channels: u32,
    pub rate: u32,
    pub bits: Option<u32>,
    /// ตัวอย่างเสียงเป็นทศนิยม · ดูจากแบบของตัวอย่าง ไม่ใช่ชื่อชนิด WavPack เป็นได้ทั้งสองแบบ (BUGS ข้อ 1526)
    pub float: bool,
    /// แทร็กนี้เริ่มช้ากว่าภาพของหนังกี่วินาที ติดลบคือเริ่มก่อน · ไฟล์เสียงล้วนเป็นศูนย์
    pub late: f64,
    pub bitrate: Option<u64>,
    pub tags: Vec<Tag>,
    /// ข้อมูลเพลงอยู่ในแทร็กเสียง (Ogg Opus Vorbis) ไม่ใช่ระดับไฟล์
    pub tags_in_stream: bool,
    pub cover: Option<CoverInfo>,
    /// ลำดับแทร็กเสียงที่แปลง นับจาก 0 · tracks จำนวนแทร็กเสียงทั้งไฟล์ ให้หน้าจอบอกว่าแปลงแทร็กไหน (AUDIT 12 พ.ย. 2569 ข้อ 22)
    pub track: usize,
    pub tracks: usize,
}

fn tools_of(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let work = local.join("tmp");
    std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    Ok((crate::app::tools::tools_dir(app)?, work))
}

/// ขนาดที่คาดจากการลองแปลงจริง (BUGS ข้อ 120)
/// เดิมแผงตั้งค่าเสียงคิดจากเสียงดิบคูณเปอร์เซ็นต์ตายตัว ไฟล์ FLAC 96 kHz ที่บีบได้แค่ 66% ขึ้นว่าเล็กลง 20% แต่แปลงจริงเล็กลง 0.9%
/// วิธีนี้ลองแปลงด้วยขั้นตอนเดียวกับงานแปลงจริง 4 ช่วง ช่วงละ 10 วินาที (กลางแต่ละส่วนสี่ของเพลง) แล้วคูณขยายตามความยาว · เพลงไม่เกิน 60 วินาทีแปลงทั้งเพลง
/// เทสกับไฟล์ในภาพ คลาดจากของจริงไม่เกิน 3% ใช้เวลาราว 0.4 วินาที (ผลเทสใน ROADMAP) · ไม่เขียนข้อมูลเพลงกับปกลงไฟล์ลอง ปกนับแยก (cover) เฉพาะหน้าแปลงเสียง
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SizeProbe {
    bytes: f64,
    cover: u64,
    whole: bool,
}

/// คำขอลองแปลงเพื่อคาดขนาด · หน้าจอส่ง { req: {...} } (BUGS ข้อ 983)
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SizeReq {
    pub path: String,
    pub stream: u64,
    pub spec: EncodeSpec,
    pub channels: Option<u32>,
    pub bits: Option<u32>,
    pub rate: Option<u32>,
    pub duration: f64,
    pub with_cover: bool,
}

#[tauri::command]
pub async fn convert_size_probe(app: AppHandle, req: SizeReq) -> Result<SizeProbe, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, work) = tools_of(&app)?;
        let src = PathBuf::from(&req.path);
        if !src.exists() {
            return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
        }
        let user = encode::user_dir(&app)?;
        let encs = encode::status(&tools, &user);
        let (bytes, whole) = size_probe(&work, &|n| encode::dir_for(&encs, &tools, n), &req)?;
        let cover = if req.with_cover {
            probe(&tools, &src)
                .ok()
                .and_then(|f| f.cover)
                .and_then(|c| cover_bytes(&tools, &src, c.stream).ok())
                .map_or(0, |b| b.len() as u64)
        } else {
            0
        };
        Ok(SizeProbe {
            bytes,
            cover,
            whole,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn convert_probe(
    app: AppHandle,
    path: String,
    track: Option<usize>,
) -> Result<AudioFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, _) = tools_of(&app)?;
        let p = PathBuf::from(&path);
        if !p.exists() {
            return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into());
        }
        probe_track(&tools, &p, track.unwrap_or(0))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CoverData {
    pub url: String,
    pub bytes: u64,
    pub codec: String,
    pub width: u32,
    pub height: u32,
}

/// โฟลเดอร์ที่ลากมาเข้าคิวแปลง ขยายเป็นไฟล์เสียงข้างใน ลึกสองชั้น (แผ่น 1 แผ่น 2) เรียงตามที่อยู่ ไฟล์ตรง ๆ ส่งต่อตามเดิม
/// (AUDIT ข้อ 115 · เดิมโฟลเดอร์เข้าคิวทั้งก้อน ได้แถวเดียวที่บอกว่าไฟล์เสียหรือไม่มีแทร็กเสียง) · ไม่เกิน 2,000 ไฟล์ต่อครั้ง
#[tauri::command(async)]
pub fn convert_expand(paths: Vec<String>, exts: Vec<String>) -> Vec<String> {
    expand_paths(&paths, &exts, 2000)
}

pub(crate) fn expand_paths(paths: &[String], exts: &[String], max: usize) -> Vec<String> {
    fn walk(dir: &Path, depth: u32, exts: &[String], out: &mut Vec<PathBuf>) {
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        let mut items: Vec<PathBuf> = rd.flatten().map(|e| e.path()).collect();
        items.sort_by_key(|p| p.to_string_lossy().to_lowercase());
        for p in items {
            if p.is_dir() {
                if depth > 0 {
                    walk(&p, depth - 1, exts, out);
                }
            } else if p
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|e| exts.iter().any(|x| x.eq_ignore_ascii_case(e)))
            {
                out.push(p);
            }
        }
    }
    let mut out = vec![];
    for p in paths {
        let pb = PathBuf::from(p);
        // โฟลเดอร์ที่อ่านไม่ได้เข้าคิวทั้งก้อน แถวนั้นบอกเหตุ เดิมหายไปเฉย ๆ (BUGS ข้อ 1534)
        if pb.is_dir() && std::fs::read_dir(&pb).is_ok() {
            let mut got = vec![];
            walk(&pb, 1, exts, &mut got);
            out.extend(got.into_iter().map(|g| g.to_string_lossy().to_string()));
        } else {
            out.push(p.clone());
        }
    }
    out.truncate(max);
    out
}

/// รูปปกของไฟล์ให้หน้าจอดู (data URL) · ไม่มีรูปปก = None
/// known = ข้อมูลปกที่ convert_probe อ่านไว้แล้ว ไม่ต้องอ่านไฟล์ซ้ำ (AUDIT ข้อ 24)
/// thumb = ย่อด้านยาวไม่เกินเท่านี้จุดสำหรับคิว (AUDIT ข้อ 114 · เดิมทุกแถวเก็บรูปเต็มขนาด 0.5 ถึง 3 MB ทั้งที่แสดง 40 จุด)
#[tauri::command]
pub async fn convert_cover(
    app: AppHandle,
    path: String,
    known: Option<CoverInfo>,
    thumb: Option<u32>,
) -> Result<Option<CoverData>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, _) = tools_of(&app)?;
        let p = PathBuf::from(&path);
        let c = match known {
            Some(c) => c,
            None => {
                let Some(c) = probe(&tools, &p)?.cover else {
                    return Ok(None);
                };
                c
            }
        };
        let b = cover_bytes(&tools, &p, c.stream)?;
        let small = thumb.and_then(|px| small_cover(&b, px));
        let (mime, data) = match &small {
            Some(s) => ("image/jpeg", s.as_slice()),
            None => (
                match c.codec.as_str() {
                    "png" => "image/png",
                    "bmp" => "image/bmp",
                    _ => "image/jpeg",
                },
                b.as_slice(),
            ),
        };
        Ok(Some(CoverData {
            url: format!("data:{mime};base64,{}", crate::audio::audiograph::b64(data)),
            bytes: b.len() as u64,
            codec: c.codec,
            width: c.width,
            height: c.height,
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ย่อรูปปกเป็น JPEG ด้านยาวไม่เกิน px · อ่านไม่ได้ได้ None ใช้รูปเต็มแทน
pub(crate) fn small_cover(bytes: &[u8], px: u32) -> Option<Vec<u8>> {
    let img = image::load_from_memory(bytes).ok()?.to_rgb8();
    let img = if img.width().max(img.height()) > px {
        image::DynamicImage::ImageRgb8(img)
            .thumbnail(px, px)
            .to_rgb8()
    } else {
        img
    };
    let mut out = std::io::Cursor::new(Vec::new());
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 85)
        .encode_image(&img)
        .ok()?;
    Some(out.into_inner())
}

// ---------------------------------------------------------------- แปลงหนึ่งไฟล์

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ConvReq {
    /// เลขแถวในคิวของหน้าจอ ส่งกลับมากับความคืบหน้า
    pub id: String,
    pub path: String,
    pub spec: EncodeSpec,
    /// โฟลเดอร์ที่เลือก · ไม่มี = ข้างไฟล์เดิม
    pub out_dir: Option<String>,
    /// ลำดับแทร็กเสียงที่แปลง นับจาก 0 · ไม่ส่ง = แทร็กแรก (AUDIT ข้อ 22)
    #[serde(default)]
    pub track: usize,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ConvResult {
    pub out: String,
    pub size: u64,
    pub src_size: u64,
    /// จำนวนช่องข้อมูลเพลงที่ใส่ในไฟล์ใหม่
    pub tags: usize,
    pub cover: bool,
    pub notes: Vec<String>,
    /// ตัวแปลงที่ใช้จริงพร้อมรุ่น เช่น opusenc libopus 1.6.1
    pub tool: String,
    /// คำสั่งที่รันจริง
    pub cmd: String,
    pub secs: f64,
    /// เสียงตรงกับต้นฉบับทุกบิตไหม (BUGS ข้อ 121) · None ไม่ได้เทียบ (แปลงแบบเสียคุณภาพ ต้นฉบับเสียคุณภาพ หรือตั้งให้เสียงเปลี่ยน) เหตุผลอยู่ same_note
    pub same: Option<bool>,
    pub same_note: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress {
    id: String,
    percent: f64,
    eta: Option<f64>,
    phase: String,
}

#[tauri::command]
pub fn convert_cancel(st: State<'_, ConvertState>) {
    st.cancel.store(true, Ordering::SeqCst);
}

/// แปลงไฟล์เดียว · คืนผลเมื่อเสร็จ · ความคืบหน้าส่งทางเหตุการณ์ convert-progress
#[tauri::command]
pub async fn convert_one(app: AppHandle, req: ConvReq) -> Result<ConvResult, ApplyProblem> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<ConvertState>();
        let Some(_running) = Running::take(&st.running) else {
            return Err(fail(
                Trouble::Other,
                "กำลังแปลงไฟล์อื่นอยู่",
                vec!["รอให้เสร็จก่อน".into()],
            ));
        };
        st.cancel.store(false, Ordering::SeqCst);
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        convert(&app, &req, &jobs)
    })
    .await
    .map_err(|e| fail(Trouble::Other, "แปลงไม่สำเร็จ", vec![e.to_string()]))?
}

/// ย้ายเสียงโดยไม่แปลง (แยกไฟล์ BUGS ข้อ 977.7)
mod remux;
mod run;
pub use remux::*;
/// ตรวจเสียงตรงต้นฉบับ (แยกไฟล์ BUGS ข้อ 977.7)
mod exact;
pub use exact::*;
use run::*;

#[cfg(test)]
mod tests;

/// อ่านข้อมูลไฟล์เสียง (แยกไฟล์ BUGS ข้อ 977.7)
mod probe;
pub use probe::*;
