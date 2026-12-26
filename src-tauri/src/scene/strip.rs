//! แถบภาพเล็กของเส้นซูมในหน้าฉาก ขอเวลาไหนก็ได้ภาพของเฟรมนั้นจริง (BUGS ข้อ 1112 · แผนชั้น 2.2)
//! grab/thumbs.rs ถอดได้เฉพาะเฟรมที่ติดกัน กับคีย์เฟรมทีละภาพ จึงใช้ shots.rs ตัวเดียวกับหน้าปก
//! เลื่อนเส้นเร็ว ๆ ขอใหม่ทุกจังหวะ คำขอใหม่ของแถวเดิมทำให้คำขอเก่าเลิกก่อนเริ่มภาพถัดไป ffmpeg ทำพร้อมกันไม่เกิน LANES ตัว
//! ภาพอยู่ในโฟลเดอร์ previews ซึ่งโปรแกรมล้างเองทุกครั้งที่เปิด (app/boot.rs) เรื่องที่ดูอยู่ขอซ้ำไม่ถอดซ้ำ
use std::collections::{HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use sha2::{Digest, Sha256};

use super::head::print_of;
use super::shots::{Camera, Fit, Miss, Roll, batches};
use crate::app::lock::LockExt;
use crate::media::probe::hex;

const LANES: usize = 3;
/// หน้าจอไม่ขอภาพที่พลาดซ้ำ เครื่องที่ encode เต็มทุกคอร์ต้องรอได้นานพอ
const PATIENCE: Duration = Duration::from_secs(60);
/// เก็บภาพของหนังกี่เรื่อง · หน้าฉาก คลังภาพ หน้าต่างตัด รายการเล่นต่อกัน หน้าเทียบ และห้องลองค่าใช้ที่เก็บนี้ร่วมกัน เปิดพร้อมกันได้คนละเรื่อง
/// เดิมเก็บเรื่องเดียว ดูฉากของอีกเรื่องแล้วภาพของเรื่องที่เปิดอยู่หายจากดิสก์ (AUDIT encode ข้อ 53)
const FILMS: usize = 8;
/// คำขอหนึ่งครั้งมากสุดกี่ภาพ จอกว้างสุดยังไม่ถึง
const MOST: usize = 400;

pub struct Want<'a> {
    pub tools: &'a Path,
    pub film: &'a Path,
    /// วินาทีของเฟรม นับแบบเดียวกับหน้าจอ
    pub times: &'a [f64],
    pub height: u32,
    /// แถวที่ขอ
    pub row: &'a str,
}

pub struct Strip {
    dir: PathBuf,
    /// โฟลเดอร์ของเรื่องที่ขอล่าสุด ใช้ล่าสุดอยู่ท้าย เกิน FILMS เรื่องแล้วลบเรื่องที่ไม่ได้ขอนานสุด
    homes: Mutex<VecDeque<PathBuf>>,
    /// คำขอล่าสุดของแต่ละแถว
    latest: Mutex<HashMap<String, u64>>,
    busy: Mutex<usize>,
    freed: Condvar,
}

/// ถือไว้ระหว่างเรียก ffmpeg หนึ่งตัว
struct Lane<'a>(&'a Strip);

impl Drop for Lane<'_> {
    fn drop(&mut self) {
        *self.0.busy.lock_or_recover() -= 1;
        self.0.freed.notify_one();
    }
}

