//! ที่จำว่าเพลงของแต่ละตอนอยู่ตรงไหน หนึ่งไฟล์ต่อหนึ่งโฟลเดอร์หนัง เก็บในที่เก็บข้อมูลของโปรแกรม (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
//! ไฟล์หนังเปลี่ยนแล้วหาใหม่ · ที่คนตั้งเองอยู่ต่อเมื่อหนังยาวเท่าเดิม ฝังปกหรือแก้ป้ายด้วยโปรแกรมอื่นเสียงไม่เปลี่ยน (AUDIT encode ข้อ 54)
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::voice;
use crate::app::actlog;
use crate::app::held;
use crate::app::held::Kept as File;
use crate::app::store::write_atomic;
use crate::audio::audiograph::cache_file;

/// เปลี่ยนวิธีหาเมื่อไหร่เพิ่มเลข ที่หาเองหาใหม่ ที่คนตั้งอยู่ครบ
const VERSION: u32 = 2;
/// ยาวต่างกันไม่เกินนี้คือหนังตัวเดิม วินาที
const SAME: f64 = 0.05;
pub const UNREADABLE: &str = "อ่านไฟล์หนังไม่ได้ ไดรฟ์อาจถอดออกอยู่ ช่วงเพลงที่ตั้งไว้ยังอยู่ครบ";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum By {
    /// ชื่อบทในไฟล์
    Chapter,
    Sound,
    /// คนตั้งเอง
    Hand,
}

