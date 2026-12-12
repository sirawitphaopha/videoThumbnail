//! โหลดรูปปกลงแคชหรือที่ที่ผู้ใช้เลือก และเก็บรูปนักแสดงที่ครอปแล้ว · แยกจาก fetch.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 450.10) เนื้อเดิมไม่แก้
use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

use super::fetch::{cache_dir, download_file, photo_key, safe_key};

/// ชื่อไฟล์แคชปก รหัสกับลายนิ้วมือ FNV-1a ของลิงก์
pub(crate) fn cover_cache_name(code: &str, url: &str) -> String {
    let h = url.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3));
    format!("{}-{:08x}.jpg", safe_key(code), h as u32)
}

/// โหลดรูปปกจาก coverUrl ลงแคชในเครื่อง (ใช้เปิดต่อใน CropDialog หรือจับคู่ปก)
#[tauri::command]
pub async fn jav_download_cover(app: AppHandle, url: String, code: String) -> Result<String, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("ลิงก์รูปปกไม่ถูกต้อง".into());
    }
    // ชื่อแคชมีลายนิ้วมือของลิงก์ เว็บเปลี่ยนปกแล้วได้รูปใหม่ · ไฟล์ในแคชที่ไม่ใช่รูปโหลดใหม่ · รูป Now Printing ไม่เก็บ
    // เดิมตั้งชื่อตามรหัสอย่างเดียว โหลดครั้งเดียวไม่เคยอัปเดต และไม่เช็กว่าเป็นรูปจริง (AUDIT-2026-12-12 ข้อ 32 · BUGS ข้อ 450.5)
    let dest = cache_dir(&app)?.join("covers").join(cover_cache_name(&code, &url));
    tauri::async_runtime::spawn_blocking(move || {
        if !(dest.is_file() && image::image_dimensions(&dest).is_ok()) {
            if let Some(d) = dest.parent() { let _ = fs::create_dir_all(d); }
            super::covers_url::fetch_image(&url, &dest, &proxy, true)?.ok_or("ปกยังเป็นรูป Now Printing ลองใหม่ทีหลัง")?;
        }
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// โหลดรูปปกจาก coverUrl ไปยังตำแหน่งที่ผู้ใช้เลือก (คลิกขวา → ดาวน์โหลดรูปปก)
#[tauri::command]
pub async fn jav_download_cover_to(app: AppHandle, url: String, dest_path: String) -> Result<String, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("ลิงก์รูปปกไม่ถูกต้อง".into());
    }
    let dest = PathBuf::from(&dest_path);
    tauri::async_runtime::spawn_blocking(move || {
        download_file(&url, &dest, &proxy)?;
        actlog::note("ดาวน์โหลดรูปปก", &dest.display().to_string());
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// คัดลอกรูปนักแสดงที่ครอปแล้วมาเก็บถาวรใน AppData/cache/javmeta/actresses
#[tauri::command]
pub fn jav_save_actress_photo(app: AppHandle, name: String, src_path: String) -> Result<String, String> {
    let dir = cache_dir(&app)?.join("actresses");
    fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์รูปนักแสดงไม่ได้ {e}"))?;
    let src = Path::new(&src_path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("jpg");
    let dest = dir.join(format!("{}.{ext}", photo_key(&name)));
    fs::copy(src, &dest).map_err(|e| format!("บันทึกรูปนักแสดงไม่ได้ {e}"))?;
    actlog::note("บันทึกรูปนักแสดง", &name);
    Ok(dest.to_string_lossy().to_string())
}
