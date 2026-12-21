//! คำสั่งเล็กของตัวเล่น mpv ที่ไม่แตะ Win32 ตรง แยกจาก mpvplay.rs ตอนไฟล์ยาวเกิน 450 บรรทัด (BUGS ข้อ 290 · กฎแบ่งไฟล์ข้อ 173)
//! มี libmpv ให้ใช้ไหม · ภาพที่ mpv วาดของรุ่นทดสอบ · ชื่อไฟล์บันทึกของ mpv แยกตามรอบที่เปิด

#[cfg(debug_assertions)]
use super::mpvplay::cur;
use crate::app::tools::tools_dir;
#[cfg(debug_assertions)]
use std::path::PathBuf;
use tauri::AppHandle;

/// มี libmpv-2.dll ให้ใช้ไหม (หน้าตั้งค่าบอก และหน้าแก้ซับเลือกตัวเล่น)
#[tauri::command]
pub fn mpv_available(app: AppHandle) -> bool {
    tools_dir(&app)
        .map(|d| d.join("libmpv-2.dll").exists())
        .unwrap_or(false)
}

/// รุ่นทดสอบเท่านั้น ให้ตัวตรวจถ่ายภาพที่ mpv วาดอยู่ (ภาพกับซับ) ลงไฟล์ในโฟลเดอร์ทดสอบ · ภาพหน้าจอผ่าน CDP มองไม่เห็นหน้าต่างของ mpv
#[cfg(debug_assertions)]
#[tauri::command(async)]
pub fn mpv_dev_shot(path: String) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิด mpv")?;
    m.command(&["screenshot-to-file", &path, "subtitles"])
}
#[cfg(not(debug_assertions))]
#[tauri::command]
pub fn mpv_dev_shot(_path: String) -> Result<(), String> {
    Err("ใช้ได้เฉพาะรุ่นทดสอบ".into())
}

/// ชื่อไฟล์บันทึกของ mpv ของรอบนี้ในโฟลเดอร์ชั่วคราว ลบของเก่าเหลือ 5 รอบล่าสุด (รุ่นทดสอบใช้ BUGS ข้อ 271.4)
#[cfg(debug_assertions)]
pub(crate) fn run_log_path() -> PathBuf {
    // แยกไฟล์ตามรอบที่เปิด เก็บ 5 รอบล่าสุด เดิมไฟล์เดียวโดนเขียนทับทุกครั้งที่เปิดโปรแกรม รอบที่เกิดเหตุหายก่อนได้อ่าน (BUGS ข้อ 271.4)
    let dir = std::env::temp_dir();
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(rd) = std::fs::read_dir(&dir) {
        let mut old: Vec<_> = rd
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
                    (n.starts_with("medikammer-mpv-") || n.starts_with("movie-shelf-mpv-"))
                        && n.ends_with(".log")
                })
            })
            .collect();
        old.sort();
        let extra = old.len().saturating_sub(4);
        for p in old.into_iter().take(extra) {
            let _ = std::fs::remove_file(p);
        }
    }
    dir.join(format!("medikammer-mpv-{stamp}.log"))
}
