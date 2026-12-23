//! ของใช้ในเทสของชั้นไฟล์ที่แปลง (BUGS ข้อ 1105)
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use super::presence::Away;
use crate::app::library::Movie;
use crate::vencode::history::{self, Encoded};
use crate::vencode::spec::EncodeResult;

pub fn text(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

pub fn encoded(id: &str, src: &str, path: &str) -> Encoded {
    Encoded {
        id: id.into(),
        title: format!("เรื่อง {id}"),
        src: src.into(),
        path: path.into(),
        times: 1,
        result: EncodeResult {
            path: path.into(),
            ..EncodeResult::default()
        },
        ..Encoded::default()
    }
}

pub fn movie(id: &str, path: &str) -> Movie {
    Movie {
        id: id.into(),
        path: path.into(),
        ..Movie::default()
    }
}

pub fn write(file: &Path, all: Vec<Encoded>) {
    history::change(file, |old| *old = all).unwrap();
}

pub fn ids(file: &Path) -> Vec<String> {
    let all = history::all(file).unwrap();
    all.into_iter().map(|e| e.id).collect()
}

/// ทุกไฟล์ได้คำตอบเดียวกัน
pub fn all_are(away: Away) -> impl Fn(HashSet<PathBuf>) -> HashMap<PathBuf, Away> {
    move |paths| paths.into_iter().map(|p| (p, away)).collect()
}

/// เวลาที่เร็วสุดจากไม่เกินสิบรอบ เร็วพอแล้วเลิก · เครื่องที่กำลังคอมไพล์ รอบเดียวบอกไม่ได้ว่าโค้ดช้าหรือเครื่องยุ่ง
pub fn quickest(enough: Duration, mut work: impl FnMut()) -> Duration {
    let mut best = Duration::MAX;
    for _ in 0..10 {
        let started = Instant::now();
        work();
        best = best.min(started.elapsed());
        if best < enough {
            break;
        }
    }
    best
}
