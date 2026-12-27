//! ไฟล์ที่ตัวเฝ้าเห็นแล้ว เปลี่ยนชื่อ ย้าย ห่อใหม่ หรือถูกแก้ ยังนับเป็นไฟล์เดิม (BUGS ข้อ 1235 · AUDIT encode ข้อ 18)
//! ไม่ตามแล้วใส่โปสเตอร์ให้หนังเก่าในโฟลเดอร์ที่เฝ้า หนังเรื่องนั้นเข้าคิวแปลงเอง
//! ที่โปรแกรมทำเอง app/moved.rs เป็นคนบอก · ที่ผู้ใช้เปลี่ยนชื่อใน Explorer ดูจากเลขประจำไฟล์ของ Windows
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::keep::{Keep, Saved};
use super::real::shape_of;
use super::ripe::{Shape, mark, parts};
use crate::app::actlog;
use crate::app::moved::Pair;

type ShapeOf<'a> = &'a dyn Fn(&str) -> Option<Shape>;

pub fn followed(app: &AppHandle, pairs: &[Pair]) {
    if let Some(keep) = app.try_state::<Arc<Keep>>()
        && let Err(why) = keep.follow(pairs, &shape_of)
    {
        actlog::note("จดที่อยู่ใหม่ของไฟล์ในโฟลเดอร์ที่เฝ้าไม่ได้", &why);
    }
}

pub fn edited(app: &AppHandle, path: &Path) {
    let place = path.to_string_lossy().to_string();
    followed(app, &[(place.clone(), place)]);
}

impl Keep {
    /// เฉพาะไฟล์ที่เห็นแล้ว ไฟล์ใหม่ที่ยังรอให้นิ่งไม่ถูกข้าม
    pub(super) fn follow(&self, pairs: &[Pair], shape: ShapeOf) -> Result<(), String> {
        let places = self.read(|s| {
            // ย้ายหลายต่อผ่านชื่อชั่วคราว ต่อถัดไปหาจากที่เพิ่งย้ายมาด้วย
            let mut moved: Vec<&String> = vec![];
            for (from, to) in pairs {
                let from = from.to_lowercase();
                let known = s.seen.iter().any(|m| parts(m).0 == from);
                if known || moved.iter().any(|place| place.to_lowercase() == from) {
                    moved.push(to);
                }
            }
            moved
        })?;
        let new: Vec<String> = places
            .into_iter()
            .filter_map(|place| Some(mark(place, shape(place)?)))
            .collect();
        if new.is_empty() {
            return Ok(());
        }
        self.edit(|s| {
            s.seen.extend(new);
            Ok(())
        })
    }
}

impl Saved {
    /// จำไฟล์ที่เห็นแล้ว · ไฟล์ที่ถูกแก้หรือแทนด้วยไฟล์ใหม่ชื่อเดิม รูปร่างเก่าไม่ต้องจำต่อ
    pub(super) fn saw(&mut self, marks: &[String]) {
        let places: HashSet<&str> = marks.iter().map(|m| parts(m).0).collect();
        self.seen.retain(|m| !places.contains(parts(m).0));
        self.seen.extend(marks.iter().cloned());
        let seen = &self.seen;
        self.ids.retain(|m, _| seen.contains(m));
    }

    /// เลิกจำไฟล์ของโฟลเดอร์ที่ไม่ได้อยู่ในรายการแล้ว ไม่งั้นไฟล์ที่จำไว้โตอย่างเดียว (AUDIT encode ข้อ 88)
    /// ไฟล์ที่หายไปจากโฟลเดอร์ที่ยังเฝ้าอยู่จำต่อ ไดรฟ์อ่านได้ไม่ครบชั่วครู่แล้วเลิกจำ หนังทั้งโฟลเดอร์จะเข้าคิวใหม่
    pub(super) fn forget_left(&mut self) {
        let dirs: Vec<String> = self.folders.iter().map(|f| f.dir.to_lowercase()).collect();
        let watched = |m: &String| {
            let place = Path::new(parts(m).0);
            dirs.iter().any(|dir| place.starts_with(dir))
        };
        self.seen.retain(watched);
        self.ids.retain(|m, _| watched(m));
    }

    /// ชื่อเดิมของไฟล์นี้ในโฟลเดอร์เดียวกัน · เลขประจำไฟล์ ขนาด และเวลาต้องตรงทั้งหมด
    /// ย้ายมาจากโฟลเดอร์อื่นไม่นับ ผู้ใช้อาจย้ายมาเพื่อให้แปลง
    pub(super) fn old_name(&self, dir: &str, file: &str, shape: Shape, id: &str) -> Option<&str> {
        let now = mark(file, shape);
        let mine = self.ids.iter().filter(|(_, known)| *known == id);
        mine.map(|(mark, _)| parts(mark))
            .find(|(place, was)| {
                *was == parts(&now).1 && Path::new(place).starts_with(dir.to_lowercase())
            })
            .map(|(place, _)| place)
    }
}

#[cfg(test)]
#[path = "follow_tests.rs"]
mod tests;
