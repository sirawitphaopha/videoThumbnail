//! พักเว็บที่ต่อไม่ติด ไม่ให้ทุกเรื่องต้องรอเว็บเดียวกันจนครบเวลา (BUGS ข้อ 1424.3 ข้อ 19 ของรายงานชุด 881)
//! ต่อไม่ติดสองครั้งติดกันทั้งที่เว็บอื่นตอบได้ พักเว็บนั้น 10 นาที · เว็บอื่นก็ต่อไม่ได้ แปลว่าเน็ตหลุด ไม่พัก เน็ตกลับมาแล้วดึงต่อได้ทันที
//! เว็บที่ให้ยืนยันว่าเป็นคน พักตั้งแต่ครั้งแรก โปรแกรมไม่ตอบแทน · ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use super::fetch_net::{NO_ANSWER, NO_HOST};
use crate::app::lock::LockExt;

/// เว็บพาไปหน้ายืนยันว่าเป็นคนแทนหน้าที่ขอ
pub(super) const ASKS_HUMAN: &str = "ขอให้ยืนยันว่าเป็นคนก่อนเปิดหน้า";
/// พักนานเท่าไหร่
const REST: Duration = Duration::from_secs(10 * 60);
/// ต่อไม่ติดกี่ครั้งติดกันถึงพัก
const TRIES: u8 = 2;

static BOARD: Mutex<Board> = Mutex::new(Board::new());

struct Miss {
    n: u8,
    at: Instant,
}

pub(super) struct Board {
    misses: BTreeMap<String, Miss>,
    /// ครั้งล่าสุดที่เว็บไหนก็ได้ตอบกลับมา
    answered: Option<Instant>,
}

impl Board {
    pub(super) const fn new() -> Self {
        Self {
            misses: BTreeMap::new(),
            answered: None,
        }
    }

    /// เหลือเวลาพักอีกเท่าไหร่ · ไม่ได้พักคืน None
    pub(super) fn left(&self, site: &str, now: Instant) -> Option<Duration> {
        let m = self.misses.get(site).filter(|m| m.n >= TRIES)?;
        (m.at + REST)
            .checked_duration_since(now)
            .filter(|d| !d.is_zero())
    }

    /// จดผลของเว็บหนึ่งที่เริ่มถามตอน `start` และจบตอน `now` · `replied` เว็บตอบอย่างน้อยหนึ่งครั้ง (net_seen.rs)
    /// โปรแกรมปฏิเสธเอง เช่นโควตาหมดหรืออ่านรหัสไม่ออก ไม่บอกอะไรเรื่องเน็ต ไม่จด (BUGS ข้อ 1526)
    pub(super) fn note(
        &mut self,
        site: &str,
        (start, now): (Instant, Instant),
        err: Option<&str>,
        replied: bool,
    ) {
        let human = err.is_some_and(|e| e.contains(ASKS_HUMAN));
        let silent = !replied && err.is_some_and(|e| e.contains(NO_ANSWER) || e.contains(NO_HOST));
        if human || replied {
            self.answered = Some(now);
        }
        if !human && !silent {
            if replied {
                self.misses.remove(site);
            }
            return;
        }
        // เงียบทุกเว็บคือเน็ตของเครื่อง ไม่ใช่เว็บนี้
        if silent && self.answered.is_none_or(|t| t < start) {
            return;
        }
        let before = self
            .misses
            .get(site)
            .filter(|m| now.saturating_duration_since(m.at) < REST)
            .map_or(0, |m| m.n);
        let n = if human { TRIES } else { before + 1 };
        self.misses.insert(
            site.to_string(),
            Miss {
                n: n.min(TRIES),
                at: now,
            },
        );
    }
}

/// ถามเว็บหนึ่ง · พักอยู่ไม่ยิง บอกว่าถามได้อีกเมื่อไหร่
pub(super) fn ask<T>(site: &str, run: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    let start = Instant::now();
    let left = BOARD.lock_or_recover().left(site, start);
    if let Some(left) = left {
        let mins = left.as_secs().div_ceil(60).max(1);
        return Err(format!("พักเว็บนี้ไว้ เมื่อครู่ถามไม่ได้ ถามได้อีกใน {mins} นาที"));
    }
    let (out, replies) = super::net_seen::count(run);
    BOARD.lock_or_recover().note(
        site,
        (start, Instant::now()),
        out.as_ref().err().map(String::as_str),
        replies > 0,
    );
    out
}

#[cfg(test)]
#[path = "site_rest_tests.rs"]
mod tests;
