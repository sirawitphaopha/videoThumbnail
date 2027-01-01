//! scenes.json ฉากทั้งหมดกับรายการเล่นต่อกันในหน่วยความจำ แก้แล้วเขียนทั้งไฟล์ทันที (BUGS ข้อ 1112)
//! 🔴 อ่านไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง ไม่ถือว่าว่าง ไม่เขียนทับ · ลองอ่านใหม่ทุกครั้งที่ถาม ไฟล์ที่ถูกโปรแกรมอื่นจับไว้ชั่วคราวใช้ต่อได้เอง
//! แก้บนสำเนาแล้วค่อยสลับเข้า เขียนไม่สำเร็จหรือล้มกลางทาง ในหน่วยความจำกับในไฟล์ยังตรงกัน
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::lists::SceneList;
use super::saved::Scene;
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;

/// ทั้งไฟล์ · scenes ต้องมีเสมอ ไฟล์ที่ไม่มีช่องนี้ไม่ใช่ไฟล์ของเรา ถือว่าเสีย
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
struct Book {
    scenes: Vec<Scene>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    lists: Vec<SceneList>,
    #[serde(flatten)]
    rest: Map<String, Value>,
}

#[derive(Default)]
struct Shelf {
    /// None คือยังอ่านไม่ได้
    book: Option<Book>,
    /// ไฟล์หลักอ่านได้ คัดลอกเป็นไฟล์สำรองได้
    main_ok: bool,
    /// ใช้ไฟล์สำรองตั้งแต่เปิดโปรแกรม บอกจนปิด
    old: bool,
}

pub struct Scenes {
    file: PathBuf,
    shelf: Mutex<Shelf>,
}

/// ผลของการแก้
pub struct Edited<T> {
    pub made: T,
    /// รายการต่างจากเดิม เขียนไฟล์แล้ว
    pub changed: bool,
}

impl Shelf {
    fn open(&mut self, file: &Path) -> Result<&mut Book, String> {
        if self.book.is_none() {
            let read = jsonfile::load::<Book>(file)?;
            if !read.ok {
                actlog::note("กู้ฉากที่จำไว้จากไฟล์สำรอง", &file.display().to_string());
            }
            (self.main_ok, self.old) = (read.ok, !read.ok);
            self.book = Some(read.data);
        }
        self.book.as_mut().ok_or_else(|| "อ่านฉากที่จำไว้ไม่ได้".into())
    }
}

impl Scenes {
    pub fn new(file: PathBuf) -> Self {
        Self {
            file,
            shelf: Mutex::default(),
        }
    }

    pub fn read<T>(&self, look: impl FnOnce(&[Scene]) -> T) -> Result<T, String> {
        let mut shelf = self.shelf.lock_peek();
        Ok(look(&shelf.open(&self.file)?.scenes))
    }

    pub fn lists(&self) -> Result<Vec<SceneList>, String> {
        let mut shelf = self.shelf.lock_peek();
        Ok(shelf.open(&self.file)?.lists.clone())
    }

    /// ไฟล์หลักดีอยู่ ไม่ได้กู้มาจากไฟล์สำรองซึ่งเก่ากว่าหนึ่งรุ่น
    pub fn sound(&self) -> bool {
        let mut shelf = self.shelf.lock_peek();
        shelf.open(&self.file).is_ok() && shelf.main_ok
    }

    /// กำลังใช้ฉบับสำรองที่เก่ากว่า พร้อมบอกว่าไฟล์เดิมอยู่ไหน
    pub fn aged(&self) -> Option<String> {
        let folder = self.file.parent().unwrap_or(Path::new(""));
        let old = self.shelf.lock_peek().old;
        old.then(|| jsonfile::say_old("ฉาก", folder))
    }

    pub fn edit<T>(
        &self,
        change: impl FnOnce(&mut Vec<Scene>) -> Result<T, String>,
    ) -> Result<Edited<T>, String> {
        self.change(|book| change(&mut book.scenes))
    }

    pub fn edit_lists<T>(
        &self,
        change: impl FnOnce(&mut Vec<SceneList>) -> Result<T, String>,
    ) -> Result<Edited<T>, String> {
        self.change(|book| change(&mut book.lists))
    }

    fn change<T>(
        &self,
        change: impl FnOnce(&mut Book) -> Result<T, String>,
    ) -> Result<Edited<T>, String> {
        let mut shelf = self.shelf.lock_strict()?;
        let now = shelf.open(&self.file)?;
        let mut next = now.clone();
        let made = change(&mut next)?;
        let changed = next != *now;
        if changed {
            self.save(&next, shelf.main_ok)?;
            *shelf = Shelf {
                book: Some(next),
                main_ok: true,
                old: shelf.old,
            };
        }
        Ok(Edited { made, changed })
    }

    fn save(&self, book: &Book, main_ok: bool) -> Result<(), String> {
        let failed = |e: String| format!("บันทึกฉากไม่ได้ {e}");
        if !main_ok && self.file.exists() {
            // กู้จากไฟล์สำรองมา ไฟล์หลักที่อ่านไม่ได้เก็บไว้ชื่ออื่น วันหลังยังแกะได้
            let aside = format!("broken-{}.json", crate::grab::now_ms());
            std::fs::copy(&self.file, self.file.with_extension(aside))
                .map_err(|e| failed(e.to_string()))?;
        }
        let bytes = serde_json::to_vec_pretty(book).map_err(|e| failed(e.to_string()))?;
        write_atomic(&self.file, &bytes, main_ok).map_err(|e| failed(e.to_string()))
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
