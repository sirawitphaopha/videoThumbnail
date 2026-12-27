//! เลขงานที่กำลังทำกับธงหยุดของแต่ละงาน (BUGS ข้อ 1068 1074) · เลขเดียวกันทำซ้อนไม่ได้ คิวแทนที่การลองคาดขนาด คำขอภาพใหม่แทนคำขอเก่า
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

use crate::app::lock::LockExt;

/// งานที่กำลังทำ เลขงานกับธงหยุด
static RUNNING: LazyLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = LazyLock::new(Mutex::default);

/// จองเลขงานไว้ตลอดงาน คืนเองแม้งานล้มกลางทาง
pub struct Slot {
    pub id: String,
    pub stop: Arc<AtomicBool>,
}

impl Slot {
    pub fn take(id: &str) -> Option<Self> {
        let mut all = RUNNING.lock_or_recover();
        if all.contains_key(id) {
            return None;
        }
        let stop = Arc::new(AtomicBool::new(false));
        all.insert(id.into(), stop.clone());
        Some(Self {
            id: id.into(),
            stop,
        })
    }

    /// คิวมาก่อนการลองคาดขนาดที่หน้าจอสั่งไว้กับเรื่องเดียวกัน · สั่งตัวเก่าหยุดแล้วรอจนเลิก ปกติไม่ถึงสองวินาที
    pub fn take_over(id: &str) -> Option<Self> {
        for _ in 0..100 {
            if let Some(slot) = Self::take(id) {
                return Some(slot);
            }
            stop(id);
            std::thread::sleep(Duration::from_millis(100));
        }
        None
    }
}

/// งานที่คำสั่งใหม่ของเลขเดิมแทนตัวเก่า ต่อท้ายเลขงานด้วยชื่อนี้ จะได้ไม่ชนกับการคาดขนาดหรือแปลงเรื่องเดียวกัน
pub const SHOT: &str = "#shot";
pub const LOOK: &str = "#look";

/// เลขลำดับของคำสั่งล่าสุดในแต่ละช่อง
static LATEST: LazyLock<Mutex<HashMap<String, u64>>> = LazyLock::new(Mutex::default);

/// ที่ต่อคิวของคำสั่งหนึ่ง ได้ตั้งแต่คำสั่งมาถึง
pub struct Ticket {
    key: String,
    number: u64,
}

impl Ticket {
    pub fn new(id: &str, kind: &str) -> Self {
        let key = format!("{id}{kind}");
        let mut all = LATEST.lock_or_recover();
        let number = all.entry(key.clone()).or_default();
        *number += 1;
        Self {
            number: *number,
            key,
        }
    }
    fn is_last(&self) -> bool {
        LATEST.lock_or_recover().get(&self.key) == Some(&self.number)
    }
    /// แทนตัวที่กำลังทำ · มีตัวใหม่กว่ามาแล้วได้ None ตัวเก่าจึงไม่มีทางได้ทำทีหลังแล้วทับคำตอบใหม่
    pub fn take(&self) -> Option<Slot> {
        while self.is_last() {
            if let Some(slot) = Slot::take(&self.key) {
                return Some(slot);
            }
            stop(&self.key);
            std::thread::sleep(Duration::from_millis(10));
        }
        None
    }
}

impl Drop for Ticket {
    fn drop(&mut self) {
        let mut all = LATEST.lock_or_recover();
        if all.get(&self.key) == Some(&self.number) {
            all.remove(&self.key);
        }
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        RUNNING.lock_or_recover().remove(&self.id);
    }
}

/// หยุดทุกงานของเลขนี้
pub fn stop(id: &str) {
    for (key, stop) in RUNNING.lock_or_recover().iter() {
        let kind = key.strip_prefix(id);
        if kind.is_some_and(|k| k.is_empty() || k == SHOT || k == LOOK) {
            stop.store(true, Ordering::SeqCst);
        }
    }
}

#[cfg(test)]
#[path = "slots_tests.rs"]
mod tests;
