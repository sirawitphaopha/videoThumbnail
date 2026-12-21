//! ตัวหยุดของการเปิดซับรูป แยกตามไฟล์กับแทร็ก (AUDIT-2026-12-12 ข้อ 22 · BUGS ข้อ 438.5)
//! เดิมเป็นสวิตช์ตัวเดียวทั้งโปรแกรม (vobsub.rs IMG_STOP) กดยกเลิกในหน้าหนึ่ง งานที่อีกหน้ากำลังถอดหยุดไปด้วย
//! และคำขอใหม่ล้างสวิตช์ทิ้ง งานที่เพิ่งยกเลิกจึงวิ่งต่อจนจบ
//! ตอนนี้ งานแต่ละรอบถือตัวหยุดของตัวเอง (begin) ผูกกับเธรดที่ทำงาน เพราะงานถอดทั้งงานรันบนเธรดเดียว (spawn_blocking)
//! ยกเลิกด้วยไฟล์กับแทร็ก หยุดเฉพาะงานของไฟล์กับแทร็กนั้น · สองหน้าที่ขอแทร็กเดียวกันรองานชุดเดียวกันอยู่แล้ว จึงหยุดพร้อมกัน
//! คำขอใหม่ได้ตัวหยุดใหม่ ไม่แตะตัวหยุดของงานที่ยกเลิกไปแล้ว

use std::cell::RefCell;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use crate::app::lock::LockExt;

static STOPS: Mutex<Vec<(String, Arc<AtomicBool>)>> = Mutex::new(Vec::new());

thread_local! {
    static CURRENT: RefCell<Option<Arc<AtomicBool>>> = const { RefCell::new(None) };
}

/// กุญแจของงาน ไฟล์กับแทร็ก ไม่สนตัวพิมพ์ (ที่อยู่ไฟล์ของ Windows)
pub fn key(path: &Path, ff: u64) -> String {
    format!("{}|{ff}", path.to_string_lossy().to_lowercase())
}

/// ตัวหยุดของงานหนึ่งรอบ หลุดขอบเขตแล้วถอนออกจากทะเบียนและจากเธรด
pub struct Scope {
    key: String,
    token: Arc<AtomicBool>,
}

impl Drop for Scope {
    fn drop(&mut self) {
        CURRENT.with(|c| {
            let mut c = c.borrow_mut();
            if c.as_ref().is_some_and(|t| Arc::ptr_eq(t, &self.token)) {
                *c = None;
            }
        });
        STOPS
            .lock_or_recover()
            .retain(|(k, t)| !(k == &self.key && Arc::ptr_eq(t, &self.token)));
    }
}

/// เริ่มงานถอดของไฟล์กับแทร็กนี้ ได้ตัวหยุดใหม่ของรอบนี้ ผูกกับเธรดปัจจุบัน
pub fn begin(key: &str) -> Scope {
    let token = Arc::new(AtomicBool::new(false));
    STOPS
        .lock_or_recover()
        .push((key.to_string(), token.clone()));
    CURRENT.with(|c| *c.borrow_mut() = Some(token.clone()));
    Scope {
        key: key.to_string(),
        token,
    }
}

/// กดยกเลิก · มีกุญแจหยุดเฉพาะงานของไฟล์กับแทร็กนั้น · ไม่มีหยุดทุกงาน (คำสั่งแบบเดิมที่ไม่ส่งไฟล์มา)
pub fn cancel(key: Option<&str>) {
    for (k, t) in STOPS.lock_or_recover().iter() {
        if key.is_none_or(|x| x == k) {
            t.store(true, Ordering::SeqCst);
        }
    }
}

/// งานบนเธรดนี้ถูกยกเลิกแล้วไหม · เธรดที่ไม่ได้เริ่มงานไว้ตอบว่าไม่
pub fn stopped() -> bool {
    CURRENT.with(|c| {
        c.borrow()
            .as_ref()
            .is_some_and(|t| t.load(Ordering::SeqCst))
    })
}

#[cfg(test)]
#[path = "imgstop_tests.rs"]
mod tests;
