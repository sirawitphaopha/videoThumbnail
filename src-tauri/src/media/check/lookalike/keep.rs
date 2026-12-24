//! ที่จำลายของแต่ละเรื่อง กับคู่ที่ผู้ใช้บอกว่าไม่ใช่เรื่องเดียวกัน (แผน encode ชั้น 6.2 · BUGS ข้อ 1186)
//! สองไฟล์แยกกัน ลายสร้างใหม่ได้ เสียแล้วอ่านหนังใหม่ · คู่ที่ผู้ใช้บอกสร้างใหม่ไม่ได้ เสียแล้วไม่เขียนทับ
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::looks::Look;
use crate::app::store::write_atomic;

/// เปลี่ยนวิธีทำลายเมื่อไหร่เพิ่มเลข
const VERSION: u32 = 1;

/// ลายของหนังหนึ่งไฟล์ why คืออ่านไม่ได้เพราะอะไร
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Print {
    /// ขนาดกับเวลาแก้ไขของไฟล์
    pub stamp: String,
    /// วินาทีกับลายฐานสิบหก คั่นด้วยเว้นวรรค
    looks: String,
    pub why: String,
}

impl Print {
    pub fn of(stamp: String, read: Result<Vec<Look>, String>) -> Self {
        let (looks, why) = match read {
            Ok(all) => {
                let one = |l: &Look| format!("{:.2}:{:x}", l.at, l.hash);
                (
                    all.iter().map(one).collect::<Vec<_>>().join(" "),
                    String::new(),
                )
            }
            Err(why) => (String::new(), why),
        };
        Self { stamp, looks, why }
    }

    pub fn looks(&self) -> Vec<Look> {
        let one = |s: &str| {
            let (at, hash) = s.split_once(':')?;
            let hash = u128::from_str_radix(hash, 16).ok()?;
            let at = at.parse().ok()?;
            Some(Look { at, hash })
        };
        self.looks.split(' ').filter_map(one).collect()
    }
}

/// ที่อยู่ไฟล์ตัวเล็กทั้งหมด กับลาย
pub type Prints = BTreeMap<String, Print>;
/// เลขเรื่องสองเรื่อง ตัวน้อยมาก่อน
pub type Apart = BTreeSet<[String; 2]>;

#[derive(Serialize, Deserialize)]
struct Book<T> {
    version: u32,
    items: T,
}

pub struct Files(pub PathBuf);

impl Files {
    fn prints_at(&self) -> PathBuf {
        self.0.join("prints.json")
    }
    fn apart_at(&self) -> PathBuf {
        self.0.join("not-same.json")
    }

    pub fn prints(&self) -> Prints {
        let read = std::fs::read(self.prints_at()).ok();
        let book = read.and_then(|b| serde_json::from_slice::<Book<Prints>>(&b).ok());
        let book = book.filter(|b| b.version == VERSION);
        book.map(|b| b.items).unwrap_or_default()
    }

    pub fn save_prints(&self, items: &Prints) -> Result<(), String> {
        let version = VERSION;
        self.save(&self.prints_at(), &Book { version, items })
    }

    pub fn apart(&self) -> Result<Apart, String> {
        match std::fs::read(self.apart_at()) {
            Ok(bytes) => serde_json::from_slice::<Book<Apart>>(&bytes)
                .map(|b| b.items)
                .map_err(|e| format!("ไฟล์ที่จำคู่ที่ไม่ใช่เรื่องเดียวกันเสีย {e}")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Apart::new()),
            Err(e) => Err(format!("อ่านคู่ที่ไม่ใช่เรื่องเดียวกันไม่ได้ {e}")),
        }
    }

    pub fn save_apart(&self, items: &Apart) -> Result<(), String> {
        self.save(&self.apart_at(), &Book { version: 1, items })
    }

    fn save<T: Serialize>(&self, file: &Path, book: &Book<T>) -> Result<(), String> {
        std::fs::create_dir_all(&self.0).map_err(|e| format!("สร้างที่จำไม่ได้ {e}"))?;
        let bytes = serde_json::to_vec(book).map_err(|e| e.to_string())?;
        write_atomic(file, &bytes, false).map_err(|e| format!("บันทึกไม่ได้ {e}"))
    }
}

pub fn pair_key(a: &str, b: &str) -> [String; 2] {
    let (a, b) = if a <= b { (a, b) } else { (b, a) };
    [a.into(), b.into()]
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
