//! ใช้เวลาเท่าไหร่ คิดจากที่เครื่องนี้ทำได้จริงครั้งล่าสุด (BUGS ข้อ 1231) · ครั้งแรกใช้ตัวเลขที่วัดบนคอมบ้านในรายงานลองโมเดลหาฉาก ข้อ 0.6
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use super::hear::Ears;
use super::kinds::{Hear, HintSet};
use super::look::Watch;
use super::sounds::Listener;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;

/// งานแต่ละชนิดที่จับเวลาแยกกัน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Task {
    Look,
    Anime,
    Kotoba,
    Sounds,
}

/// วินาทีต่อหนึ่งภาพ หรือต่อเสียงหนึ่งท่อน
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Rates {
    look: f64,
    anime: f64,
    kotoba: f64,
    sounds: f64,
}

impl Default for Rates {
    fn default() -> Self {
        Self {
            look: 1.4,
            anime: 4.0,
            kotoba: 3.0,
            sounds: 2.0,
        }
    }
}

/// ไม่มีการ์ดจอ NVIDIA ฟังช้าลงราวเท่านี้ · ประมาณจากที่ลอง whisper ด้วยซีพียูบนคอมบ้าน
const NO_CARD: f64 = 15.0;
/// ทำต่อเนื่องไม่ถึงเท่านี้ยังไม่เชื่อ เวลาเปิดโมเดลปนอยู่
const ENOUGH: usize = 20;

impl Rates {
    fn guessed(nvidia: bool) -> Self {
        let plain = Self::default();
        if nvidia {
            return plain;
        }
        Self {
            anime: plain.anime * NO_CARD,
            kotoba: plain.kotoba * NO_CARD,
            ..plain
        }
    }

    pub fn of(&self, task: Task) -> f64 {
        match task {
            Task::Look => self.look,
            Task::Anime => self.anime,
            Task::Kotoba => self.kotoba,
            Task::Sounds => self.sounds,
        }
    }

    /// หนังยาวเท่านี้ใช้กี่วินาที
    pub fn guess(&self, set: &HintSet, duration: f64) -> f64 {
        let cost = |(task, units): &(Task, usize)| self.of(*task) * *units as f64;
        tasks(set, duration).iter().map(cost).sum()
    }
}

/// งานของหนังหนึ่งเรื่องตามลำดับที่ทำ กับจำนวนชิ้น
pub fn tasks(set: &HintSet, duration: f64) -> Vec<(Task, usize)> {
    let mut tasks = vec![];
    if let Some(every) = set.look {
        tasks.push((Task::Look, Watch::total(duration, every)));
    }
    if set.hear.is_some() {
        tasks.push((Task::Anime, Ears::total(duration)));
    }
    if set.hear == Some(Hear::Two) {
        tasks.push((Task::Kotoba, Ears::total(duration)));
    }
    if set.sounds {
        tasks.push((Task::Sounds, Listener::total(duration)));
    }
    tasks
}

pub struct Pace {
    file: PathBuf,
    rates: Mutex<Rates>,
}

impl Pace {
    /// อ่านไม่ได้ใช้ตัวเลขตั้งต้น เป็นแค่การคาดเวลา
    pub fn open(file: &Path, nvidia: bool) -> Self {
        let read = std::fs::read(file).ok();
        let rates = read.and_then(|bytes| serde_json::from_slice(&bytes).ok());
        Self {
            file: file.to_path_buf(),
            rates: Mutex::new(rates.unwrap_or_else(|| Rates::guessed(nvidia))),
        }
    }

    pub fn rates(&self) -> Rates {
        *self.rates.lock_or_recover()
    }

    fn learn(&self, task: Task, rate: f64) {
        if !rate.is_finite() || rate <= 0.0 {
            return;
        }
        let mut rates = self.rates.lock_or_recover();
        match task {
            Task::Look => rates.look = rate,
            Task::Anime => rates.anime = rate,
            Task::Kotoba => rates.kotoba = rate,
            Task::Sounds => rates.sounds = rate,
        }
        if let Ok(bytes) = serde_json::to_vec(&*rates) {
            let _ = write_atomic(&self.file, &bytes, false);
        }
    }
}

/// จับเวลาของงานหนึ่งชนิดในเรื่องหนึ่ง
pub struct Lap<'a> {
    pace: &'a Pace,
    task: Task,
    first: usize,
    since: Instant,
}

impl<'a> Lap<'a> {
    /// first ชิ้นที่ทำไว้ก่อนแล้ว
    pub fn start(pace: &'a Pace, task: Task, first: usize) -> Self {
        Self {
            pace,
            task,
            first,
            since: Instant::now(),
        }
    }

    /// วินาทีต่อชิ้นของรอบนี้ ยังทำน้อยไปใช้ที่จำไว้
    pub fn rate(&self, done: usize) -> f64 {
        let made = done.saturating_sub(self.first);
        if made < ENOUGH {
            return self.pace.rates().of(self.task);
        }
        self.since.elapsed().as_secs_f64() / made as f64
    }
}

impl Lap<'_> {
    /// จำไว้ใช้คาดครั้งหน้า
    pub fn end(self, done: usize) {
        if done.saturating_sub(self.first) >= ENOUGH {
            self.pace.learn(self.task, self.rate(done));
        }
    }
}

#[cfg(test)]
#[path = "pace_tests.rs"]
mod tests;
