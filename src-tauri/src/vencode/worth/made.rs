//! เรื่องไหนแปลงไปแล้ว (BUGS ข้อ 1160 · แผน encode ชั้น 4.3) · ชวนแปลงซ้ำเรื่องที่ทำไปแล้วคือเสียเวลาหลายชั่วโมงเปล่า
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use super::super::history::Encoded;
use super::super::shelf::key;
use super::super::shelf::presence::Away;
use crate::app::library::Movie;

/// ไฟล์ใหม่ใช้แทนต้นฉบับได้ · ตัดมาช่วงเดียว รวมหลายฉาก หรือเปลี่ยนแค่กล่องโดยคัดลอกภาพ ไม่นับ
fn replaces(e: &Encoded) -> bool {
    e.cut.is_none() && !e.joined && e.spec.video.encoder != "copy"
}

#[derive(Default)]
pub struct Made {
    movies: HashSet<String>,
    /// ต้นฉบับที่แปลงแล้ว กับไฟล์ที่ได้
    paths: HashSet<String>,
}

impl Made {
    /// ไฟล์ที่ต้องถามว่ายังอยู่ไหม
    pub fn places(all: &[Encoded]) -> HashSet<PathBuf> {
        let kept = all.iter().filter(|e| replaces(e));
        kept.map(|e| PathBuf::from(&e.path)).collect()
    }

    /// ไดรฟ์ที่ถอดไว้หรือยังไม่ตอบ ถือว่าไฟล์ใหม่ยังอยู่ · ลบไปแล้วจริงถึงกลับมาชวนแปลงใหม่
    pub fn of(all: &[Encoded], seen: &HashMap<PathBuf, Away>) -> Self {
        let mut made = Self::default();
        for e in all {
            made.paths.insert(key(&e.path));
            let gone = seen.get(Path::new(&e.path)) == Some(&Away::Gone);
            if replaces(e) && !gone {
                made.paths.insert(key(&e.src));
                made.movies.extend(e.movie.clone());
            }
        }
        made
    }

    pub fn has(&self, movie: &Movie) -> bool {
        movie.encode.is_some()
            || self.movies.contains(&movie.id)
            || self.paths.contains(&key(&movie.path))
    }
}

#[cfg(test)]
#[path = "made_tests.rs"]
mod tests;
