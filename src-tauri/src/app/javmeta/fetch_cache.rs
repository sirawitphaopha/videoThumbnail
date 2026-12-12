//! ดูขนาดกับล้างแคชข้อมูลหนังผู้ใหญ่ที่ดึงมา (แยกจาก fetch.rs 12 ธ.ค. 2569 ให้ไฟล์นั้นต่ำกว่า 450 บรรทัด BUGS ข้อ 430)

use std::fs;

use tauri::AppHandle;

use super::fetch::cache_dir;
use crate::app::actlog;

/// ล้างแคชข้อมูลและรูปปกที่ดึงมาในเครื่อง
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    pub files: usize,
    pub bytes: u64,
}

/// แคชมีกี่ไฟล์ ใหญ่เท่าไหร่ ให้ปุ่มล้างแคชบอก (BUGS ข้อ 370.12 พี่กันสั่ง "เติมเลย")
#[tauri::command]
pub fn jav_cache_info(app: AppHandle) -> Result<CacheInfo, String> {
    let dir = cache_dir(&app)?;
    let (mut files, mut bytes) = (0usize, 0u64);
    for sub in [dir.clone(), dir.join("covers")] {
        for e in fs::read_dir(&sub).into_iter().flatten().flatten() {
            if let Ok(md) = e.metadata()
                && md.is_file()
            {
                files += 1;
                bytes += md.len();
            }
        }
    }
    Ok(CacheInfo { files, bytes })
}

#[tauri::command]
pub fn jav_cache_clear(app: AppHandle) -> Result<usize, String> {
    let dir = cache_dir(&app)?;
    let mut removed = 0usize;
    for sub in [dir.clone(), dir.join("covers")] {
        for e in fs::read_dir(&sub).into_iter().flatten().flatten() {
            if e.path().is_file() && fs::remove_file(e.path()).is_ok() {
                removed += 1;
            }
        }
    }
    actlog::note("ล้างแคชข้อมูลหนังผู้ใหญ่", &format!("ลบ {removed} ไฟล์"));
    Ok(removed)
}
