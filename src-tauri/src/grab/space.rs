//! ที่ว่างก่อนแตกเฟรมกับก่อนบันทึก (BUGS ข้อ 170.5 ③ · ROADMAP 28.31.3)
//! พี่กันเคาะ ที่ว่างเหลือน้อยแตกเฟรมไม่ได้ ต้องย้ายโฟลเดอร์ที่เก็บ และเตือนทันที · เกณฑ์ ที่ต้องใช้บวกสำรอง 2 GB (เลือกข้อแนะนำ)
//! ขนาดภาพ PNG คาดจากความละเอียด ภาพธรรมดาราวครึ่งหนึ่งของภาพดิบ 8 บิต ภาพ 16 บิตสองเท่า (ตัวเลขตั้งต้น ต้องวัดจริงบนคอมแล้วปรับ)
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::calc;

/// ที่ว่างที่ต้องเหลือไว้ให้ Windows กับโปรแกรมอื่นหลังแตกเฟรม
pub const RESERVE: u64 = 2 * 1024 * 1024 * 1024;

/// ขนาดไฟล์ PNG ที่คาดของภาพหนึ่งภาพ · deep = ภาพ 16 บิต (หนัง 10 บิตหรือ HDR)
pub fn est_png(w: u32, h: u32, deep: bool) -> u64 {
    // 2 ไบต์ต่อจุด (16 บิต 4 ไบต์) · วัดในโปรแกรมจริง 30 พ.ย. 2569 PNG ของภาพมีเกรนแบบฟิล์มได้ 1.6 ถึง 1.7 ไบต์ต่อจุด
    // 1080p เฉลี่ย 3.16 MB 4K เฉลี่ย 14.05 MB · สูตรเดิม 1.5 ไบต์ต่ำกว่าของจริง (BUGS ข้อ 174.3)
    w as u64 * h as u64 * if deep { 4 } else { 2 }
}

/// ที่ต้องใช้ทั้งหมดของภาพ frames ภาพ รวมสำรอง
pub fn need_of(frames: u32, w: u32, h: u32, deep: bool) -> u64 {
    frames as u64 * est_png(w, h, deep) + RESERVE
}

/// โฟลเดอร์ที่มีอยู่จริงที่ใกล้ที่สุด (โฟลเดอร์ปลายทางอาจยังไม่ได้สร้าง) · ใช้อ่านที่ว่างของไดรฟ์
pub fn existing_dir(p: &Path) -> PathBuf {
    let mut cur = p.to_path_buf();
    loop {
        if cur.is_dir() {
            return cur;
        }
        match cur.parent() {
            Some(x) if !x.as_os_str().is_empty() => cur = x.to_path_buf(),
            _ => return p.to_path_buf(),
        }
    }
}

#[derive(Serialize, Debug, PartialEq)]
pub struct SpaceOut {
    pub ok: bool,
    /// ไบต์ที่ต้องใช้รวมสำรอง
    pub need: u64,
    /// ไบต์ที่ว่างอยู่ · อ่านไม่ได้ (ไดรฟ์ถอดออก) ได้ค่าสูงสุดของตัวเลข นับว่าพอ
    pub free: u64,
    /// อักษรไดรฟ์ เช่น C
    pub drive: String,
    /// โฟลเดอร์ที่เช็ก
    pub dir: String,
}

pub fn judge(need: u64, free: u64, dir: &Path) -> SpaceOut {
    SpaceOut {
        ok: free >= need,
        need,
        free,
        drive: crate::app::outfile::drive_letter(dir),
        dir: dir.to_string_lossy().to_string(),
    }
}

/// ที่ว่างพอไหม · target "cache" แคชภาพเต็มของหน้าเฟรม (frames ภาพในหน้าต่างแคช) · "save" โฟลเดอร์ที่เก็บภาพของหนัง movie (frames ภาพที่จะบันทึก)
#[tauri::command(async)]
pub fn grab_space(
    app: AppHandle,
    target: &str,
    movie: Option<String>,
    frames: u32,
    w: u32,
    h: u32,
    deep: bool,
) -> Result<SpaceOut, String> {
    let dir = if target == "save" {
        let fi = app
            .state::<crate::app::store::SettingsStore>()
            .current
            .lock()
            .map_err(|_| "อ่านค่าตั้งไม่ได้")?
            .frame_img
            .clone();
        let m = movie.ok_or("ไม่ได้บอกไฟล์หนัง")?;
        calc::save_dir(Path::new(&m), fi.folder().as_deref())
    } else {
        super::full::cache_root(&app)?
    };
    let at = existing_dir(&dir);
    Ok(judge(
        need_of(frames, w, h, deep),
        crate::app::outfile::free_space(&at),
        &dir,
    ))
}

#[cfg(test)]
#[path = "space_tests.rs"]
mod tests;
