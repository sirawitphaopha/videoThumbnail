//! compares.json ชุดที่บันทึก กับระยะที่รู้แล้วของแต่ละคู่ไฟล์ (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.4)
//! 🔴 อ่านไม่ได้ทั้งไฟล์หลักและไฟล์สำรองไม่ถือว่าว่าง ไม่เขียนทับ (javmeta/jsonfile.rs)
//! คู่ไฟล์จำด้วยขนาดกับเวลาแก้ไข ย้ายหรือเปลี่ยนชื่อแล้วยังจำได้ แปลงใหม่ทับชื่อเดิมแล้วไม่ใช้ของเก่า
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use super::{CompareSet, Sure, key};
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;

/// จำไว้กี่คู่ เก่าสุดออกก่อน · ไม่ไล่ดูว่าไฟล์ยังอยู่ไหม ไดรฟ์ที่ถอดออกไม่ใช่ไฟล์ที่หาย
const PAIRS: usize = 1000;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Book {
    sets: Vec<CompareSet>,
    pairs: Vec<Pair>,
    /// ช่องชั้นนอกสุดของรุ่นที่ใหม่กว่า เปิดด้วยรุ่นเก่าแล้วเขียนกลับไม่หาย · ช่องใหม่ในชุดกับในคู่ยังหาย
    #[serde(flatten)]
    rest: Map<String, Value>,
}

/// เวลาใน file + offset = เวลาใน base
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Pair {
    base: String,
    file: String,
    offset: f64,
    sure: Sure,
    /// ที่อยู่ของสองไฟล์ตอนจำ ไว้ตามเมื่อโปรแกรมแก้ไฟล์เอง · ของที่จำก่อนรุ่นนี้ไม่มี
    #[serde(default)]
    at: [String; 2],
}

impl Pair {
    /// ไฟล์ที่ from ไปอยู่ที่ to แล้ว ลายนิ้วมือตอนนี้คือ print · คืนว่าแก้อะไรไหม
    fn follow(&mut self, from: &str, to: &str, print: &str) -> bool {
        let sides = [&mut self.base, &mut self.file]
            .into_iter()
            .zip(&mut self.at);
        let mut any = false;
        for (own, at) in sides.filter(|(_, at)| key(at) == key(from)) {
            any |= own != print || at != to;
            (*own, *at) = (print.into(), to.into());
        }
        any
    }
}

pub struct Store {
    file: PathBuf,
    /// อ่าน แก้ แล้วเขียนทั้งไฟล์ ทำพร้อมกันสองคำสั่งแล้วคำสั่งหนึ่งหาย
    turn: Mutex<()>,
}

/// ลายนิ้วมือของไฟล์ · None คืออ่านไม่ได้
pub fn print_of(path: &Path) -> Option<String> {
    let facts = std::fs::metadata(path).ok()?;
    let changed = facts.modified().ok()?;
    let changed = changed.duration_since(std::time::UNIX_EPOCH).ok()?;
    Some(format!("{}-{}", facts.len(), changed.as_millis()))
}

impl Store {
    pub fn new(file: PathBuf) -> Self {
        Self {
            file,
            turn: Mutex::default(),
        }
    }

    /// ชุดที่บันทึกล่าสุดมาก่อน
    pub fn sets(&self) -> Result<Vec<CompareSet>, String> {
        Ok(jsonfile::load::<Book>(&self.file)?.data.sets)
    }

    fn change<T>(&self, edit: impl FnOnce(&mut Book) -> T) -> Result<T, String> {
        let _turn = self.turn.lock_strict()?;
        let mut made = None;
        jsonfile::update::<Book>(&self.file, |book| made = Some(edit(book)))?;
        made.ok_or_else(|| "แก้รายการที่บันทึกไว้ไม่ได้".into())
    }

