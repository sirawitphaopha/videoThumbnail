//! ปกที่คนจับคู่และครอปไว้เอง ดึงใหม่แล้วไม่ทับเงียบ ๆ กดจับคู่แล้วถามก่อน
//! (พี่กัน "เรื่องไหนที่ผู้ใช้จับคู่เเล้ว ครอปเเล้ว ถ้าดึงมาใหม่เเล้วกดจับคู่ ระบบจะถามว่าจะให้ทับภาพเดิมไหม" BUGS ข้อ 794)
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::covers::{CoverRec, chosen_path, dir_of, read_all};
use super::covers_keep::all_ids;
use super::covers_link::link_geo;
use super::covers_url::image_dims;
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::cover::link::{LinkedCover, link_remove};
use crate::cover::poster_image::Geometry;

/// ปกตั้งที่อยู่บนชั้นตอนนี้
fn on_shelf(app: &AppHandle, rec: &CoverRec) -> Option<LinkedCover> {
    let ids = all_ids(rec);
    app.state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .filter(|m| ids.contains(&m.id))
        .find_map(|m| m.linked.iter().find(|l| l.orient == "tall").cloned())
}

fn same_frame(a: &Geometry, b: &Geometry) -> bool {
    a.rotate == b.rotate
        && a.flip == b.flip
        && [(a.x, b.x), (a.y, b.y), (a.w, b.w), (a.h, b.h)]
            .iter()
            .all(|(p, q)| (p - q).abs() < 0.002)
}

/// ปกบนชั้นเป็นของที่คนทำไว้ไหม · put คือกรอบที่ระบบนี้จับคู่ไปล่าสุด
/// รูปมาจากที่อื่น หรือกรอบไม่ตรงกับที่ระบบจับคู่ไป แปลว่าคนไปทำในหน้าจับคู่ปก
/// เรื่องเก่าที่ยังไม่มี by_user นับเฉพาะที่ครอปด้วยมือ · เวอร์ชันเก่ายืนยันให้เองได้ ไม่นับว่าคนจับคู่ (พี่กัน "มันเวอรืชั่นเก่า" BUGS ข้อ 797)
pub(super) fn by_person(
    dir: &Path,
    old: &CoverRec,
    shelf: &LinkedCover,
    put: Option<&Geometry>,
) -> bool {
    let moved = matches!((put, &shelf.geo), (Some(p), Some(g)) if !same_frame(p, g));
    let by_hand = old.method == "manual" || old.geo.is_some();
    !Path::new(&shelf.source).starts_with(dir) || old.by_user || (old.linked && (by_hand || moved))
}

/// หลังดึงใหม่ ปกบนชั้นเป็นของที่คนทำไว้และปกรอบใหม่ไม่ใช่อันเดิม ต้องถามก่อนทับ
pub(super) fn mark(app: &AppHandle, old: Option<&CoverRec>, rec: &mut CoverRec) {
    let (Some(shelf), Ok(dir)) = (on_shelf(app, rec), dir_of(app)) else {
        return;
    };
    let before = old.unwrap_or(rec);
    let dims = chosen_path(before).and_then(|p| image_dims(&p).ok());
    rec.by_user = by_person(&dir, before, &shelf, Some(&link_geo(before, dims)));
    rec.ask_over = rec.by_user && !rec.linked;
}

/// รูปปกที่อยู่บนชั้นตอนนี้ ให้หน้าต่างถามก่อนทับวางเทียบกับปกใหม่
#[tauri::command]
pub fn jav_cover_on_shelf(app: AppHandle, code: String) -> Option<String> {
    let rec = read_all(&app).remove(&code.trim().to_ascii_uppercase())?;
    on_shelf(&app, &rec)
        .map(|l| l.thumb)
        .filter(|t| !t.is_empty())
}

/// เรื่องที่ยังรอจับคู่ เอาปกที่ระบบเคยจับคู่ให้ออกจากชั้น ชั้นตรงกับหน้าตรวจทานปก (พี่กัน "ตัวโปรแกรมมันควรอัปเดตเอง" BUGS ข้อ 797)
/// ปกที่คนจับคู่เองกับรูปที่ไม่ได้มาจากตัวดึงปก ไม่แตะ · คืนจำนวนไฟล์หนังที่เอาปกออก
#[tauri::command(async)]
pub fn jav_cover_off_shelf(app: AppHandle, code: String) -> Result<usize, String> {
    let code = code.trim().to_ascii_uppercase();
    let rec = read_all(&app).remove(&code).ok_or("ไม่เจอปกของรหัสนี้")?;
    if rec.linked || rec.by_user {
        return Ok(0);
    }
    let (dir, ids) = (dir_of(&app)?, all_ids(&rec));
    let ours = |l: &LinkedCover| Path::new(&l.source).starts_with(&dir);
    let gone: Vec<String> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .filter(|m| ids.contains(&m.id) && !m.linked.is_empty() && m.linked.iter().all(ours))
        .map(|m| m.id.clone())
        .collect();
    for id in &gone {
        link_remove(app.clone(), app.state(), app.state(), id.clone())?;
    }
    if !gone.is_empty() {
        actlog::note(
            "เอาปกที่รอจับคู่ออกจากชั้น",
            &format!("{code} · {} ไฟล์", gone.len()),
        );
    }
    Ok(gone.len())
}

#[cfg(test)]
#[path = "covers_over_tests.rs"]
mod tests;
