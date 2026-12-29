//! ดูขนาดกับล้างแคชข้อมูลหนังผู้ใหญ่ที่ดึงมา (แยกจาก fetch.rs 12 ธ.ค. 2569)

use std::fs;
use std::path::{Path, PathBuf};

use tauri::AppHandle;

use super::fetch::cache_dir;
use crate::app::actlog;

#[derive(serde::Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    pub files: usize,
    pub bytes: u64,
}

/// โฟลเดอร์ที่เป็นแคช ข้อมูลที่ดึงมา ปก ปกเล็กหน้าดึงล่าสุด (BUGS ข้อ 561) รูปสันของชั้นกล่องดีวีดี (ข้อ 1382) · ไม่ไล่ลงโฟลเดอร์อื่น
/// 🔴 ห้ามรวม actresses รูปนักแสดงที่ครอปไว้เป็นของถาวร ไม่ใช่แคช (พี่กันย้ำ BUGS ข้อ 549.1) · ที่เก็บของหน้าต่างเว็บก็ไม่แตะ
fn subs(dir: &Path) -> [PathBuf; 4] {
    [
        dir.to_path_buf(),
        dir.join("covers"),
        dir.join("latest"),
        dir.join("spines"),
    ]
}

fn files_in(dir: &Path) -> impl Iterator<Item = fs::DirEntry> {
    subs(dir)
        .into_iter()
        .flat_map(|sub| fs::read_dir(sub).into_iter().flatten().flatten())
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
}

/// นับไฟล์กับขนาดรวมของแคชในโฟลเดอร์นี้
pub(crate) fn info_in(dir: &Path) -> CacheInfo {
    let (mut files, mut bytes) = (0usize, 0u64);
    for e in files_in(dir) {
        files = files.saturating_add(1);
        bytes = bytes.saturating_add(e.metadata().map_or(0, |m| m.len()));
    }
    CacheInfo { files, bytes }
}

/// ลบไฟล์แคชในโฟลเดอร์นี้ · คืน (ลบได้, ลบไม่ได้)
pub(crate) fn clear_in(dir: &Path) -> (usize, usize) {
    let (mut removed, mut failed) = (0usize, 0usize);
    for e in files_in(dir) {
        if fs::remove_file(e.path()).is_ok() {
            removed = removed.saturating_add(1);
        } else {
            failed = failed.saturating_add(1);
        }
    }
    (removed, failed)
}

/// แคชมีกี่ไฟล์ ใหญ่เท่าไหร่ ให้ปุ่มล้างแคชบอก (BUGS ข้อ 370.12)
/// ไล่ไฟล์ในเธรดงาน ไม่ขวางหน้าจอตอนเปิดหน้าตั้งค่า (Gemini ชี้ BUGS ข้อ 549)
#[tauri::command]
pub async fn jav_cache_info(app: AppHandle) -> Result<CacheInfo, String> {
    let dir = cache_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || info_in(&dir))
        .await
        .map_err(|e| e.to_string())
}

/// ล้างแคชข้อมูลกับรูปปกที่ดึงมาในเครื่อง (รูปนักแสดงไม่ลบ) · ไฟล์ที่ลบไม่ได้ (ถูกเปิดค้าง) จดลงบันทึกการใช้งาน
#[tauri::command]
pub async fn jav_cache_clear(app: AppHandle) -> Result<usize, String> {
    let dir = cache_dir(&app)?;
    let (removed, failed) = tauri::async_runtime::spawn_blocking(move || clear_in(&dir))
        .await
        .map_err(|e| e.to_string())?;
    let msg = if failed > 0 {
        format!("ลบ {removed} ไฟล์ · ลบไม่ได้ {failed} ไฟล์")
    } else {
        format!("ลบ {removed} ไฟล์")
    };
    actlog::note("ล้างแคชข้อมูลหนังผู้ใหญ่", &msg);
    Ok(removed)
}

#[cfg(test)]
#[path = "fetch_cache_tests.rs"]
mod tests;
