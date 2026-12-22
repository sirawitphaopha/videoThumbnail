//! โหลดรูปปกลงแคชหรือที่ที่ผู้ใช้เลือก และเก็บรูปนักแสดงที่ครอปแล้ว · แยกจาก fetch.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 450.10) เนื้อเดิมไม่แก้
use std::fs;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

use super::fetch::{cache_dir, photo_key, safe_key};

/// ชื่อไฟล์แคชปก รหัสกับลายนิ้วมือ FNV-1a ของลิงก์
pub(crate) fn cover_cache_name(code: &str, url: &str) -> String {
    let h = url.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    });
    format!("{}-{:08x}.jpg", safe_key(code), h as u32)
}

/// โหลดรูปปกจาก coverUrl ลงแคชในเครื่อง (ใช้เปิดต่อใน CropDialog หรือจับคู่ปก)
#[tauri::command]
pub async fn jav_download_cover(
    app: AppHandle,
    url: String,
    code: String,
) -> Result<String, String> {
    to_cache(&app, &url, &code, true).await
}

/// รูปทุกแบบในข้อมูลของเว็บ รูปตัวอย่าง รูปนักแสดง ปกใบเล็ก (BUGS ข้อ 999.2) · รูปเล็กแนวตั้งเป็นรูปจริง ไม่ใช่รูปรอปก
/// ชื่อแคชคนละชื่อกับปก ปกที่ขอทีหลังยังผ่านด่านรูปรอปกตามเดิม
#[tauri::command]
pub async fn jav_page_image(app: AppHandle, url: String, code: String) -> Result<String, String> {
    to_cache(&app, &url, &format!("{code}-page"), false).await
}

async fn to_cache(
    app: &AppHandle,
    url: &str,
    code: &str,
    want_wide: bool,
) -> Result<String, String> {
    let url = url.trim().to_string();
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
    let dest = cache_dir(app)?
        .join("covers")
        .join(cover_cache_name(code, &url));
    tauri::async_runtime::spawn_blocking(move || {
        if !(dest.is_file() && super::covers_url::image_dims(&dest).is_ok()) {
            if let Some(d) = dest.parent() {
                let _ = fs::create_dir_all(d);
            }
            super::covers_url::fetch_image(&url, &dest, &proxy, want_wide)?
                .ok_or("ปกยังเป็นรูป Now Printing ลองใหม่ทีหลัง")?;
        }
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// โหลดรูปปกจาก coverUrl ไปยังตำแหน่งที่ผู้ใช้เลือก (คลิกขวา → ดาวน์โหลดรูปปก)
#[tauri::command]
pub async fn jav_download_cover_to(
    app: AppHandle,
    url: String,
    dest_path: String,
) -> Result<String, String> {
    let url = url.trim().to_string();
    if dest_path.trim().is_empty() {
        return Err("ยังไม่ได้เลือกที่บันทึก".into());
    }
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
        // ใช้ตัวโหลดปกที่ส่งชื่อเบราว์เซอร์กับหน้าที่มาและตรวจว่าเป็นรูปจริง · โหลดลงไฟล์ชั่วคราวก่อน ไม่ผ่านไฟล์เดิมที่เลือกทับไม่หาย
        // เดิมใช้ download_file ปกจาก JavBus โดน 403 หรือได้หน้า HTML ผิดพลาดบันทึกเป็นรูปเสีย (Gemini ชี้ BUGS ข้อ 551)
        let tmp = part_path(&dest);
        let got = super::covers_url::fetch_image(&url, &tmp, &proxy, false);
        match got {
            Ok(Some(_)) => {
                let _ = fs::remove_file(&dest);
                fs::rename(&tmp, &dest).map_err(|e| format!("บันทึกรูปปกไม่ได้ {e}"))?;
            }
            Ok(None) => {
                let _ = fs::remove_file(&tmp);
                return Err("ปกยังเป็นรูป Now Printing ลองใหม่ทีหลัง".into());
            }
            Err(e) => {
                let _ = fs::remove_file(&tmp);
                return Err(e);
            }
        }
        actlog::note("ดาวน์โหลดรูปปก", &dest.display().to_string());
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ไฟล์ชั่วคราวตอนโหลด คงนามสกุลเดิมไว้ท้ายสุด bus.jpg เป็น bus.part.jpg · ตัวอ่านขนาดรูปเดาชนิดจากนามสกุล
/// (เดิม bus.dl.part นามสกุล part อ่านไม่ได้ทุกครั้ง ดาวน์โหลดปกไปที่ที่เลือกพังหมด แคลร์ทำพลาดในข้อ 551 เจอตอนเทสบนโปรแกรมจริง BUGS ข้อ 571.8)
pub(crate) fn part_path(dest: &Path) -> PathBuf {
    let ext = dest.extension().and_then(|e| e.to_str()).unwrap_or("jpg");
    dest.with_extension(format!("part.{ext}"))
}

/// นามสกุลรูปนักแสดงที่เก็บ · ตัวเล็ก เฉพาะชนิดรูปที่รู้จัก นอกนั้นใช้ jpg (Gemini ชี้ BUGS ข้อ 551)
pub(crate) fn photo_ext(src: &Path) -> String {
    let e = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if matches!(e.as_str(), "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp") {
        e
    } else {
        "jpg".into()
    }
}

/// คัดลอกรูปนักแสดงที่ครอปแล้วมาเก็บถาวรใน AppData/cache/javmeta/actresses
#[tauri::command]
pub fn jav_save_actress_photo(
    app: AppHandle,
    name: &str,
    src_path: &str,
) -> Result<String, String> {
    if name.trim().is_empty() {
        return Err("ยังไม่มีชื่อนักแสดง".into());
    }
    let dir = cache_dir(&app)?.join("actresses");
    fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์รูปนักแสดงไม่ได้ {e}"))?;
    let src = Path::new(&src_path);
    let key = photo_key(name);
    // รูปละไฟล์ เก็บได้หลายรูปต่อคน ไม่ลบรูปเดิม (BUGS ข้อ 584.50 พี่กัน "รูปนักแสดงสามารถเพิ่มกี่รูปก็ได้" · เดิมไฟล์เดียวต่อคน ลบนามสกุลอื่นทิ้ง)
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let dest = dir.join(format!(
        "{key}{}crop-{stamp}.{}",
        super::actress_photos::SEP,
        photo_ext(src)
    ));
    // ไฟล์เดียวกัน (เปิดรูปที่เก็บไว้แล้วกดบันทึกซ้ำ) ไม่คัดลอกทับตัวเอง (Gemini ชี้ BUGS ข้อ 551)
    let same = dest.is_file()
        && fs::canonicalize(src)
            .ok()
            .is_some_and(|a| fs::canonicalize(&dest).ok().is_some_and(|b| a == b));
    if !same {
        fs::copy(src, &dest).map_err(|e| format!("บันทึกรูปนักแสดงไม่ได้ {e}"))?;
    }
    actlog::note("บันทึกรูปนักแสดง", name);
    Ok(dest.to_string_lossy().to_string())
}
