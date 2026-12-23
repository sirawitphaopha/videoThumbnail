//! ของใช้ในเทสของปกขนาดเต็ม หนังสั้นที่ฝังปกจริงกับของนอกปลอม (BUGS ข้อ 1105)
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use sha2::{Digest, Sha256};

use super::keep::Round;
use super::*;
use crate::app::testkit::{TempDir, attach, tools};
use crate::media::probe::hex;
use crate::vencode::testkit::ffmpeg;

/// ของนอกปลอม หนังที่อยากได้ปกตั้งเอง งานอื่นมาเมื่อไหร่ก็ได้
#[derive(Default)]
pub struct Fake {
    pub wanted: Mutex<Vec<Wanted>>,
    pub busy: AtomicBool,
    /// ได้รูปในโฟลเดอร์นี้ครบเท่านี้แล้วงานอื่นมา
    pub enough: Mutex<Option<(PathBuf, usize)>>,
    /// งานอื่นมาตั้งแต่ถามครั้งที่เท่านี้ 0 คือไม่มา
    pub busy_from: AtomicUsize,
    asked: AtomicUsize,
    pub full: AtomicBool,
    pub covered: AtomicUsize,
}

impl World for Fake {
    fn wanted(&self) -> Result<Vec<Wanted>, String> {
        Ok(self.wanted.lock().unwrap().clone())
    }
    fn busy(&self) -> bool {
        let enough = self.enough.lock().unwrap();
        let reached = enough
            .as_ref()
            .is_some_and(|(dir, most)| pictures_in(dir) >= *most);
        let asked = self.asked.fetch_add(1, Ordering::SeqCst) + 1;
        let from = self.busy_from.load(Ordering::SeqCst);
        reached || self.busy.load(Ordering::SeqCst) || (from > 0 && asked >= from)
    }
    fn closing(&self) -> bool {
        false
    }
    fn tools(&self) -> Result<PathBuf, String> {
        Ok(tools())
    }
    fn free(&self, _: &Path) -> u64 {
        if self.full.load(Ordering::SeqCst) {
            2_000_000_000
        } else {
            u64::MAX
        }
    }
    fn covered(&self) {
        self.covered.fetch_add(1, Ordering::SeqCst);
    }
}

pub fn pictures_in(dir: &Path) -> usize {
    let entries = std::fs::read_dir(dir).into_iter().flatten().flatten();
    entries
        .filter(|e| is_picture(&e.file_name().to_string_lossy()))
        .count()
}

pub struct Bench {
    pub dir: TempDir,
    pub covers: Covers,
    pub world: Fake,
}

pub fn bench(tag: &str) -> Bench {
    let dir = TempDir::new(tag);
    // ชื่อโฟลเดอร์มี % ตัวเขียนรูปของ ffmpeg อ่านเป็นเลขลำดับภาพได้
    let covers = Covers::new(dir.path().join("ปก %03d เต็ม"));
    Bench {
        dir,
        covers,
        world: Fake::default(),
    }
}

pub fn name_of(bytes: &[u8]) -> String {
    format!("{}.jpg", hex(&Sha256::digest(bytes)))
}

pub fn stamp(path: &Path) -> (u64, std::time::SystemTime, String) {
    let meta = std::fs::metadata(path).unwrap();
    let sum = hex(&Sha256::digest(std::fs::read(path).unwrap()));
    (meta.len(), meta.modified().unwrap(), sum)
}

impl Bench {
    /// หนัง MKV ที่ฝังรูปพวกนี้
    pub fn mkv(&self, name: &str, covers: &[(&str, &[u8])]) -> PathBuf {
        // หนังเปล่าทำครั้งเดียวใช้ทุกเทส เครื่องที่กำลังคอมไพล์ทำคลิปหนึ่งคลิปนานเป็นนาทีได้
        static BLANK: OnceLock<Vec<u8>> = OnceLock::new();
        let blank = BLANK.get_or_init(|| {
            let dir = TempDir::new("covers-blank");
            let out = dir.path().join("เปล่า.mkv");
            ffmpeg("-f lavfi -i color=s=64x48:r=25:d=1 -f lavfi -i sine=d=1 -c:v libx264 -preset ultrafast -c:a aac", &[], &out);
            std::fs::read(&out).unwrap()
        });
        let path = self.dir.path().join(name);
        std::fs::write(&path, blank).unwrap();
        for (cover, bytes) in covers {
            attach(&path, cover, "image/jpeg", bytes);
        }
        path
    }
    pub fn want(&self, id: &str, path: &Path) {
        let size = std::fs::metadata(path).map_or(0, |m| m.len());
        self.world.wanted.lock().unwrap().push(Wanted {
            id: id.into(),
            path: path.into(),
            size,
            mtime: 1,
        });
    }
    pub fn round(&self) -> Round {
        self.covers.round(&self.world).unwrap()
    }
    pub fn stock(&self) -> Stock {
        self.covers.stock(self.world.wanted().unwrap()).unwrap()
    }
    pub fn files(&self) -> Vec<String> {
        let entries = std::fs::read_dir(self.covers.dir()).into_iter().flatten();
        let mut names: Vec<String> = entries
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .filter(|n| !n.starts_with("index."))
            .collect();
        names.sort();
        names
    }
    pub fn kept(&self, id: &str) -> KeptFilm {
        let kept = self.covers.kept().unwrap();
        kept.films.into_iter().find(|f| f.id == id).unwrap()
    }
}
