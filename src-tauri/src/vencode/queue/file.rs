//! encode-queue.json คิวที่จำข้ามการปิดโปรแกรม (BUGS ข้อ 1069) · อ่านไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง บอกเหตุผล ไม่ถือว่าคิวว่าง และไม่เขียนทับ
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::parts::Home;
use super::{EncodeItem, EncodeState};
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::store::write_atomic;

#[derive(Default, Deserialize)]
struct Saved {
    items: Vec<EncodeItem>,
    #[serde(default)]
    parts: Vec<Home>,
}

#[derive(Serialize)]
pub struct Saving<'a> {
    pub items: &'a [EncodeItem],
    /// โฟลเดอร์ที่อาจมีท่อนค้างอยู่ รวมของเรื่องที่เอาออกจากคิวไปแล้ว
    pub parts: &'a [Home],
}

#[derive(Default)]
pub struct Loaded {
    pub items: Vec<EncodeItem>,
    pub parts: Vec<Home>,
    /// ไฟล์หลักดี คัดลอกเป็นไฟล์สำรองได้
    pub main_ok: bool,
    pub broken: Option<String>,
}

/// เรื่องที่ทำค้างตอนโปรแกรมปิดหรือไฟดับ กลับเป็นรอ ไม่เริ่มเอง · ได้ผลแล้วเหลือแค่คำสั่งของผู้ใช้ นับว่าเสร็จ
pub fn load(file: &Path) -> Loaded {
    match jsonfile::load::<Saved>(file) {
        Ok(read) => {
            if !read.ok {
                actlog::note("กู้คิว encode จากไฟล์สำรอง", &file.display().to_string());
            }
            let mut items = read.data.items;
            for item in &mut items {
                if item.state == EncodeState::Work {
                    item.state = if item.result.is_some() {
                        EncodeState::Done
                    } else {
                        EncodeState::Wait
                    };
                }
            }
            Loaded {
                items,
                parts: read.data.parts,
                main_ok: read.ok,
                broken: None,
            }
        }
        Err(why) => {
            actlog::note("อ่านคิว encode ไม่ได้", &why);
            Loaded {
                broken: Some(why),
                ..Loaded::default()
            }
        }
    }
}

/// ย้ายไฟล์ที่อ่านไม่ได้ไปชื่ออื่นในโฟลเดอร์เดิม ไม่ลบ วันหลังยังเอามาแกะได้
pub fn set_aside(file: &Path) -> Result<(), String> {
    let at = crate::grab::now_ms();
    for from in [file.to_path_buf(), file.with_extension("json.bak")] {
        let ext = from.extension().unwrap_or_default().to_string_lossy();
        let to = file.with_extension(format!("broken-{at}.{ext}"));
        match std::fs::rename(&from, &to) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                return Err(format!("เก็บไฟล์คิวเดิมไว้ชื่ออื่นไม่ได้ {e}"));
            }
            _ => {}
        }
    }
    Ok(())
}

pub fn save(file: &Path, all: &Saving, main_ok: bool) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(all).map_err(|e| e.to_string())?;
    write_atomic(file, &bytes, main_ok).map_err(|e| format!("บันทึกคิวไม่ได้ {e}"))
}