/// ไม่มีช่วงคือดูแล้วไม่มีเพลง
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Song {
    pub span: Option<[f64; 2]>,
    pub by: By,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Kept {
    /// ขนาดกับเวลาแก้ไขของไฟล์หนัง
    pub stamp: String,
    /// ความยาวหนังตอนที่คนตั้งเพลงเอง วินาที · 0 คือยังไม่มีใครตั้ง
    pub long: f64,
    /// ลายเสียงกลางเรื่องตอนที่คนตั้งเพลงเอง (voice.rs) ทั้งซีซันยาวเท่ากันได้ ความยาวอย่างเดียวบอกไม่ได้ว่าเป็นตอนไหน · ว่างคือรุ่นก่อนไม่ได้จด
    pub voice: Vec<String>,
    /// ไม่มีคือยังไม่ได้หา
    pub op: Option<Song>,
    pub ed: Option<Song>,
    /// ตอนหามีตอนอื่นให้เทียบกี่ตอน ตอนใหม่เข้ามาแล้วเรื่องที่ยังไม่เจอได้หาใหม่
    pub among: usize,
}

impl Kept {
    /// เหลือเฉพาะที่คนตั้งเอง ที่หาเองหาใหม่ได้
    fn only_hand(&mut self) {
        let mine = |s: Option<Song>| s.filter(|s| s.by == By::Hand);
        (self.op, self.ed) = (mine(self.op), mine(self.ed));
    }

    /// ยังต้องหาไหม เมื่อมีตอนอื่นให้เทียบ others ตอน
    pub fn wants(&self, others: usize) -> bool {
        let open = |song: &Option<Song>| match song {
            None => true,
            Some(s) => s.span.is_none() && s.by != By::Hand && others > self.among,
        };
        open(&self.op) || open(&self.ed)
    }
}

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
struct Book {
    version: u32,
    /// ไว้ให้คนเปิดไฟล์ดูรู้ว่าของโฟลเดอร์ไหน
    folder: String,
    films: BTreeMap<String, Kept>,
}

pub struct Shelf(pub PathBuf);

impl Shelf {
    fn file(&self, film: &Path) -> Option<(PathBuf, String, String)> {
        let folder = film.parent()?.to_string_lossy().to_lowercase();
        let name = film.file_name()?.to_string_lossy().to_lowercase();
        Some((cache_file(&self.0, &folder), folder, name))
    }

    /// ไฟล์หลักเสียใช้ไฟล์สำรอง เสียทั้งคู่เริ่มใหม่ ของเสียเก็บไว้ชื่ออื่น · เดิมตั้งเพลงของทั้งโฟลเดอร์ไม่ได้อีกเลย (BUGS ข้อ 1526)
    /// คืนด้วยว่าไฟล์หลักดีไหม
    fn open(file: &Path) -> Result<(Book, bool), String> {
        let (mut book, main_ok) = match held::json::<Book>(file) {
            File::Good(book) => (book, true),
            File::Unread(e) => return Err(format!("อ่านที่จำเพลงไว้ไม่ได้ {e}")),
            File::Gone | File::Broken(_) => {
                let old = held::json::<Book>(&file.with_extension("json.bak"));
                (old.good().unwrap_or_default(), !file.exists())
            }
        };
        if book.version != VERSION {
            book.films.values_mut().for_each(Kept::only_hand);
        }
        Ok((book, main_ok))
    }

    /// ไฟล์หนังเปลี่ยนไปแล้วได้เฉพาะที่คนตั้งเอง ถ้าหนังยังยาวเท่าเดิม · long ถามความยาวตอนนี้ ถามเมื่อจำเป็นเท่านั้น
    /// 🔴 อ่านความยาวไม่ได้ไม่ใช่หนังคนละเรื่อง บอกว่าอ่านไม่ได้ · เดิมได้ของว่าง ไดรฟ์ไม่ได้ต่อแล้วช่วงที่ตั้งเองถูกเขียนทับ (BUGS ข้อ 1525)
    pub fn get(
        &self,
        film: &Path,
        stamp: &str,
        long: impl Fn() -> Option<f64>,
        voice: impl Fn() -> Option<Vec<String>>,
    ) -> Result<Kept, String> {
        let fresh = Kept {
            stamp: stamp.into(),
            ..Kept::default()
        };
        let Some((file, _, name)) = self.file(film) else {
            return Ok(fresh);
        };
        let Some(mut kept) = Self::open(&file)?.0.films.remove(&name) else {
            return Ok(fresh);
        };
        if kept.stamp != stamp {
            if kept.long <= 0.0 {
                return Ok(fresh);
            }
            let now = long().ok_or(UNREADABLE)?;
            if (now - kept.long).abs() > SAME {
                return Ok(fresh);
            }
            // สลับชื่อตอนนอกโปรแกรม ช่วงที่ตั้งเองต้องไม่ไปติดอีกตอน (AUDIT รอบ 3 ข้อ 93 · BUGS ข้อ 1533)
            if !voice::told(&kept.voice) {
                kept.voice.clear();
            } else if !voice::same(&kept.voice, &voice().ok_or(UNREADABLE)?) {
                return Ok(fresh);
            }
            kept.only_hand();
            kept.stamp = stamp.into();
        }
        Ok(kept)
    }

    pub fn put(&self, film: &Path, kept: Kept) -> Result<(), String> {
        let (file, folder, name) = self.file(film).ok_or("ที่อยู่ไฟล์ไม่ครบ")?;
        let (mut book, main_ok) = Self::open(&file)?;
        if !main_ok {
            let aside = file.with_extension(format!("broken-{}.txt", crate::grab::now_ms()));
            std::fs::copy(&file, &aside).map_err(|e| format!("เก็บไฟล์ที่จำเพลงซึ่งเสียไว้ไม่ได้ {e}"))?;
            actlog::note("ไฟล์ที่จำช่วงเพลงเสีย เก็บไว้ชื่ออื่น", &aside.display().to_string());
        }
        (book.version, book.folder) = (VERSION, folder);
        book.films.insert(name, kept);
        let bytes = serde_json::to_vec_pretty(&book).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&self.0).map_err(|e| format!("สร้างที่จำเพลงไม่ได้ {e}"))?;
        write_atomic(&file, &bytes, main_ok).map_err(|e| format!("จำเพลงไม่ได้ {e}"))
    }

    /// ไฟล์ที่โปรแกรมเปลี่ยนชื่อ ย้าย หรือแก้เอง คู่ละ (ที่เดิม ที่ใหม่) ทุกคู่พร้อมกัน ที่จำไว้ตามไป (BUGS ข้อ 1212)
    /// ขนาดหรือเวลาแก้ไขเปลี่ยนด้วย ตามไปเฉพาะที่คนตั้งเอง · ของที่เดิมไม่ลบ ลายไม่ตรงกับไฟล์ไหนแล้วจึงไม่มีใครหยิบไปใช้
    pub fn follow(
        &self,
        pairs: &[(PathBuf, PathBuf)],
        stamp: impl Fn(&Path) -> String,
    ) -> Result<(), String> {
        let mut going = vec![];
        for (from, to) in pairs {
            let Some((file, _, name)) = self.file(from) else {
                continue;
            };
            let Some(mut kept) = Self::open(&file)?.0.films.remove(&name) else {
                continue;
            };
            let now = stamp(to);
            if body(&kept.stamp) != body(&now) {
                kept.only_hand();
                // โปรแกรมอาจเพิ่งเปลี่ยนเสียงเอง ลายเดิมใช้เทียบไม่ได้แล้ว
                kept.voice.clear();
            }
            kept.stamp = now;
            if kept.op.is_some() || kept.ed.is_some() {
                going.push((to, kept));
            }
        }
        // อ่านครบทุกคู่ก่อนเขียน สองไฟล์สลับชื่อกันจะได้ไม่ทับกัน
        going
            .into_iter()
            .try_for_each(|(to, kept)| self.put(to, kept))
    }
}

/// ลายของไฟล์ส่วนที่ไม่ใช่ที่อยู่ คือขนาดกับเวลาแก้ไข (scene/head.rs)
fn body(stamp: &str) -> &str {
    stamp.split_once('|').map_or("", |(_, body)| body)
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
