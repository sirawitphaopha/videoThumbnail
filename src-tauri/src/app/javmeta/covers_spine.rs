//! สันกล่องของปกที่ใช้อยู่ เก็บแค่ค่ากรอบเหมือนปกหน้า ไม่เขียนไฟล์ใหม่ (BUGS ข้อ 761 · ใช้กับชั้นวางแบบสันกล่อง ROADMAP ข้อ 75.2) · รูปสันย่อของชั้นเป็นไฟล์พัก อยู่ spine_pics.rs
//! เครต jacket-split เป็นคนหา (jacket.rs · BUGS ข้อ 787)
use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::covers::{CoverRec, chosen_path, read_all, set_spine};
use super::covers_cands::fill_looks;
use super::jacket::{Kind, Level, Look, look_at};

/// คนครอปปกหน้าห่างจากที่เครตหาได้ไม่เกินเท่านี้ ขอบขวาของสันชนกับปกหน้าของคนพอดี
const TOUCH: f32 = 0.02;

/// กรอบสันเป็นสัดส่วนของความกว้างรูป สูงเต็มภาพ
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Spine {
    pub x: f32,
    pub w: f32,
    /// เครตมั่นใจ 80% ขึ้นไป
    pub sure: bool,
}

/// สันที่ติดกับปกหน้าซึ่งเริ่มที่ front
pub fn beside(look: &Look, front: f32) -> Option<Spine> {
    if look.kind != Kind::Spine {
        return None;
    }
    let touch = (front - look.front_x).abs() <= TOUCH && front > look.spine_x;
    let right = if touch { front } else { look.front_x };
    Some(Spine {
        x: look.spine_x,
        w: right - look.spine_x,
        sure: look.level >= Level::Medium,
    })
}

/// สันของปกที่ใช้อยู่ · รูปที่หมุน พลิก หรือเอียงไว้ ค่ากรอบไม่ตรงกับรูปต้นฉบับ ไม่หา
pub fn of(rec: &CoverRec) -> Option<Spine> {
    let front = match &rec.geo {
        Some(g) if g.rotate != 0 || g.flip || g.tilt.abs() > 0.001 => return None,
        Some(g) => g.x as f32,
        None => rec.x,
    };
    let path = chosen_path(rec)?;
    let known = rec.cands.iter().find(|c| c.path == path);
    let look = match known.and_then(|c| c.look.clone()) {
        Some(l) => l,
        None => look_at(&path)?,
    };
    beside(&look, front)
}

/// เติมผลของเครตให้เรื่องที่ดึงไว้ก่อนมีระบบนี้ ทำเบื้องหลังรอบเดียวต่อการเปิดโปรแกรม
pub fn fill_missing(app: &AppHandle) {
    static STARTED: AtomicBool = AtomicBool::new(false);
    if STARTED.swap(true, Ordering::Relaxed) {
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || {
        for mut rec in read_all(&app).into_values() {
            let filled = fill_looks(&mut rec.cands);
            if (filled || !rec.spine_done) && chosen_path(&rec).is_some() {
                set_spine(&app, &rec, of(&rec));
            }
        }
        super::covers_same::sweep(&app);
        // เรื่องที่ได้ปกมาก่อนมีใบย่อ ทำย้อนหลังให้ครบ (BUGS ข้อ 1428.2)
        let all: Vec<CoverRec> = read_all(&app).into_values().collect();
        super::spine_pics::ahead(&app, &all);
    });
}

#[cfg(test)]
#[path = "covers_spine_tests.rs"]
mod tests;
