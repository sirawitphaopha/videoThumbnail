//! ไฟล์หนังที่โปรแกรมเปิดอ่านอยู่เองเบื้องหลัง (BUGS ข้อ 1241) · เดิมใส่โปสเตอร์ให้หนังที่เพิ่งเข้าคิว ได้ข้อความให้ปิดโปรแกรมเล่นหนัง ทั้งที่ตัวที่เปิดอยู่คือโปรแกรมเอง
//! งานเบื้องหลังที่ถือไฟล์หนังนานกว่าชั่วพริบตา ถือ Reading ไว้ตลอดงาน · คนที่จะแก้ไฟล์ถาม is_free แล้วบอกเหตุด้วย held
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::app::lock::LockExt;
use crate::app::outfile::not_in_use;
use crate::scene::key;

/// งานสั้นอย่างอ่านหัวไฟล์หรือทำภาพเล็กจบในเวลานี้ รอให้เองไม่ต้องบอกให้กดใหม่
const SHORT_WAIT: Duration = Duration::from_secs(3);

/// ข้อความสั้นของที่ที่บอกได้บรรทัดเดียว
pub const BY_US: &str = "โปรแกรมกำลังใช้ไฟล์นี้อยู่เอง รอให้เสร็จแล้วลองใหม่";

static NOW: Mutex<Vec<Entry>> = Mutex::new(vec![]);
static NEXT: AtomicU64 = AtomicU64::new(0);

struct Entry {
    no: u64,
    file: String,
    work: &'static str,
    /// งานเสริมที่หลีกทางได้ · งานหลักไม่มี ต้องรอให้จบ
    stop: Option<Arc<AtomicBool>>,
}

/// ถือไว้ตลอดเวลาที่เปิดไฟล์ ทิ้งแล้วถือว่าปล่อยไฟล์
#[must_use]
pub struct Reading(u64);

impl Drop for Reading {
    fn drop(&mut self) {
        NOW.lock_or_recover().retain(|e| e.no != self.0);
    }
}

/// work บอกว่ากำลังทำอะไร ขึ้นจอตามนั้น เช่น กำลังหาขอบดำให้คิว encode
pub fn reading(path: &str, work: &'static str) -> Reading {
    enter(path, work, None)
}

/// งานเสริมที่เปิดไฟล์นาน เช่นอ่านทั้งเรื่องหาฟอนต์ · มีคนจะแก้ไฟล์นี้ ธงที่ได้กลับไปถูกยกขึ้น งานต้องหยุดแล้วปล่อยไฟล์ (BUGS ข้อ 1526)
pub fn side_job(path: &str, work: &'static str) -> (Reading, Arc<AtomicBool>) {
    let stop = Arc::new(AtomicBool::new(false));
    (enter(path, work, Some(stop.clone())), stop)
}

fn enter(path: &str, work: &'static str, stop: Option<Arc<AtomicBool>>) -> Reading {
    let no = NEXT.fetch_add(1, Ordering::Relaxed);
    let file = key(path);
    NOW.lock_or_recover().push(Entry {
        no,
        file,
        work,
        stop,
    });
    Reading(no)
}

/// บอกงานเสริมที่เปิดไฟล์นี้อยู่ให้หลีกทาง
fn clear_side_jobs(path: &Path) {
    let file = key(&path.to_string_lossy());
    let now = NOW.lock_or_recover();
    for stop in now
        .iter()
        .filter(|e| e.file == file)
        .filter_map(|e| e.stop.as_ref())
    {
        stop.store(true, Ordering::SeqCst);
    }
}

/// โปรแกรมกำลังทำอะไรกับไฟล์นี้อยู่ · None คือไม่ได้ใช้
pub fn by_us(path: &Path) -> Option<&'static str> {
    let file = key(&path.to_string_lossy());
    let now = NOW.lock_or_recover();
    now.iter().find(|e| e.file == file).map(|e| e.work)
}

/// ไม่มีใครเปิดไฟล์นี้อยู่ · ถ้าเป็นงานสั้นของโปรแกรมเอง รอให้เสร็จก่อนตอบ · งานเสริมสั่งให้หลีกทาง
pub fn is_free(path: &Path) -> bool {
    let until = Instant::now() + SHORT_WAIT;
    loop {
        let ours = by_us(path).is_some();
        if not_in_use(path) {
            return true;
        }
        if !ours || Instant::now() >= until {
            return false;
        }
        clear_side_jobs(path);
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// หัวข้อกับวิธีทำต่อ เมื่อไฟล์ถูกเปิดอยู่
pub fn held(path: &Path) -> (&'static str, String) {
    by_us(path).map_or_else(
        || {
            (
                "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น",
                "ปิดโปรแกรมเล่นหนังก่อน แล้วกดลองใหม่".into(),
            )
        },
        |work| {
            (
                "โปรแกรมกำลังใช้ไฟล์นี้อยู่เอง",
                format!("{work} รอให้เสร็จแล้วกดลองใหม่"),
            )
        },
    )
}

#[cfg(test)]
#[path = "reading_tests.rs"]
mod tests;
