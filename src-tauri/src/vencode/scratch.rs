//! โฟลเดอร์ชั่วคราวของงานหนึ่งงาน อยู่ข้างปลายทาง ลบเองทั้งโฟลเดอร์เมื่องานจบ หยุด หรือล้ม (BUGS ข้อ 1068)
//! อยู่ไดรฟ์เดียวกับปลายทาง ไฟล์เสร็จแล้วเปลี่ยนชื่อทันที ไม่ต้องคัดลอกหลายสิบ GB และไม่กินที่ของไดรฟ์ระบบ
//! ไฟดับกลางทาง หรือไดรฟ์ถูกถอดจนลบไม่ได้ ตัวกวาดตอนเปิดโปรแกรม (app/inflight.rs) ลบไฟล์ตามชื่อที่จดไว้ ชื่อทุกไฟล์จึงมีคำว่า partial
use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::app::inflight::{Kind, Tracked, track};
use crate::app::outfile::is_away;

/// Windows เริ่มโปรแกรมในโฟลเดอร์ที่ที่อยู่ยาวเกิน 260 ตัวไม่ได้ เผื่อชื่อไฟล์สถิติไว้
const MAX_CWD: usize = 210;

pub struct Scratch {
    dir: PathBuf,
    /// โฟลเดอร์ทำงานของเครื่องมือ ปกติคือ dir · ที่อยู่ยาวเกินใช้โฟลเดอร์ชั่วคราวของโปรแกรม
    cwd: PathBuf,
    tracked: RefCell<Vec<Tracked>>,
}

impl Scratch {
    /// beside โฟลเดอร์ปลายทาง · work โฟลเดอร์ชั่วคราวของโปรแกรม
    pub fn new(beside: &Path, stem: &str, work: &Path) -> Result<Self, String> {
        let id = crate::cover::poster_image::unique();
        let short: String = stem.chars().take(40).collect();
        let dir = beside.join(format!(
            "{}.partial-{id}",
            short.trim_end_matches(['.', ' '])
        ));
        let long = dir.to_string_lossy().encode_utf16().count() > MAX_CWD;
        let cwd = if long {
            work.join(format!("venc-partial-{id}"))
        } else {
            dir.clone()
        };
        // จดก่อนสร้าง ล้มระหว่างสองบรรทัดนี้ก็ยังตามลบได้
        let mut tracked = vec![track(&dir, None, Kind::Temp)?];
        if long {
            tracked.push(track(&cwd, None, Kind::Temp)?);
        }
        let tracked = RefCell::new(tracked);
        let made = Self { dir, cwd, tracked };
        for d in [&made.dir, &made.cwd] {
            std::fs::create_dir_all(d).map_err(|e| {
                format!(
                    "สร้างโฟลเดอร์ชั่วคราวข้างปลายทางไม่ได้ {}",
                    e.raw_os_error()
                        .map_or_else(|| e.to_string(), crate::app::tools::win_reason)
                )
            })?;
        }
        Ok(made)
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }
    pub fn cwd(&self) -> &Path {
        &self.cwd
    }

    /// ที่อยู่ของไฟล์ชั่วคราว จดชื่อไว้ให้ตัวกวาด · name ต้องขึ้นต้นด้วย partial
    pub fn file(&self, name: &str) -> Result<PathBuf, String> {
        let path = self.dir.join(name);
        self.tracked
            .borrow_mut()
            .push(track(&path, None, Kind::Temp)?);
        Ok(path)
    }

    /// ไฟล์ที่ตัวกรองของ ffmpeg เปิด อยู่ในโฟลเดอร์ทำงาน อ้างด้วยชื่อสั้นอย่างเดียว ไม่ต้องผ่านการถอดสองชั้น
    pub fn side(&self, name: &str) -> Result<PathBuf, String> {
        let path = self.cwd.join(name);
        self.tracked
            .borrow_mut()
            .push(track(&path, None, Kind::Temp)?);
        Ok(path)
    }

    /// ไฟล์สถิติของการทำหลายรอบ ตัวเข้ารหัสตั้งชื่อเองจากคำนำหน้าที่ให้
    pub fn expect_stats(&self) -> Result<(), String> {
        for name in [
            "partial-pass-0.log",
            "partial-pass-0.log.mbtree",
            "partial-x265.log",
            "partial-x265.log.cutree",
        ] {
            self.tracked
                .borrow_mut()
                .push(track(&self.cwd.join(name), None, Kind::Temp)?);
        }
        Ok(())
    }

    /// คำสั่งให้คนอ่าน ตัดที่อยู่ของโฟลเดอร์ชั่วคราวออก เหลือชื่อไฟล์
    pub fn readable(&self, text: &str) -> String {
        text.replace(&format!("{}\\", self.dir.display()), "")
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let gone = [&self.dir, &self.cwd].map(|d| removed(d));
        if gone.contains(&false) {
            for file in self.tracked.get_mut() {
                file.leave();
            }
        }
    }
}

/// ลบทั้งโฟลเดอร์ ลบไม่ได้ได้ false · ไดรฟ์ที่ถอดไปแล้วไม่ใช่ลบแล้ว
fn removed(dir: &Path) -> bool {
    // เครื่องมือที่เพิ่งถูกหยุดกับโปรแกรมกันไวรัสถือไฟล์ต่ออีกชั่วครู่
    for _ in 0..20 {
        if is_away(dir) {
            return false;
        }
        if !dir.exists() || std::fs::remove_dir_all(dir).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    false
}

#[cfg(test)]
#[path = "scratch_tests.rs"]
mod tests;
