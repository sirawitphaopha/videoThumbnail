//! ซับเปล่าสำหรับปุ่มเปิดหน้าแก้ซับในหน้าซับไตเติลตอนยังไม่เปิดไฟล์ (BUGS ข้อ 251 258.4)
//! เขียนไฟล์ ASS จากแม่แบบลงโฟลเดอร์ new-subs ของโปรแกรม แล้วหน้าจอเปิดด้วยทางเปิดไฟล์ปกติ ใช้เครื่องมือแก้ซับได้ครบ
//! หน้าแก้ซับรู้จากโฟลเดอร์ว่าเป็นซับใหม่ กดบันทึกครั้งแรกถามที่เก็บ (ซับตัวหนังสือ) หรือเปิดหน้าต่างส่งออก PGS (ซับภาพ)
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

/// ชื่อโฟลเดอร์ใต้ข้อมูลโปรแกรม หน้าจอใช้ชื่อนี้แยกซับใหม่จากไฟล์ของผู้ใช้
pub const NEW_DIR: &str = "new-subs";

/// แม่แบบ ASS 1920 × 1080 สไตล์ Default บรรทัดเปล่าหนึ่งบรรทัดยาว 2 วินาที
pub const TEMPLATE: &str = "[Script Info]\r\nTitle: ซับใหม่\r\nScriptType: v4.00+\r\nPlayResX: 1920\r\nPlayResY: 1080\r\nWrapStyle: 0\r\nScaledBorderAndShadow: yes\r\n\r\n\
[V4+ Styles]\r\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\r\n\
Style: Default,Tahoma,64,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,50,1\r\n\r\n\
[Events]\r\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\r\nDialogue: 0,0:00:00.00,0:00:02.00,Default,,0,0,0,,\r\n";

/// ชื่อไฟล์ที่ยังไม่มีในโฟลเดอร์ ซับใหม่ 1.ass ซับใหม่ 2.ass · ซับภาพใช้ ซับภาพใหม่ n.ass
pub fn free_name(dir: &Path, image: bool) -> PathBuf {
    let stem = if image {
        "ซับภาพใหม่"
    } else {
        "ซับใหม่"
    };
    (1..)
        .map(|n| dir.join(format!("{stem} {n}.ass")))
        .find(|p| !p.exists())
        .unwrap_or_else(|| dir.join(format!("{stem}.ass")))
}

/// เขียนซับเปล่าลงโฟลเดอร์ คืนที่อยู่ไฟล์ · UTF-8 มี BOM แบบ Aegisub
pub fn create_in(dir: &Path, image: bool) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let p = free_name(dir, image);
    let mut b = vec![0xEF, 0xBB, 0xBF];
    b.extend_from_slice(TEMPLATE.as_bytes());
    std::fs::write(&p, b).map_err(|e| e.to_string())?;
    Ok(p)
}

#[tauri::command]
pub fn subdoc_new(app: AppHandle, image: bool) -> Result<String, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join(NEW_DIR);
    Ok(create_in(&dir, image)?.display().to_string())
}

#[cfg(test)]
#[path = "newdoc_tests.rs"]
mod tests;
