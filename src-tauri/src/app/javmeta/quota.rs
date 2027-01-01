//! โควตาของเว็บที่ให้ถามได้จำกัดครั้งต่อช่วงเวลา (BUGS ข้อ 1417.8)
//! JavDB ให้ถาม 10 ครั้ง แล้วตอบ 401 ทุกครั้งจนพ้นราว 10 นาที เดิมยิงต่อทุกเรื่องทั้งที่โดนกัน โควตาหมดไปกับเรื่องที่เว็บอื่นให้ครบแล้ว
//! นับเองแล้วหยุดก่อนโดนกัน บอกว่าถามได้อีกเมื่อไหร่ · ห้ามใช้ unsafe / unwrap / expect

use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::app::lock::LockExt;

/// จำนวนครั้งที่ JavDB ให้ถามต่อหนึ่งช่วง (วัดจากบันทึก 30 ธ.ค. 2569 สองช่วงได้ 10 ครั้งเท่ากัน)
const MAX: usize = 10;
/// ความยาวช่วง วัดได้ระหว่าง 9 ถึง 12 นาที เผื่อไว้ที่ 11
const SPAN: Duration = Duration::from_secs(11 * 60);

static JAVDB: Mutex<Quota> = Mutex::new(Quota::new());

pub(super) struct Quota {
    asked: VecDeque<Instant>,
    /// เว็บปฏิเสธแล้ว ห้ามถามจนถึงเวลานี้
    shut: Option<Instant>,
}

impl Quota {
    pub(super) const fn new() -> Self {
        Self {
            asked: VecDeque::new(),
            shut: None,
        }
    }

    /// จอง n ครั้ง · โควตาไม่พอคืนเวลาที่ต้องรอ ไม่จองครึ่งเดียว
    pub(super) fn take(&mut self, now: Instant, n: usize) -> Result<(), Duration> {
        if let Some(until) = self.shut.filter(|t| *t > now) {
            return Err(until.duration_since(now));
        }
        self.shut = None;
        while self
            .asked
            .front()
            .is_some_and(|t| now.duration_since(*t) >= SPAN)
        {
            self.asked.pop_front();
        }
        let over = (self.asked.len() + n).saturating_sub(MAX);
        if over > 0
            && let Some(t) = self.asked.get(over - 1)
        {
            return Err(SPAN.saturating_sub(now.duration_since(*t)));
        }
        self.asked.extend(std::iter::repeat_n(now, n));
        Ok(())
    }

    /// ต่อไม่ถึงเว็บ คืน n ครั้งที่จองไว้ตอน `at` · เว็บไม่ได้นับครั้งพวกนั้น (BUGS ข้อ 1526)
    pub(super) fn give_back(&mut self, at: Instant, n: usize) {
        for _ in 0..n {
            if let Some(i) = self.asked.iter().rposition(|t| *t == at) {
                self.asked.remove(i);
            }
        }
    }

    /// เว็บตอบปฏิเสธ พักทั้งช่วง
    pub(super) fn shut(&mut self, now: Instant) {
        self.shut = Some(now + SPAN);
    }
}

fn full(wait: Duration) -> String {
    let mins = wait.as_secs().div_ceil(60).max(1);
    format!("JavDB ให้ถามได้ {MAX} ครั้งต่อราว 10 นาที ครบแล้ว ดึงซ้ำได้อีกใน {mins} นาที")
}

/// ถาม JavDB หนึ่งเรื่อง ใช้สองครั้ง (ค้นหากับหน้าเรื่อง) · โควตาหมดไม่ยิงเลย · โดน 401 พักทั้งช่วง
pub(super) fn javdb<T>(run: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    with(&JAVDB, run)
}

fn with<T>(quota: &Mutex<Quota>, run: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    let at = Instant::now();
    quota.lock_or_recover().take(at, 2).map_err(full)?;
    let (out, replies) = super::net_seen::count(run);
    if out.is_err() {
        quota
            .lock_or_recover()
            .give_back(at, 2usize.saturating_sub(replies));
    }
    out.map_err(|e| {
        if !e.contains("error: 401") {
            return e;
        }
        quota.lock_or_recover().shut(Instant::now());
        full(SPAN)
    })
}

#[cfg(test)]
#[path = "quota_tests.rs"]
mod tests;
