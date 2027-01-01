//! อ่านไฟล์ข้อมูลของโปรแกรม แยกให้ออกว่าไม่มีไฟล์ ถูกโปรแกรมอื่นจับอยู่ หรือเนื้อเสีย (BUGS ข้อ 1526)
//! เดิมสามอย่างนี้ได้ผลเหมือนกัน ตัวสแกนไวรัสจับไฟล์คลังอยู่ตอนเปิดโปรแกรม ได้ชุดสำรองที่เก่ากว่ามาใช้ แล้วบันทึกทับของใหม่
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::de::DeserializeOwned;

/// ตัวสแกนไวรัสกับตัวสำรองข้อมูลจับไฟล์ไม่กี่ร้อยมิลลิวินาที รอให้ปล่อยได้นานเท่านี้
const PATIENCE: Duration = Duration::from_secs(2);
const AGAIN: Duration = Duration::from_millis(50);
/// โปรแกรมอื่นเปิดไฟล์อยู่แบบไม่ให้ใครอ่าน ERROR_SHARING_VIOLATION กับ ERROR_LOCK_VIOLATION
const HELD: [i32; 2] = [32, 33];

pub enum Kept<T> {
    Good(T),
    /// ไม่มีไฟล์นี้
    Gone,
    /// มีไฟล์ แต่ยังอ่านเนื้อไม่ได้ ไม่รู้ว่าดีหรือเสีย
    Unread(String),
    Broken(String),
}

impl<T> Kept<T> {
    pub fn good(self) -> Option<T> {
        match self {
            Self::Good(data) => Some(data),
            _ => None,
        }
    }
}

/// เนื้อไฟล์ · ถูกจับอยู่รอให้ปล่อยก่อน
pub fn bytes(path: &Path) -> std::io::Result<Vec<u8>> {
    let began = Instant::now();
    loop {
        match std::fs::read(path) {
            Err(e)
                if e.raw_os_error().is_some_and(|code| HELD.contains(&code))
                    && began.elapsed() < PATIENCE =>
            {
                std::thread::sleep(AGAIN);
            }
            done => return done,
        }
    }
}

pub fn json<T: DeserializeOwned>(path: &Path) -> Kept<T> {
    match bytes(path) {
        Ok(raw) => match serde_json::from_slice(&raw) {
            Ok(data) => Kept::Good(data),
            Err(e) => Kept::Broken(format!("เนื้อไฟล์เสีย {e}")),
        },
        Err(e) if e.kind() == ErrorKind::NotFound => Kept::Gone,
        Err(e) => Kept::Unread(e.to_string()),
    }
}

/// ไฟล์ที่ตอนเปิดโปรแกรมอ่านไม่ได้ อาจใหม่กว่าของที่ถือในแรม ต้องเก็บสำเนาก่อนเขียนทับครั้งแรก
#[derive(Default)]
pub struct Unseen(AtomicBool);

impl Unseen {
    pub fn new(unseen: bool) -> Self {
        Self(AtomicBool::new(unseen))
    }

    /// เรียกก่อนเขียนทับทุกครั้ง · เก็บสำเนาไม่ได้ไม่ให้เขียน
    pub fn set_aside(&self, path: &Path) -> Result<(), String> {
        if !self.0.load(Ordering::SeqCst) {
            return Ok(());
        }
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |t| t.as_secs());
        let to = aside_name(path, stamp);
        match std::fs::copy(path, &to) {
            Ok(_) => crate::app::actlog::note(
                "เก็บสำเนาไฟล์ที่อ่านไม่ได้ตอนเปิดโปรแกรม",
                &to.display().to_string(),
            ),
            Err(e) if e.kind() == ErrorKind::NotFound => {}
            Err(e) => {
                return Err(format!(
                    "โปรแกรมอื่นยังจับไฟล์ {} อยู่ จึงยังไม่บันทึกทับ เพื่อไม่ให้ของเดิมหาย {e}",
                    path.display()
                ));
            }
        }
        self.0.store(false, Ordering::SeqCst);
        Ok(())
    }
}

/// library.json ได้ library.unread-<เวลา>.json
fn aside_name(path: &Path, stamp: u64) -> PathBuf {
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    path.with_file_name(format!("{stem}.unread-{stamp}.json"))
}

#[cfg(test)]
#[path = "held_tests.rs"]
mod tests;
