//! ส่งออกซับเป็น PGS ซับแบบภาพของ Blu-ray ไฟล์ .sup (BUGS ข้อ 118)
//! พี่กันสั่ง "เพิ่มระบบส่งออกเป็นซับ PGS ได้ ส่งจาก ass นี่เเหละ" · "เราต้องการสิ่งที่ดีที่สุด … มันมีข้อจำกัดก็ต้องเตือนด้วย"
//! ffmpeg ที่แนบมามีแค่ตัวเขียนไฟล์ .sup ไม่มีตัวสร้างภาพ PGS จึงทำเองทั้งหมด (ผลค้นใน docs/research/pgs-ส่งออกจาก-ass.md)
//!   ① หาจุดที่ภาพซับเปลี่ยน คือเวลาเริ่มกับเวลาจบของทุกบรรทัด บรรทัดที่มีเอฟเฟกต์เคลื่อนไหว (\move \fad \fade \t คาราโอเกะ) เพิ่มทุกเฟรมของหนัง
//!   ② วาดซับแต่ละช่วงด้วย libass ใน ffmpeg ตัวเดียวกับภาพนิ่งในหน้าแก้ซับ (subshot.rs) บนพื้นโปร่งใส ขนาดเท่าภาพหนัง ซับจึงหน้าตาเหมือนตอนเล่น
//!      ffmpeg รันทีละชุดไม่เกิน 64 ภาพ (BATCH) ตั้งเวลาของแต่ละภาพด้วย setpts ภาพไหลออกมาเป็นไบต์ RGBA อ่านทีละภาพ ไม่เก็บทั้งเรื่องในหน่วยความจำ
//!   ③ หากรอบภาพจากแถวที่มีซับ ซับคนละที่ (บทพูดล่างกับป้ายบน) แยกเป็นสองกรอบ มาตรฐาน Blu-ray ให้ไม่เกินสองกรอบ ที่เกินรวมกรอบที่ใกล้กัน
//!   ④ ลดสีให้เหลือไม่เกิน 255 สีต่อภาพ (สีที่ 0 คือโปร่งใส) ด้วย median cut นับสีพร้อมความโปร่งใส · สีเปลี่ยนจาก RGB เป็น YCbCr แบบ BT.709 (ภาพสูงเกิน 576) หรือ BT.601
//!   ⑤ เขียนส่วนของ PGS ตามมาตรฐาน PCS WDS PDS ODS END ทุกภาพเป็นจุดเริ่มชุดใหม่ (Epoch Start) แบบ BDSup2Sub ช่วงที่ไม่มีซับเขียนชุดล้างจอ
//!      ภาพที่เหมือนภาพก่อนหน้าทุกจุดไม่เขียนซ้ำ ภาพบีบแบบ RLE ของ PGS ภาพใหญ่เกินหนึ่งส่วนแบ่งเป็นหลายส่วน
//! เขียนลง .partial ก่อน แล้วเปลี่ยนชื่อแบบห้ามทับ ไฟล์ปลายทางมีอยู่แล้วตอบ exists ให้หน้าจอถามตั้งชื่อใหม่ ไม่แตะไฟล์หนังและไฟล์ซับ

use std::collections::HashMap;
use std::ffi::OsString;
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdout, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::app::tools::{tool_command, tools_dir};
use crate::subtitle::subdoc::SubDoc;

static STOP: AtomicBool = AtomicBool::new(false);
/// ภาพต่อหนึ่งรอบของ ffmpeg · นิพจน์ setpts ต่อด้วย + ได้ไม่ถึง 100 ส่วน (99 ผ่าน 100 ล้ม "Cannot allocate memory" ลองแล้ว 14 พ.ย. 2569)
/// เดิม 250 ซับที่มีเอฟเฟกต์เคลื่อนไหวรวมเกิน 99 ภาพส่งออกไม่ได้ (เทส export_long_animation_over_100_frames)
const BATCH: usize = 64;

// ---------------------------------------------------------------- วาดด้วย ffmpeg

#[derive(Serialize, Clone)]
struct Progress<'a> {
    done: usize,
    total: usize,
    phase: &'a str,
}

#[tauri::command]
pub fn pgs_cancel() {
    STOP.store(true, Ordering::SeqCst);
}

