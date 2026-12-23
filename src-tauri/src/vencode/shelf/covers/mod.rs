//! ปกขนาดเต็มที่เก็บไว้ โฟลเดอร์ covers-full (BUGS ข้อ 1105 · รายงานข้อ 14.9.8 14.10.8 14.11.5 14.13.8)
//! ปกที่ฝังในไฟล์หนังหายไปพร้อมไฟล์ จึงดึงภาพเต็มมาเก็บอีกชุด ลบหนังแล้วเรื่องที่แปลงจากหนังนั้นยังมีปก
//! ชื่อไฟล์มาจากลายนิ้วมือรูป รูปเดียวกันเก็บครั้งเดียว · index.json บอกว่ารูปไหนเป็นของเรื่องไหน
//! extract.rs ดึงจากไฟล์หนัง keep.rs เก็บทีละเรื่องเบื้องหลัง clear.rs ลบที่ไม่ใช้
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicUsize;
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use super::super::history::Encoded;
use super::key;
use crate::app::javmeta::jsonfile;
use crate::app::library::Movie;
use crate::app::lock::LockExt;

mod clear;
mod extract;
mod keep;

pub use clear::Alive;
pub use keep::{World, run};

/// ภาพปกหนึ่งใบบนดิสก์
#[derive(Clone, Debug, PartialEq)]
pub struct Picture {
    pub path: String,
    /// กว้างหารสูง
    pub aspect: Option<f32>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct KeptCover {
    /// ชื่อไฟล์ในโฟลเดอร์ covers-full
    pub file: String,
    pub aspect: f32,
}

/// ปกของหนังหนึ่งไฟล์ที่ดึงแล้ว
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct KeptFilm {
    /// เลขเรื่องในคลัง หรือเลขรายการของไฟล์ที่แปลง (encoded_id)
    pub id: String,
    pub path: String,
    /// ขนาดกับเวลาแก้ไขตอนดึง เปลี่ยนปกแล้วค่าพวกนี้เปลี่ยน จึงดึงใหม่
    pub size: u64,
    pub mtime: i64,
    pub covers: Vec<KeptCover>,
    /// ดึงไม่ได้เพราะอะไร ไม่ลองซ้ำจนกว่าไฟล์เปลี่ยนหรือผู้ใช้สั่งเก็บใหม่
    pub failed: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Kept {
    /// ผู้ใช้ปิดการเก็บไว้
    pub off: bool,
    pub films: Vec<KeptFilm>,
}

/// เลขในรายการปกของไฟล์ที่แปลง ไม่ชนกับเลขเรื่องในคลัง
pub fn encoded_id(id: &str) -> String {
    format!("encode:{id}")
}

impl KeptFilm {
    /// ปกตั้งก่อน แบบเดียวกับชั้นวาง
    fn best(&self) -> Option<&KeptCover> {
        let tall = self.covers.iter().find(|c| c.aspect < 1.0);
        tall.or(self.covers.first())
    }
}

/// ปกที่เก็บไว้ ค้นได้ทั้งจากเลขเรื่องและที่อยู่ไฟล์
pub struct Album<'a> {
    by_id: HashMap<&'a str, &'a KeptFilm>,
    by_path: HashMap<String, &'a KeptFilm>,
}

impl<'a> Album<'a> {
    pub fn of(kept: &'a Kept) -> Self {
        // เรื่องที่ไม่มีปกก็จดไว้ว่าดูแล้ว ข้ามไป ไม่งั้นบังเรื่องที่อยู่ที่เดียวกันซึ่งมีปก
        let films = || kept.films.iter().filter(|f| !f.covers.is_empty());
        Self {
            by_id: films().map(|f| (f.id.as_str(), f)).collect(),
            by_path: films().map(|f| (key(&f.path), f)).collect(),
        }
    }

    /// ปกของต้นฉบับ
    pub fn of_source(&self, e: &Encoded) -> Option<&'a KeptCover> {
        let by_id = e.movie.as_ref().and_then(|id| self.by_id.get(id.as_str()));
        by_id.or_else(|| self.by_path.get(&key(&e.src)))?.best()
    }

    /// ปกที่ฝังในไฟล์ที่แปลง
    pub fn of_encoded(&self, e: &Encoded) -> Option<&'a KeptCover> {
        self.by_id.get(encoded_id(&e.id).as_str())?.best()
    }
}

/// หนังหนึ่งไฟล์ที่ควรมีปกเต็มเก็บไว้
#[derive(Clone, Debug, PartialEq)]
pub struct Wanted {
    pub id: String,
    pub path: PathBuf,
    pub size: u64,
    pub mtime: i64,
}

