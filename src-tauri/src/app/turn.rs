//! งานเดียวกันทำทีละงาน คำขอที่สองรอผลของงานแรก ไม่ทำซ้อนลงโฟลเดอร์เดียวกัน (BUGS ข้อ 1526)
//! เดิมเปิดหน้าต่างส่งออก PGS แล้วสองงานดึงฟอนต์พร้อมกัน งานหลังลบของที่งานแรกเพิ่งเขียน
use std::collections::BTreeSet;
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use super::lock::LockExt;

static BUSY: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static FREE: Condvar = Condvar::new();

/// ถือไว้ตลอดงาน ทิ้งแล้วคนที่รอได้ทำต่อ
#[must_use]
pub struct Turn(String);

impl Drop for Turn {
    fn drop(&mut self) {
        BUSY.lock_or_recover().remove(&self.0);
        FREE.notify_all();
    }
}

/// รอจนถึงคิวของงานนี้ · stop จริงระหว่างรอ เลิกรอได้ None
pub fn take(job: &str, stop: &dyn Fn() -> bool) -> Option<Turn> {
    let mut busy = BUSY.lock_or_recover();
    while !busy.insert(job.to_string()) {
        if stop() {
            return None;
        }
        busy = FREE
            .wait_timeout(busy, Duration::from_millis(200))
            .map_or_else(|e| e.into_inner().0, |(held, _)| held);
    }
    Some(Turn(job.to_string()))
}

#[cfg(test)]
#[path = "turn_tests.rs"]
mod tests;