/// ส่งออก · คืนจำนวนภาพ ภาพที่ลดสี ภาพที่รวมกรอบ ขนาดไฟล์ · หยุดกลางทางลบไฟล์ครึ่งทางแล้วตอบ stopped
#[tauri::command]
pub async fn pgs_export(app: AppHandle, doc: SubDoc, req: PgsReq) -> Result<PgsOut, String> {
    STOP.store(false, Ordering::SeqCst);
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    // นับเป็นงาน ปิดโปรแกรมกลางทางต้องถามก่อน (BUGS ข้อ 1526)
    let job = app
        .state::<std::sync::Arc<crate::app::jobs::Jobs>>()
        .start();
    tauri::async_runtime::spawn_blocking(move || {
        let _job = job;
        let r = export(&tools, &work, &doc, &req, &|done, total, phase| {
            let _ = app.emit("pgs-progress", Progress { done, total, phase });
        })?;
        crate::app::actlog::note("ส่งออกซับเป็น PGS", &format!("{} ({} ภาพ)", r.path, r.images));
        Ok(r)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ไฟล์ที่ตัวแปลงภายนอกกำลังทำ ข้างปลายทาง · จดทะเบียนไว้ ไฟดับหรือปิดโปรแกรมแล้วเปิดใหม่ลบให้ ไม่เหลือ .sup ครึ่งไฟล์ข้างหนัง (BUGS ข้อ 1526)
/// ตัวแปลงดูชนิดจากนามสกุล ชื่อจึงต้องจบด้วย .sup
pub(super) fn half_made(target: &Path) -> Result<(PathBuf, crate::app::inflight::Tracked), String> {
    let tail = format!(".{}.partial.sup", crate::cover::poster_image::unique());
    let tmp = crate::app::long_path::beside(target, &tail);
    let kind = crate::app::inflight::Kind::Temp;
    let tracked = crate::app::inflight::track(&tmp, Some(target), kind)?;
    Ok((tmp, tracked))
}

/// ไฟล์ที่ไม่มีภาพสักภาพไม่ใช่ผลสำเร็จ ลบทิ้งแล้วบอกเหตุ · ทุกตัวสร้างใช้ตัวนี้
pub(super) fn has_pictures(images: usize, tmp: &Path) -> Result<(), String> {
    if images > 0 {
        return Ok(());
    }
    let _ = std::fs::remove_file(tmp);
    Err("ซับนี้ไม่มีบรรทัดที่ขึ้นบนภาพ จึงไม่มีภาพให้ส่งออก".into())
}

/// ทำเสร็จแล้วย้ายเข้าชื่อจริง ไม่ทับไฟล์ที่มีอยู่
pub(super) fn settle(
    tmp: &Path,
    target: &Path,
    tracked: &crate::app::inflight::Tracked,
) -> Result<(), String> {
    tracked.ready().inspect_err(|_| {
        let _ = std::fs::remove_file(tmp);
    })?;
    crate::cover::rename::move_no_replace(tmp, target).map_err(|p| {
        let _ = std::fs::remove_file(tmp);
        if p.kind == "duplicate" {
            "exists".into()
        } else {
            p.title
        }
    })
}

/// ฟอนต์ที่ใช้วาดซับของคำขอนี้ จากในหนังและโฟลเดอร์ fonts ข้างซับ
pub(super) fn fonts_for(
    tools: &Path,
    work: &Path,
    doc: &SubDoc,
    req: &PgsReq,
) -> Result<Option<PathBuf>, String> {
    let film = req.movie.as_deref().map(Path::new);
    crate::subtitle::subshot::paint_fonts(tools, work, film, doc.home())
}

/// ชื่อฟอนต์ที่ขาด ให้หน้าต่างเตือนก่อนกดส่งออก
#[tauri::command]
pub async fn pgs_fonts_lost(
    app: AppHandle,
    doc: SubDoc,
    movie: Option<String>,
) -> Result<Vec<String>, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        use crate::subtitle::subshot::{lost_fonts, paint_fonts};
        let film = movie.as_deref().map(Path::new);
        let dir = paint_fonts(&tools, &work, film, doc.home())?;
        let near = doc.home().or(film).unwrap_or(Path::new(""));
        let text = crate::subtitle::subdoc::render(&doc);
        Ok(lost_fonts(dir.as_deref(), near, &text))
    })
    .await
    .map_err(|e| e.to_string())?
}

static EST_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

#[tauri::command]
pub async fn pgs_estimate(app: AppHandle, doc: SubDoc, req: PgsReq) -> Result<PgsEstimate, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    let my = EST_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        estimate(&tools, &work, &doc, &req, &|| {
            EST_GEN.load(Ordering::SeqCst) != my
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เลขของคำขอภาพตัวอย่างล่าสุด · ปรับค่าเร็ว ๆ แล้วไม่มี SUPer หลายตัวรันซ้อนกัน (เครื่องพี่กันแรม 8 GB)
static PREVIEW_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

#[tauri::command]
pub async fn pgs_preview(
    app: AppHandle,
    doc: SubDoc,
    req: PgsReq,
    at: i64,
    sample: Option<String>,
) -> Result<PgsPreview, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    let my = PREVIEW_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        preview(&tools, &work, &doc, &req, at, sample.as_deref(), &|| {
            PREVIEW_GEN.load(Ordering::SeqCst) != my
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PgsEngines {
    /// มี SUPer ในโฟลเดอร์เครื่องมือ
    pub super_ok: bool,
    /// มี SeConv ของ Subtitle Edit ในโฟลเดอร์เครื่องมือ
    pub seconv_ok: bool,
}

/// ตัวสร้าง PGS ที่ใช้ได้ในเครื่องนี้
#[tauri::command]
pub fn pgs_engines(app: AppHandle) -> Result<PgsEngines, String> {
    let tools = tools_dir(&app)?;
    Ok(PgsEngines {
        super_ok: super_exe(&tools).exists(),
        seconv_ok: seconv_exe(&tools).exists(),
    })
}

mod preview;
pub use preview::*;

mod estimate;
pub use estimate::*;

mod engines;
pub use engines::*;
/// ตัวสร้างแบบ Subtitle Edit (แยกไฟล์ BUGS ข้อ 977.4)
mod engines_seconv;
pub use engines_seconv::*;

mod decode;
pub use decode::*;

mod segments;
pub use segments::*;
/// เตรียมก่อนเขียนส่วนข้อมูล (แยกไฟล์ BUGS ข้อ 977.4)
mod segments_prep;
pub use segments_prep::*;

mod picture;
pub use picture::*;
/// จานสีของภาพซับ (แยกไฟล์ BUGS ข้อ 977.4)
mod picture_palette;
pub use picture_palette::*;

mod timing;
pub use timing::*;

mod fades;
use fades::*;

mod sup;
pub use sup::*;

mod opts;
pub use opts::*;

mod points;
pub use points::*;

mod draw;
pub use draw::*;

#[cfg(test)]
mod tests;
