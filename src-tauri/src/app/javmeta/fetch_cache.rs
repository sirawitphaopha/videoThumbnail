//! ดูขนาดกับล้างแคชข้อมูลหนังผู้ใหญ่ที่ดึงมา (แยกจาก fetch.rs 12 ธ.ค. 2569)

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::AppHandle;

use super::covers::edit_all;
use super::fetch::{cache_dir, safe_key};
use crate::app::actlog;

#[derive(serde::Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    pub files: usize,
    pub bytes: u64,
}

/// โฟลเดอร์ที่เป็นแคช ข้อมูลที่ดึงมา ปก ปกเล็กหน้าดึงล่าสุด (BUGS ข้อ 561) · ไม่ไล่ลงโฟลเดอร์อื่น
/// 🔴 ห้ามรวม actresses รูปนักแสดงที่ครอปไว้เป็นของถาวร ไม่ใช่แคช (พี่กันย้ำ BUGS ข้อ 549.1) · ที่เก็บของหน้าต่างเว็บก็ไม่แตะ
/// 🔴 ห้ามรวม spines รูปสันของชั้นกล่องดีวีดีเป็นของในคลัง ถึงตัดใหม่จากปกได้ก็ไม่ลบ (พี่กันสั่ง BUGS ข้อ 1520) เปลี่ยนปกแล้ว spine_pics.rs ลบใบเก่าเอง
fn subs(dir: &Path) -> [PathBuf; 3] {
    [dir.to_path_buf(), dir.join("covers"), dir.join("latest")]
}

/// 🔴 ทะเบียนที่ผู้ใช้กรอกหรือสะสมมา อยู่โฟลเดอร์เดียวกับแคชแต่ดึงใหม่ไม่ได้ ห้ามนับและห้ามลบ รวมไฟล์สำรองของมัน (BUGS ข้อ 1518)
/// เพิ่มทะเบียนใหม่ในโฟลเดอร์แคช ต้องมาใส่ชื่อที่นี่ มีเทสไล่ดูโค้ดให้
const LASTING: [&str; 2] = [
    super::actress_profile_cmd::PROFILES,
    super::site_health::HEALTH,
];

fn is_lasting(name: &std::ffi::OsStr) -> bool {
    let name = name.to_string_lossy();
    LASTING.iter().any(|keep| name.starts_with(keep))
}

fn files_in(dir: &Path) -> impl Iterator<Item = fs::DirEntry> {
    subs(dir)
        .into_iter()
        .flat_map(|sub| fs::read_dir(sub).into_iter().flatten().flatten())
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()) && !is_lasting(&e.file_name()))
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

/// ล้างแคชข้อมูลกับรูปปกที่ดึงมาในเครื่อง (รูปนักแสดงกับรูปสันกล่องไม่ลบ) · ไฟล์ที่ลบไม่ได้ (ถูกเปิดค้าง) จดลงบันทึกการใช้งาน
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

/// ลบคำตอบที่จำไว้ของรหัสพวกนี้ เฉพาะที่เขียนตั้งแต่ since · ของเก่ากว่านั้นมาจากรอบก่อน ไม่ลบ · คืนจำนวนที่ลบ
pub(crate) fn drop_in(dir: &Path, codes: &[String], since: SystemTime) -> Result<usize, String> {
    let mut gone = 0usize;
    for code in codes.iter().filter(|c| !c.trim().is_empty()) {
        let key = safe_key(code.trim());
        // ชื่อไฟล์มีชื่อค่ายต่อท้ายได้ (fetch.rs cache_name)
        let mine = |e: &fs::DirEntry| {
            let name = e.file_name().to_string_lossy().to_string();
            let stem = name.strip_suffix(".json").unwrap_or("");
            stem.split('~').next() == Some(key.as_str())
        };
        let files = fs::read_dir(dir).map_err(|e| format!("เปิดโฟลเดอร์แคชไม่ได้ {e}"))?;
        for e in files.flatten().filter(mine) {
            let fresh = e
                .metadata()
                .and_then(|m| m.modified())
                .is_ok_and(|t| t >= since);
            if fresh {
                fs::remove_file(e.path()).map_err(|e| format!("ลบข้อมูลที่ดึงมาของ {code} ไม่ได้ {e}"))?;
                gone = gone.saturating_add(1);
            }
        }
    }
    Ok(gone)
}

/// ยกเลิกการดึง ทิ้งข้อมูลที่ดึงมาในรอบนี้และยังไม่ได้บันทึก (BUGS ข้อ 1448)
/// covers คือรหัสที่ก่อนรอบนี้ยังไม่มีปกในทะเบียน · จับคู่หรือยืนยันไปแล้วไม่แตะ · since เวลาเริ่มรอบ มิลลิวินาทีตั้งแต่ปี 1970
#[tauri::command]
pub async fn jav_fetch_drop(
    app: AppHandle,
    codes: Vec<String>,
    covers: Vec<String>,
    since: u64,
) -> Result<usize, String> {
    let dir = cache_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let gone = drop_in(&dir, &codes, UNIX_EPOCH + Duration::from_millis(since))?;
        edit_all(&app, |all| {
            super::covers_store::drop_fresh(all, &covers, since / 1000)
        })?;
        actlog::note("ยกเลิกการดึง", &format!("ทิ้งข้อมูลที่ดึงมา {gone} เรื่อง"));
        Ok(gone)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "fetch_cache_tests.rs"]
mod tests;
