//! ภาพเคลื่อนไหวในรายการภาพที่บันทึกของเรื่อง (BUGS ข้อ 1113) · คลังรุ่นเก่าไม่มีช่องพวกนี้ ทุกภาพจึงเป็นภาพนิ่ง
//! ภาพนิ่งของเฟรมหนึ่งมีได้ภาพเดียวต่อแบบ บันทึกซ้ำจึงแทนด้วยเลขเฟรม · ภาพเคลื่อนไหวเริ่มเฟรมเดียวกันได้หลายไฟล์ แทนด้วยที่อยู่
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::State;

use super::{SavedFrame, SavedOut, calc, file_ms};
use crate::app::lock::LockExt;
use crate::app::store::{Settings, SettingsStore};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Moving {
    /// gif webp avif
    pub kind: String,
    /// ความยาวกับจำนวนเฟรมที่อ่านจากไฟล์จริง
    pub seconds: f64,
    pub frames: u64,
}

/// จดภาพเคลื่อนไหว n คือเลขเฟรมแรกของช่วง
pub fn record_moving(list: &mut Vec<SavedFrame>, n: u32, path: &str, moving: Moving, at: i64) {
    list.retain(|s| !calc::same_path(Path::new(&s.path), Path::new(path)));
    list.push(SavedFrame {
        n,
        path: path.to_string(),
        at: Some(at),
        moving: Some(moving),
        ..SavedFrame::default()
    });
    // เรียงแบบคงลำดับเดิม ภาพนิ่งของเฟรมเดียวกันอยู่ก่อน
    list.sort_by_key(|s| s.n);
}

/// ภาพเคลื่อนไหวที่จดไว้ พร้อมบอกว่าไฟล์ยังอยู่ไหม
pub fn moving_out(recorded: &[SavedFrame]) -> impl Iterator<Item = SavedOut> + '_ {
    recorded
        .iter()
        .filter(|r| r.moving.is_some())
        .map(|r| SavedOut {
            n: r.n,
            path: r.path.clone(),
            tag: String::new(),
            exists: Path::new(&r.path).is_file(),
            recorded: true,
            at: r.at.or_else(|| file_ms(&r.path)),
            moving: r.moving.clone(),
        })
}

/// โฟลเดอร์ของภาพเคลื่อนไหวกับคลิปที่ตัดจากหนังเรื่องนี้ แยกโฟลเดอร์ละเรื่อง · ไม่ได้ตั้งใช้ที่เดียวกับภาพเฟรม
pub fn clips_dir(set: &Settings, film: &Path) -> PathBuf {
    let own = set.anim.dir.trim();
    let folder = if own.is_empty() {
        set.frame_img.folder()
    } else {
        Some(PathBuf::from(own))
    };
    calc::save_dir(film, folder.as_deref())
}

/// บอกหน้าจอว่าไฟล์จะไปอยู่ที่ไหน ที่เดียวกับที่บันทึกจริง
#[tauri::command]
pub fn grab_clips_dir(settings: State<'_, SettingsStore>, movie: &str) -> String {
    let set = settings.current.lock_or_recover();
    clips_dir(&set, Path::new(movie)).to_string_lossy().into()
}

/// ชื่อไฟล์ของภาพเคลื่อนไหวที่โปรแกรมทำ ดูจากนามสกุล
pub fn is_moving_name(name: &str) -> bool {
    let kind = Path::new(name).extension().unwrap_or_default();
    ["gif", "webp", "avif"]
        .iter()
        .any(|known| kind.eq_ignore_ascii_case(known))
}

#[cfg(test)]
#[path = "moving_tests.rs"]
mod tests;
