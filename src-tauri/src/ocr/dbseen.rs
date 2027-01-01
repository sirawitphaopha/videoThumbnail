//! ฐานตัวอักษรที่ถือไว้ในแรมยังตรงกับไฟล์ไหม (BUGS ข้อ 1525)
//! งาน OCR ถือฐานไว้นาน ระหว่างนั้นไฟล์ชื่อเดียวกันถูกฝึก เปลี่ยนชื่อ หรือแก้จากหน้าอื่นได้ · ตรงกันอยู่จึงบันทึกทับได้
use std::path::Path;
use std::sync::Mutex;
use std::time::SystemTime;

use crate::app::lock::LockExt;

type Mark = Option<(u64, SystemTime)>;

/// ขนาดกับเวลาแก้ตอนที่เปิดหรือบันทึกครั้งล่าสุด ไม่มีคือตอนนั้นยังไม่มีไฟล์
pub struct Seen(Mutex<Mark>);

fn mark(file: &Path) -> Mark {
    let m = std::fs::metadata(file).ok()?;
    Some((m.len(), m.modified().ok()?))
}

impl Seen {
    pub fn now(file: &Path) -> Self {
        Self(Mutex::new(mark(file)))
    }

    pub fn is_stale(&self, file: &Path) -> bool {
        *self.0.lock_or_recover() != mark(file)
    }

    /// ก่อนเขียนทับ
    pub fn check(&self, file: &Path) -> Result<(), String> {
        if self.is_stale(file) {
            return Err(
                "ฐานนี้ถูกบันทึกจากที่อื่นระหว่างทำงาน (เช่นสอนตัวอักษรจากหน้า OCR) ไม่บันทึกทับ ทำใหม่อีกครั้ง".into(),
            );
        }
        Ok(())
    }

    /// หลังเขียนเสร็จ
    pub fn renew(&self, file: &Path) {
        *self.0.lock_or_recover() = mark(file);
    }
}
