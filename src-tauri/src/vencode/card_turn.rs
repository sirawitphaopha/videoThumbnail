//! ตัวเข้ารหัสของการ์ด AMD ทำทีละงานทั้งโปรแกรม (BUGS ข้อ 1075)
//! เปิด preanalysis แล้วทำสองงานพร้อมกัน ไดรเวอร์ค้างไม่ออกทั้งคู่ · คิวหยิบทีละเรื่องอยู่แล้ว ตรงนี้กันการลองคาดขนาดที่กดระหว่างคิวกำลังแปลง
use std::sync::{Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::Duration;

use super::codecs::Codec;
use super::{Ctx, Step};

static AMD: Mutex<()> = Mutex::new(());

/// การ์ดยี่ห้อนี้ต้องทำทีละงาน
pub fn one_by_one(codec: &Codec) -> bool {
    codec.hardware == "AMD"
}

/// สิทธิ์ใช้การ์ด ถือไว้จนเครื่องมือจบ
pub struct CardHold {
    _held: Option<MutexGuard<'static, ()>>,
}

/// รอจนการ์ดว่าง ตัวเข้ารหัสอื่นได้เลย · ถูกสั่งหยุดระหว่างรอได้ None
pub fn wait(codec: &Codec, cx: &Ctx) -> Option<CardHold> {
    if !one_by_one(codec) {
        return Some(CardHold { _held: None });
    }
    let mut told = false;
    loop {
        match AMD.try_lock() {
            Ok(held) => return Some(CardHold { _held: Some(held) }),
            // ข้างในไม่มีข้อมูล งานก่อนหน้าล้มทั้งเธรดก็ใช้ต่อได้
            Err(TryLockError::Poisoned(e)) => {
                return Some(CardHold {
                    _held: Some(PoisonError::into_inner(e)),
                });
            }
            Err(TryLockError::WouldBlock) => {}
        }
        if (cx.stop)() {
            return None;
        }
        if !told {
            told = true;
            (cx.emit)(Step {
                phase: format!("รอการ์ดจอ {} ทำเรื่องอื่นให้เสร็จก่อน", codec.hardware),
                ..Step::default()
            });
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[cfg(test)]
#[path = "card_turn_tests.rs"]
mod tests;
