//! แผ่นภาพของเรื่องหนึ่งในโฟลเดอร์ของมัน กับสมุดจดเวลาของทุกช่อง (BUGS ข้อ 1229)
//! สมุดจดเขียนหลังแผ่นเสร็จเสมอ ไฟดับกลางทางแล้วแผ่นที่จดไว้ใช้ได้ทุกแผ่น
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};

use super::cuts::Cut;
use crate::app::store::write_atomic;

pub const COLS: usize = 10;
pub const ROWS: usize = 10;
pub const PER: usize = COLS * ROWS;
const NOTE: &str = "map.json";

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Sheets {
    /// เวลาของทุกช่อง เรียงตามแผ่น วินาทีในไฟล์
    pub times: Vec<f64>,
    /// กว้างกับสูงของช่องหนึ่งช่อง
    pub tile: [u32; 2],
    pub done: bool,
    /// เวลาของคีย์เฟรมที่เป็นจอดำ รวมภาพที่ไม่ได้ลงแผ่น · จอดำคั่นซีนสั้นกว่าระยะห่างของภาพบนแผ่น
    pub dark: Vec<f64>,
    /// เส้นแบ่งซีน คิดเมื่อมีแผ่นครบ
    #[serde(default)]
    pub cuts: Option<Vec<Cut>>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Sheet {
    pub path: String,
    pub times: Vec<f64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Shown {
    pub cols: usize,
    pub rows: usize,
    pub tile: [u32; 2],
    pub sheets: Vec<Sheet>,
    /// ยังไม่ครบเป็นค่าว่าง
    pub cuts: Vec<Cut>,
    pub done: bool,
}

pub fn file_of(home: &Path, n: usize) -> PathBuf {
    home.join(format!("s{n:03}.jpg"))
}

/// อ่านไม่ได้หรือแผ่นหาย ทำใหม่ทั้งเรื่อง
pub fn read(home: &Path) -> Sheets {
    let note = std::fs::read(home.join(NOTE)).ok();
    let have: Sheets = note
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    let whole = (0..have.times.len().div_ceil(PER)).all(|n| file_of(home, n).is_file());
    if whole { have } else { Sheets::default() }
}

pub fn write(home: &Path, have: &Sheets) -> Result<(), String> {
    let bytes = serde_json::to_vec(have).map_err(|e| e.to_string())?;
    write_atomic(&home.join(NOTE), &bytes, false).map_err(|e| format!("เขียนแผนที่ภาพไม่ได้ {e}"))
}

/// เปิดดูล่าสุดเมื่อไหร่ ดูจากเวลาของสมุดจด
pub fn touch(home: &Path) {
    let note = std::fs::File::options().write(true).open(home.join(NOTE));
    if let Ok(note) = note {
        let _ = note.set_modified(SystemTime::now());
    }
}

impl Sheets {
    /// แผ่นครบและแบ่งซีนแล้ว
    pub fn whole(&self) -> bool {
        self.done && self.cuts.is_some()
    }

    pub fn shown(&self, home: &Path) -> Shown {
        let sheet = |(n, times): (usize, &[f64])| Sheet {
            path: file_of(home, n).to_string_lossy().to_string(),
            times: times.to_vec(),
        };
        Shown {
            cols: COLS,
            rows: ROWS,
            tile: self.tile,
            sheets: self.times.chunks(PER).enumerate().map(sheet).collect(),
            cuts: self.cuts.clone().unwrap_or_default(),
            done: self.whole(),
        }
    }
}

/// เหลือไว้ไม่เกิน most เรื่อง ที่เปิดล่าสุดอยู่ต่อ · ของเรื่องที่กำลังทำไม่แตะ
pub fn tidy(dir: &Path, keep: &Path, most: usize) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let homes = entries.flatten().map(|e| e.path());
    let mut homes: Vec<(SystemTime, PathBuf)> = homes
        .filter(|home| home != keep && home.is_dir())
        .map(|home| {
            let note = std::fs::metadata(home.join(NOTE)).and_then(|m| m.modified());
            (note.unwrap_or(SystemTime::UNIX_EPOCH), home)
        })
        .collect();
    homes.sort();
    let over = (homes.len() + 1).saturating_sub(most);
    for (_, home) in homes.into_iter().take(over) {
        let _ = std::fs::remove_dir_all(home);
    }
}