impl Strip {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            homes: Mutex::default(),
            latest: Mutex::default(),
            busy: Mutex::default(),
            freed: Condvar::new(),
        }
    }

    /// ที่อยู่ภาพตามลำดับ times · None คือยังไม่ได้ เพราะมีคำขอใหม่แทน เลยท้ายเรื่อง หรือช่วงนั้นถอดไม่ได้
    pub fn ask(&self, want: &Want, closing: &(dyn Fn() -> bool + Sync)) -> Vec<Option<String>> {
        let turn = self.take_turn(want.row);
        let over = || closing() || self.latest.lock_or_recover().get(want.row) != Some(&turn);
        let height = want.height.clamp(32, 720) / 2 * 2;
        let film = &hex(&Sha256::digest(print_of(want.film)))[..16];
        let home = self.dir.join(film);
        self.settle_in(&home);
        let place = |at: f64| home.join(format!("{height}-{}.jpg", (at * 10_000.0).round()));
        let times = &want.times[..want.times.len().min(MOST)];
        let missing: Vec<f64> = times
            .iter()
            .copied()
            .filter(|at| !place(*at).is_file())
            .collect();
        let waiting = Mutex::new(batches(&missing).into_iter());
        let work = || {
            while let Some(_lane) = self.lane(&over) {
                let Some(batch) = waiting.lock_or_recover().next() else {
                    return;
                };
                let camera = Camera {
                    tools: want.tools,
                    film: want.film,
                    fit: Fit::High(height),
                    quality: 5,
                    hurry: true,
                    stop: closing,
                    patience: PATIENCE,
                };
                match camera.take(&batch) {
                    Ok(roll) => keep(&roll, &batch, &place),
                    Err(Miss::Stopped) => return,
                    // ช่วงนี้ถอดไม่ได้หรือเครื่องแน่น ภาพอื่นยังได้ ขอใหม่ครั้งหน้าลองอีก
                    Err(Miss::Slow | Miss::Broken(_)) => {}
                }
            }
        };
        std::thread::scope(|s| {
            for _ in 0..LANES.min(missing.len()) {
                s.spawn(work);
            }
        });
        let path = |at: &f64| Some(place(*at)).filter(|path| path.is_file());
        let paths = want.times.iter().map(path);
        paths
            .map(|path| path.map(|path| path.to_string_lossy().to_string()))
            .collect()
    }

    fn settle_in(&self, home: &Path) {
        let mut homes = self.homes.lock_or_recover();
        homes.retain(|known| known != home);
        homes.push_back(home.into());
        let old = homes.len().saturating_sub(FILMS);
        for left in homes.drain(..old) {
            let _ = std::fs::remove_dir_all(left);
        }
    }

    fn take_turn(&self, row: &str) -> u64 {
        let mut latest = self.latest.lock_or_recover();
        let turn = latest.entry(row.to_string()).or_default();
        *turn += 1;
        // คำขอเก่าที่รอช่องว่างอยู่ ตื่นมาดูว่าถูกแทนแล้ว
        self.freed.notify_all();
        *turn
    }

    /// รอช่องว่าง · None คือคำขอนี้ไม่ต้องทำต่อแล้ว
    fn lane(&self, over: &dyn Fn() -> bool) -> Option<Lane<'_>> {
        let mut busy = self.busy.lock_or_recover();
        while !over() {
            if *busy < LANES {
                *busy += 1;
                return Some(Lane(self));
            }
            // ปิดโปรแกรมไม่มีใครปลุก จึงตื่นเองเป็นระยะ
            let woken = self.freed.wait_timeout(busy, Duration::from_millis(200));
            busy = woken.unwrap_or_else(std::sync::PoisonError::into_inner).0;
        }
        None
    }
}

/// เขียนไม่ได้ก็แค่ไม่มีภาพนั้น ไม่ใช่ข้อมูลของผู้ใช้
fn keep(roll: &Roll, batch: &[f64], place: &dyn Fn(f64) -> PathBuf) {
    for at in batch {
        let (Some(shot), path) = (roll.at(*at), place(*at)) else {
            continue;
        };
        let made = path.parent().map(std::fs::create_dir_all);
        if made.is_some_and(|made| made.is_ok()) {
            // เขียนชื่ออื่นก่อน หน้าจอไม่เห็นไฟล์ครึ่งรูป
            let part = path.with_extension(format!("{:?}", std::thread::current().id()));
            if std::fs::write(&part, &shot.jpg).is_ok() {
                let _ = std::fs::rename(&part, &path);
            }
        }
    }
}

#[cfg(test)]
#[path = "strip_tests.rs"]
mod tests;
