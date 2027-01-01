//! ส่งไฟล์ที่ตัดจากฉากลงถังขยะ เมื่อผู้ใช้ลบฉากแล้วติ๊กเอง (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.17.5)
//! 🔴 ที่เดียวของโฟลเดอร์นี้ที่ลบไฟล์ ลบได้เฉพาะไฟล์ที่ฉากจดไว้และยังเป็นไฟล์เดิมที่ตัดออกมา ห้ามลบถาวร ห้ามแตะไฟล์หนัง
use std::collections::HashSet;
use std::path::Path;

use super::edit::file_name;
use super::key;
use super::saved::{Scene, SceneFile};
use crate::app::outfile::{drive_is_fixed, is_away};
use crate::app::reading;
use crate::app::winutil::file_id;

/// ไฟล์ที่ไม่อยู่ในโฟลเดอร์แล้ว
#[derive(Debug, Default)]
pub struct Gone {
    /// รวมที่หายไปก่อนหน้านี้
    pub paths: HashSet<String>,
    /// ส่งลงถังขยะครั้งนี้กี่ไฟล์
    pub sent: usize,
}

/// ดูทุกไฟล์ก่อนส่งไฟล์แรก มีไฟล์ที่ส่งไม่ได้ไม่ส่งเลย
pub fn toss(
    scenes: &[Scene],
    trash: &dyn Fn(&Path) -> Result<(), String>,
) -> (Gone, Result<(), String>) {
    let files = || {
        scenes
            .iter()
            .flat_map(|s| s.files.iter().map(move |f| (s, f)))
    };
    let mut gone = Gone::default();
    for (scene, file) in files() {
        if let Err(why) = check(scene, file) {
            return (gone, Err(refused(file, why)));
        }
    }
    for (_, file) in files() {
        let path = Path::new(&file.path);
        if path.exists() {
            if let Err(why) = trash(path) {
                return (gone, Err(refused(file, &why)));
            }
            gone.sent += 1;
        }
        gone.paths.insert(key(&file.path));
    }
    (gone, Ok(()))
}

fn refused(file: &SceneFile, why: &str) -> String {
    format!(
        "ส่ง {} ลงถังขยะไม่ได้ {why} ฉากยังอยู่ในรายการ",
        file_name(&file.path)
    )
}

fn check(scene: &Scene, file: &SceneFile) -> Result<(), &'static str> {
    let path = Path::new(&file.path);
    let facts = match std::fs::metadata(path) {
        Ok(facts) => facts,
        // ไดรฟ์ไม่ได้ต่อ ไฟล์ยังอยู่ในนั้น เดิมนับว่าส่งแล้ว (BUGS ข้อ 1526)
        Err(_) if is_away(path) => {
            return Err("ไดรฟ์ที่เก็บไฟล์นี้ไม่ได้ต่ออยู่ ต่อไดรฟ์ก่อน หรือลบโดยไม่ติ๊กส่งไฟล์ลงถังขยะ");
        }
        // ผู้ใช้ลบไปเองแล้ว
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(_) => return Err("อ่านไฟล์นี้ไม่ได้ จึงไม่รู้ว่าเป็นไฟล์เดิมไหม"),
    };
    let film = Path::new(&scene.file.path);
    // ชื่อต่างกันแต่เป็นไฟล์เดียวกันได้ (hard link)
    let twin = file_id(path).is_some_and(|id| file_id(film) == Some(id));
    if key(&file.path) == key(&scene.file.path) || twin {
        return Err("เป็นไฟล์หนังต้นฉบับ");
    }
    if !facts.is_file() || facts.len() != file.bytes {
        return Err("ไฟล์ขนาดไม่เท่าตอนตัด อาจถูกแก้หรือเป็นคนละไฟล์กัน");
    }
    if !drive_is_fixed(path) {
        return Err("ไดรฟ์นี้ไม่มีถังขยะ ลบแล้วกู้คืนไม่ได้");
    }
    if !reading::is_free(path) {
        let other = "ไฟล์เปิดอยู่ในโปรแกรมอื่น";
        return Err(reading::by_us(path).map_or(other, |_| reading::BY_US));
    }
    Ok(())
}

#[cfg(test)]
#[path = "bin_tests.rs"]
mod tests;
