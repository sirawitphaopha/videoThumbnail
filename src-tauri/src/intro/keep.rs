//! ที่จำว่าเพลงของแต่ละตอนอยู่ตรงไหน หนึ่งไฟล์ต่อหนึ่งโฟลเดอร์หนัง เก็บในที่เก็บข้อมูลของโปรแกรม (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
//! ไฟล์หนังเปลี่ยนแล้วหาใหม่ · ที่คนตั้งเองไม่ถูกทับ เว้นแต่ไฟล์เปลี่ยน
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::app::store::write_atomic;
use crate::audio::audiograph::cache_file;

/// เปลี่ยนวิธีหาเมื่อไหร่เพิ่มเลข ที่หาเองหาใหม่ ที่คนตั้งอยู่ครบ
const VERSION: u32 = 1;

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
    /// ไม่มีคือยังไม่ได้หา
    pub op: Option<Song>,
    pub ed: Option<Song>,
    /// ตอนหามีตอนอื่นให้เทียบกี่ตอน ตอนใหม่เข้ามาแล้วเรื่องที่ยังไม่เจอได้หาใหม่
    pub among: usize,
}

impl Kept {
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

    fn open(file: &Path) -> Result<Book, String> {
        let bytes = match std::fs::read(file) {
            Ok(b) => b,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Book::default()),
            Err(e) => return Err(format!("อ่านที่จำเพลงไว้ไม่ได้ {e}")),
        };
        let mut book: Book =
            serde_json::from_slice(&bytes).map_err(|e| format!("ไฟล์ที่จำเพลงไว้เสีย {e}"))?;
        if book.version != VERSION {
            let mine = |s: Option<Song>| s.filter(|s| s.by == By::Hand);
            for kept in book.films.values_mut() {
                (kept.op, kept.ed) = (mine(kept.op), mine(kept.ed));
            }
        }
        Ok(book)
    }

    /// ไฟล์หนังเปลี่ยนไปแล้วได้ของว่าง
    pub fn get(&self, film: &Path, stamp: &str) -> Result<Kept, String> {
        let fresh = Kept {
            stamp: stamp.into(),
            ..Kept::default()
        };
        let Some((file, _, name)) = self.file(film) else {
            return Ok(fresh);
        };
        let kept = Self::open(&file)?.films.remove(&name);
        Ok(kept.filter(|k| k.stamp == stamp).unwrap_or(fresh))
    }

    pub fn put(&self, film: &Path, kept: Kept) -> Result<(), String> {
        let (file, folder, name) = self.file(film).ok_or("ที่อยู่ไฟล์ไม่ครบ")?;
        let mut book = Self::open(&file)?;
        (book.version, book.folder) = (VERSION, folder);
        book.films.insert(name, kept);
        let bytes = serde_json::to_vec_pretty(&book).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&self.0).map_err(|e| format!("สร้างที่จำเพลงไม่ได้ {e}"))?;
        write_atomic(&file, &bytes, false).map_err(|e| format!("จำเพลงไม่ได้ {e}"))
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
