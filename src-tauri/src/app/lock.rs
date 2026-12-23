//! ล็อกที่ทำงานต่อได้หลังเธรดอื่นล้มขณะถือล็อก (BUGS ข้อ 195.4 · แผนราวกั้น Rust ข้อ 2 docs/PLAN-2026-12-02-Rust-ราวกั้น.md)
//! เดิมทุกที่เขียน `.lock().unwrap()` งานหนึ่งล้มขณะถือล็อกแล้วล็อกเป็นพิษ คำสั่งถัดไปที่แตะล็อกนั้นล้มต่อกันทุกครั้งจนกว่าปิดเปิดโปรแกรม
//! ตัวนี้เอาข้อมูลข้างในไปใช้ต่อ ล้างสถานะพิษ แล้วจดลงบันทึกการใช้งาน
//! 🔴 ห้ามใช้กับข้อมูลที่เขียนลงดิสก์ซึ่งข้อมูลครึ่งทางอาจถูกบันทึกทับของดี คลังหนัง (movies parked folders) คู่รอจับคู่ปก (pending data) ทะเบียนไฟล์ทำค้าง (inflight STATE)
//!    สามตัวนั้นล็อกเป็นพิษแล้วคืนข้อผิดพลาด ปิดเปิดโปรแกรมแล้วอ่านข้อมูลชุดเดิมที่ดีจากดิสก์ (เดิมใช้ `.lock().unwrap()` ให้ล้ม แก้ BUGS ข้อ 983)
//!    อ่านอย่างเดียวใช้ lock_peek (ไม่ล้างพิษ) · แก้ใช้ lock_strict (คืนข้อความผิดพลาด) · ราวกั้น Rust ฟ้องเมื่อใช้ lock_or_recover กับสามตัวนี้ (AUDIT 2026-12-12 ข้อ 40)
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

pub trait LockExt<T: ?Sized> {
    /// ล็อกแล้วคืนข้อมูล · ล็อกเป็นพิษ ใช้ข้อมูลต่อ ล้างพิษ จดบันทึก
    fn lock_or_recover(&self) -> MutexGuard<'_, T>;
    /// อ่านข้อมูลที่ห้ามล้างพิษ (คลังหนัง คู่รอจับคู่ปก ทะเบียนไฟล์ทำค้าง) · ล็อกเป็นพิษ อ่านต่อได้แต่ไม่ล้างพิษ ตัวบันทึกยังล้มตามเดิม
    /// (AUDIT 2026-12-12 ข้อ 40 · เดิมตัวเฝ้าโฟลเดอร์ใช้ lock_or_recover ล้างพิษทิ้งภายในไม่กี่วินาที คำสั่งถัดไปบันทึกข้อมูลครึ่งทางทับของดี)
    fn lock_peek(&self) -> MutexGuard<'_, T>;
    /// แก้ข้อมูลที่ห้ามล้างพิษ · ล็อกเป็นพิษคืนข้อความผิดพลาด ไม่แก้ต่อ
    fn lock_strict(&self) -> Result<MutexGuard<'_, T>, String>;
}

impl<T: ?Sized> LockExt<T> for Mutex<T> {
    fn lock_or_recover(&self) -> MutexGuard<'_, T> {
        match self.lock() {
            Ok(g) => g,
            Err(e) => {
                let g = e.into_inner();
                self.clear_poison();
                crate::app::actlog::note("ล็อกเป็นพิษ ใช้ข้อมูลต่อ", std::any::type_name::<T>());
                g
            }
        }
    }
    fn lock_peek(&self) -> MutexGuard<'_, T> {
        self.lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
    fn lock_strict(&self) -> Result<MutexGuard<'_, T>, String> {
        self.lock()
            .map_err(|_| "ข้อมูลในโปรแกรมเสียจากงานที่ล้มก่อนหน้า ไม่บันทึกต่อ ปิดแล้วเปิดโปรแกรมใหม่".to_string())
    }
}

/// ถือธงกำลังทำงาน · ออกจากขอบเขตแล้วคืนธงเสมอ รวมตอนโค้ดพังกลางทาง (panic)
/// (AUDIT ข้อ 116 งานแปลงเสียง · AUDIT 2026-12-12 ข้อ 39 งานใส่ปกใช้ด้วย ย้ายมาจาก audio/convert/mod.rs)
pub struct Running<'a>(&'a AtomicBool);
impl<'a> Running<'a> {
    /// จองธง · มีงานถืออยู่แล้วได้ None
    pub fn take(flag: &'a AtomicBool) -> Option<Self> {
        // then ไม่ใช่ then_some · สร้างไว้ก่อนแล้วจองไม่ได้ ตัวที่ถูกทิ้งจะปลดธงของงานที่ทำอยู่ (BUGS ข้อ 1071)
        (!flag.swap(true, Ordering::SeqCst)).then(|| Running(flag))
    }
}
impl Drop for Running<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[cfg(test)]
#[path = "lock_tests.rs"]
mod tests;