/// ไฟล์ที่แปลงกับต้นฉบับที่ไม่ได้อยู่ในคลังมาก่อน มีไม่กี่เรื่องและเป็นของชั้นนี้ · หนังที่ไดรฟ์ถอดอยู่รอไว้รอบหน้า
pub fn wanted(movies: &[Movie], encoded: &[Encoded]) -> Vec<Wanted> {
    let made = encoded.iter().filter(|e| e.spec.cover).map(|e| Wanted {
        id: encoded_id(&e.id),
        path: PathBuf::from(&e.path),
        size: e.result.size,
        mtime: 0,
    });
    let mut known: HashSet<String> = movies.iter().map(|m| key(&m.path)).collect();
    let sources = encoded.iter().filter(|e| !e.trashed).filter_map(|e| {
        let place = key(&e.src);
        known.insert(place.clone()).then(|| Wanted {
            id: format!("source:{place}"),
            path: PathBuf::from(&e.src),
            size: e.src_size,
            mtime: 0,
        })
    });
    let films = movies.iter().filter(|m| m.has_cover && !m.missing);
    let films = films.map(|m| Wanted {
        id: m.id.clone(),
        path: PathBuf::from(&m.path),
        size: m.size,
        mtime: m.mtime,
    });
    made.chain(sources).chain(films).collect()
}

/// ที่เก็บปกเต็มหนึ่งโฟลเดอร์ ตัวเก็บเบื้องหลังกับคำสั่งของหน้าจอใช้ร่วมกัน
pub struct Covers {
    dir: PathBuf,
    /// ถือระหว่างดึงหนึ่งชุดหรือลบ รูปที่เพิ่งดึงยังไม่มีชื่อในรายการ ลบพร้อมกันแล้วโดนลบไปด้วย
    turn: Mutex<()>,
    /// มีคำสั่งของหน้าจอรอ turn อยู่ ตัวเก็บหยุดให้ก่อน
    waiting: AtomicUsize,
    /// ไฟล์ที่หาไม่เจอรอบนี้
    absent: Mutex<HashSet<String>>,
    /// ไฟล์ที่อ่านไม่ทันเวลาตั้งแต่เปิดโปรแกรม
    slow: Mutex<HashSet<String>>,
    /// เรื่องหนึ่งรอได้นานเท่านี้
    patience: Duration,
    /// เก็บต่อไม่ได้เพราะอะไร
    trouble: Mutex<Option<String>>,
    /// ปลุกตัวเก็บที่พักอยู่
    rung: Mutex<bool>,
    bell: Condvar,
}

/// สภาพของที่เก็บ ให้การ์ดในหน้าตั้งค่า
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Stock {
    pub dir: String,
    pub count: usize,
    pub bytes: u64,
    /// เหลืออีกกี่เรื่องที่ยังไม่ได้เก็บ
    pub left: usize,
    pub on: bool,
    /// เก็บต่อไม่ได้เพราะอะไร เช่น ไดรฟ์ใกล้เต็ม
    pub trouble: Option<String>,
}

/// ไฟล์รูปที่ตัวเก็บวางไว้ ชื่อเป็นลายนิ้วมือ 64 ตัว · ไฟล์อื่นในโฟลเดอร์ไม่นับและไม่ลบ
fn is_picture(name: &str) -> bool {
    name.split_once('.')
        .is_some_and(|(stem, _)| stem.len() == 64 && stem.bytes().all(|b| b.is_ascii_hexdigit()))
}

impl Covers {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            turn: Mutex::default(),
            waiting: AtomicUsize::default(),
            absent: Mutex::default(),
            slow: Mutex::default(),
            patience: keep::MOST,
            trouble: Mutex::default(),
            rung: Mutex::default(),
            bell: Condvar::new(),
        }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn index(&self) -> PathBuf {
        self.dir.join("index.json")
    }

    /// รายการว่ารูปไหนเป็นของเรื่องไหน · อ่านไม่ได้ไม่ถือว่าว่าง
    pub fn kept(&self) -> Result<Kept, String> {
        // ย้ายที่เก็บไปไดรฟ์อื่นไว้ เหลือแต่ทางเชื่อม
        if std::fs::symlink_metadata(&self.dir).is_ok() && !self.dir.is_dir() {
            return Err("ไดรฟ์ที่เก็บปกขนาดเต็มไม่ได้ต่ออยู่".into());
        }
        Ok(jsonfile::load(&self.index())?.data)
    }

    /// รูปในโฟลเดอร์ ชื่อกับขนาด
    fn pictures(&self) -> HashMap<String, u64> {
        let Ok(entries) = std::fs::read_dir(&self.dir) else {
            return HashMap::new();
        };
        let picture = |e: std::fs::DirEntry| {
            let name = e.file_name().to_string_lossy().to_string();
            Some((name, e.metadata().ok()?.len())).filter(|(name, _)| is_picture(name))
        };
        entries.flatten().filter_map(picture).collect()
    }

    pub fn stock(&self, wanted: Vec<Wanted>) -> Result<Stock, String> {
        let kept = self.kept()?;
        let pictures = self.pictures();
        Ok(Stock {
            dir: self.dir.to_string_lossy().to_string(),
            count: pictures.len(),
            bytes: pictures.values().sum(),
            left: self.to_do(wanted, &kept, &pictures).len(),
            on: !kept.off,
            trouble: self.trouble.lock_or_recover().clone(),
        })
    }
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
#[cfg(test)]
mod tests;