    /// ชุดที่ยังไม่มีเลขคือชุดใหม่ · คืนชุดที่มีเลขแล้ว
    pub fn save(&self, mut set: CompareSet, now: i64) -> Result<CompareSet, String> {
        if set.files.is_empty() {
            return Err("ชุดนี้ไม่มีไฟล์ จึงไม่มีอะไรให้บันทึก".into());
        }
        if set.made == 0 {
            set.made = now;
        }
        self.change(|book| {
            if set.id.is_empty() {
                let mut ids = (0..).map(|n| format!("c{}", now + n));
                let taken = |id: &String| book.sets.iter().any(|s| s.id == *id);
                set.id = ids.find(|id| !taken(id)).unwrap_or_default();
            }
            match book.sets.iter_mut().find(|s| s.id == set.id) {
                Some(old) => old.clone_from(&set),
                None => book.sets.insert(0, set.clone()),
            }
            set
        })
    }

    /// คืนชุดที่เอาออก ไว้ให้เลิกทำ
    pub fn remove(&self, id: &str) -> Result<Option<CompareSet>, String> {
        if !self.sets()?.iter().any(|s| s.id == id) {
            return Ok(None);
        }
        self.change(|book| {
            let at = book.sets.iter().position(|s| s.id == id)?;
            Some(book.sets.remove(at))
        })
    }

    /// ไฟล์เปลี่ยนชื่อ ย้าย ห่อใหม่ หรือถูกแก้จากในโปรแกรม ชุดที่บันทึกกับระยะที่จำตามไป (BUGS ข้อ 1526)
    /// pairs ที่เดิมกับที่ใหม่ เหมือนกันคือแก้โดยอยู่ที่เดิม
    pub fn followed(&self, pairs: &[(String, String)]) -> Result<(), String> {
        if !self.file.exists() {
            return Ok(());
        }
        let prints: Vec<Option<String>> = pairs
            .iter()
            .map(|(_, to)| print_of(Path::new(to)))
            .collect();
        let edit = |book: &mut Book| {
            let mut any = false;
            for ((from, to), print) in pairs.iter().zip(&prints) {
                for path in book.sets.iter_mut().flat_map(CompareSet::places) {
                    if key(path) == key(from) && path != to {
                        path.clone_from(to);
                        any = true;
                    }
                }
                let Some(print) = print else { continue };
                for pair in &mut book.pairs {
                    any |= pair.follow(from, to, print);
                }
            }
            any
        };
        // ไล่ดูก่อน ไม่เกี่ยวกับหน้าเทียบเลยไม่ต้องเขียนไฟล์
        let mut seen = jsonfile::load::<Book>(&self.file)?.data;
        if edit(&mut seen) {
            self.change(edit)?;
        }
        Ok(())
    }

    /// at ที่อยู่ของสองไฟล์
    pub fn link(
        &self,
        [base, file]: [&str; 2],
        at: [&str; 2],
        offset: f64,
        sure: Sure,
    ) -> Result<(), String> {
        self.change(|book| {
            let of = |p: &Pair| [p.base.clone(), p.file.clone()];
            book.pairs.retain(|p| {
                let pair = of(p);
                pair != [base, file] && pair != [file, base]
            });
            book.pairs.push(Pair {
                base: base.into(),
                file: file.into(),
                offset,
                sure,
                at: at.map(String::from),
            });
            let extra = book.pairs.len().saturating_sub(PAIRS);
            book.pairs.drain(..extra);
        })
    }

    /// ระยะที่จำไว้ของคู่นี้ จำจากฝั่งไหนก็ใช้ได้ · อ่านไฟล์ไม่ได้ถือว่ายังไม่เคยจำ หาใหม่ได้
    pub fn linked(&self, base: &str, file: &str) -> Option<(f64, Sure)> {
        let book = jsonfile::read_or_default::<Book>(&self.file);
        book.pairs.iter().rev().find_map(|p| {
            if p.base == base && p.file == file {
                Some((p.offset, p.sure))
            } else if p.base == file && p.file == base {
                Some((-p.offset, p.sure))
            } else {
                None
            }
        })
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
