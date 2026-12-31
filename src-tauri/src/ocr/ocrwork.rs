//! งาน OCR ที่ทำค้างไว้ เก็บลงไฟล์ระหว่างอ่าน ปิดโปรแกรมแล้วเปิดซับเดิมทำต่อได้ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 172)
//! เดิมผลอยู่ในหน่วยความจำอย่างเดียว อ่านไปครึ่งเรื่องแล้วโปรแกรมปิด ต้องอ่านใหม่ทั้งหมด
//! เนื้อในเป็นของหน้าจอ (src/lib/ocr/keep.ts) ฝั่งนี้เก็บกับคืนให้ตรงไฟล์ ไม่แตะไฟล์ซับและไฟล์หนัง
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::de::IgnoredAny;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

/// เก็บไว้กี่เรื่อง เกินแล้วทิ้งเรื่องที่ไม่ได้แตะนานสุด
const KEEP: usize = 30;

/// ไฟล์ของงานนี้ · ชื่อผูกกับที่อยู่ แทร็ก ขนาด และเวลาแก้ ซับถูกเปลี่ยนแล้วผลเก่าไม่ถูกหยิบมาใช้
fn slot(dir: &Path, path: &str, ff: u64) -> Option<PathBuf> {
    let m = std::fs::metadata(path).ok()?;
    let changed = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    let key = format!("{path}|{ff}|{}|{}", m.len(), changed.as_secs());
    let name = crate::media::probe::hex(&Sha256::digest(key.as_bytes()));
    Some(dir.join(format!("{}.json", &name[..24])))
}

fn save(dir: &Path, path: &str, ff: u64, work: &str) -> Result<(), String> {
    let to = slot(dir, path, ff).ok_or("หาไฟล์ซับไม่เจอ")?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let part = to.with_extension("partial");
    std::fs::write(&part, work)
        .and_then(|()| std::fs::rename(&part, &to))
        .map_err(|e| format!("เก็บผล OCR ที่ทำค้างไว้ไม่ได้ {e}"))?;
    prune(dir);
    Ok(())
}

fn load(dir: &Path, path: &str, ff: u64) -> Option<String> {
    let work = std::fs::read_to_string(slot(dir, path, ff)?).ok()?;
    // เขียนค้างครึ่งไฟล์ไม่ใช่งานที่ทำต่อได้
    serde_json::from_str::<IgnoredAny>(&work).ok()?;
    Some(work)
}

fn prune(dir: &Path) {
    let mut all: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    all.sort();
    let extra = all.len().saturating_sub(KEEP);
    for (_, old) in all.drain(..extra) {
        let _ = std::fs::remove_file(old);
    }
}

fn dir_of(app: &AppHandle) -> Result<PathBuf, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(local.join("ocr-work"))
}

#[tauri::command(async)]
pub fn ocr_work_save(app: AppHandle, path: &str, ff: u64, work: &str) -> Result<(), String> {
    save(&dir_of(&app)?, path, ff, work)
}

/// ผลที่ทำค้างไว้ของซับนี้ · ไม่มีหรืออ่านไม่ได้คืนว่าง เริ่มงานใหม่ได้ตามปกติ
#[tauri::command(async)]
pub fn ocr_work_load(app: AppHandle, path: &str, ff: u64) -> Result<Option<String>, String> {
    Ok(load(&dir_of(&app)?, path, ff))
}

#[cfg(test)]
#[path = "ocrwork_tests.rs"]
mod tests;
