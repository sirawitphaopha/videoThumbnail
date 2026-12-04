//! ล็อกที่ทำงานต่อได้หลังเธรดอื่นล้มขณะถือล็อก (BUGS ข้อ 195.4 · แผนราวกั้น Rust ข้อ 2 docs/PLAN-2026-12-02-Rust-ราวกั้น.md)
//! เดิมทุกที่เขียน `.lock().unwrap()` งานหนึ่งล้มขณะถือล็อกแล้วล็อกเป็นพิษ คำสั่งถัดไปที่แตะล็อกนั้นล้มต่อกันทุกครั้งจนกว่าปิดเปิดโปรแกรม
//! ตัวนี้เอาข้อมูลข้างในไปใช้ต่อ ล้างสถานะพิษ แล้วจดลงบันทึกการใช้งาน
//! 🔴 ห้ามใช้กับข้อมูลที่เขียนลงดิสก์ซึ่งข้อมูลครึ่งทางอาจถูกบันทึกทับของดี คลังหนัง (movies parked folders) คู่รอจับคู่ปก (pending data) ทะเบียนไฟล์ทำค้าง (inflight STATE)
//!    สามตัวนั้นคง `.lock().unwrap()` ให้ล้มแบบเดิม ปิดเปิดโปรแกรมแล้วอ่านข้อมูลชุดเดิมที่ดีจากดิสก์
use std::sync::{Mutex, MutexGuard};

pub trait LockExt<T: ?Sized> {
    /// ล็อกแล้วคืนข้อมูล · ล็อกเป็นพิษ ใช้ข้อมูลต่อ ล้างพิษ จดบันทึก
    fn lock_or_recover(&self) -> MutexGuard<'_, T>;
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
}
