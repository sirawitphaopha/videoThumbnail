//! หนังของคลังหนึ่งกับดัชนีบทพูดของแต่ละเรื่อง (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! 🔴 คลังทั่วไป คลังผู้ใหญ่ และไฟล์ที่เปิดดูโดยไม่อยู่บนชั้น แยกโฟลเดอร์กันบนดิสก์และแยกรายการกันในแรม เรื่องย้ายคลังแล้วดัชนีเดิมถูกลบ
//! ดัชนีจำตามเลขประจำไฟล์ เปลี่ยนชื่อหรือย้ายโฟลเดอร์แล้วไม่ต้องอ่านใหม่
use std::collections::{BTreeMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;

use super::page::{self, Head};
use super::read::Kind;
use crate::scene::films::Film;
use crate::scene::key;

/// ดัชนีเป็นของใคร
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Regular,
    Adult,
    /// เปิดดูอยู่แต่ไม่ได้อยู่บนชั้น ไม่ขึ้นตอนค้นทุกเรื่อง
    Guest,
}

impl Side {
    pub const ALL: [Self; 3] = [Self::Regular, Self::Adult, Self::Guest];

    pub fn of(adult: bool) -> Self {
        if adult { Self::Adult } else { Self::Regular }
    }

    pub fn folder(self) -> &'static str {
        match self {
            Self::Regular => "regular",
            Self::Adult => "adult",
            Self::Guest => "guest",
        }
    }
}

pub struct Entry {
    pub film: Film,
    /// ไม่มีคือยังไม่ได้อ่าน หรือไฟล์เปลี่ยนไปแล้ว
    pub head: Option<Arc<Head>>,
    /// ทั้งเรื่องแบบที่ใช้เทียบ ไม่ได้ค้นนานคืนแรม
    pub folded: Option<Arc<str>>,
    /// กำลังอ่านอยู่
    pub busy: bool,
    /// มีคนรอคำตอบของเรื่องนี้
    pub asked: bool,
    /// อ่านไม่ได้ชั่วคราว ลองใหม่ได้ตั้งแต่เมื่อไหร่
    pub again: Option<Instant>,
}

impl Entry {
    fn new(film: Film, head: Option<Head>) -> Self {
        Self {
            film,
            head: head.map(Arc::new),
            folded: None,
            busy: false,
            asked: false,
            again: None,
        }
    }

    /// ไฟล์เปลี่ยนหรือดัชนีเสีย ประโยคเดิมเลิกใช้ทันที
    pub fn forget(&mut self) {
        self.head = None;
        self.folded = None;
        self.again = None;
    }

    /// อ่านไม่ได้เพราะอะไร
    pub fn why(&self) -> String {
        let failed = self.head.as_ref().filter(|head| head.kind == Kind::Failed);
        failed.map_or_else(String::new, |head| head.why.clone())
    }

    pub fn kind(&self) -> Option<Kind> {
        self.head.as_ref().map(|head| head.kind)
    }
}

pub struct Shelf {
    dir: PathBuf,
    films: BTreeMap<String, Entry>,
}

/// ชื่อไฟล์ดัชนี · เรื่องที่ไม่มีเลขประจำไฟล์ใช้ที่อยู่แทน
fn name_of(film: &Film) -> String {
    let plain = |id: &&String| id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    if let Some(id) = film.id.as_ref().filter(plain) {
        return id.clone();
    }
    let mut hash = DefaultHasher::new();
    key(&film.path).hash(&mut hash);
    format!("path-{:016x}", hash.finish())
}

impl Shelf {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            films: BTreeMap::new(),
        }
    }

    pub fn file(&self, name: &str) -> PathBuf {
        self.dir.join(format!("{name}.jsonl"))
    }

    pub fn get(&mut self, name: &str) -> Option<&mut Entry> {
        self.films.get_mut(name)
    }

    pub fn all(&self) -> impl Iterator<Item = (&String, &Entry)> {
        self.films.iter()
    }

    pub fn all_mut(&mut self) -> impl Iterator<Item = (&String, &mut Entry)> {
        self.films.iter_mut()
    }

    pub fn at(&self, path: &str) -> Option<(&String, &Entry)> {
        let path = key(path);
        self.films.iter().find(|(_, e)| key(&e.film.path) == path)
    }

    /// อ่านแล้วกี่เรื่อง จากกี่เรื่อง · เรื่องที่ไดรฟ์ถอดอยู่ไม่นับ อ่านไม่ได้จนกว่าจะเสียบกลับ
    pub fn count(&self) -> (usize, usize) {
        let here = || self.films.values().filter(|e| !e.film.missing);
        (here().filter(|e| e.head.is_some()).count(), here().count())
    }

    /// ให้ตรงกับรายชื่อบนชั้นตอนนี้ คืนว่าเปลี่ยนไหม · เรื่องที่ออกไปแล้วดัชนีถูกลบด้วย
    pub fn sync<'a>(&mut self, films: impl Iterator<Item = &'a Film>) -> bool {
        let mut old = std::mem::take(&mut self.films);
        let mut changed = false;
        for film in films {
            let name = name_of(film);
            let entry = if let Some(mut entry) = old.remove(&name) {
                changed |= entry.film.missing != film.missing;
                entry.film = film.clone();
                entry
            } else {
                changed = true;
                Entry::new(film.clone(), page::head(&self.file(&name)))
            };
            self.films.insert(name, entry);
        }
        for name in old.keys() {
            self.toss(&self.file(name));
        }
        changed || !old.is_empty()
    }

    /// ไฟล์ที่เปิดดูโดยไม่อยู่บนชั้น เก็บไว้ไม่เกินเท่านี้เรื่อง
    pub fn host(&mut self, film: Film, most: usize) {
        if self.films.len() >= most {
            let idle = self.films.iter().filter(|(_, e)| !e.busy);
            let idle: Vec<String> = idle.map(|(name, _)| name.clone()).collect();
            for name in idle {
                self.films.remove(&name);
                self.toss(&self.file(&name));
            }
        }
        self.films.insert(name_of(&film), Entry::new(film, None));
    }

    /// ไฟล์ในโฟลเดอร์ดัชนีที่ไม่ใช่ของเรื่องไหน มาจากครั้งก่อนที่ปิดกลางทางหรือเอาหนังออกตอนโปรแกรมปิดอยู่
    pub fn tidy(&self) {
        let known: HashSet<PathBuf> = self.films.keys().map(|name| self.file(name)).collect();
        for file in std::fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            if !known.contains(&file.path()) {
                self.toss(&file.path());
            }
        }
    }

    /// ลบได้เฉพาะไฟล์ในโฟลเดอร์ดัชนีของคลังนี้ ลบไม่ได้รอบหน้าลองใหม่เอง
    pub fn toss(&self, file: &Path) {
        if file.parent() == Some(&self.dir) {
            let _ = std::fs::remove_file(file);
        }
    }
}
