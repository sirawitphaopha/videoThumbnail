//! ที่เก็บไฟล์ลองกับภาพของแต่ละงาน (แผน encode ชั้น 4.2) · tmp/lab/<เลขงาน> กับ previews/lab/<เลขงาน>
//! เสร็จแล้วยังอยู่ให้กดดูจนปิดห้อง · ของที่ไม่ได้ลบเพราะโปรแกรมถูกปิด กวาดตอนเปิดโปรแกรมและก่อนเริ่มงานใหม่
//! จำว่าไฟล์ไหนมาจากต้นฉบับช่วงไหน หน้าเทียบเปิดไฟล์ลองแล้วจะได้รู้ระยะกับชื่อเอง ไม่ต้องหาจากภาพ
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use crate::app::lock::LockExt;

/// ไฟล์ลองหนึ่งไฟล์
#[derive(Clone, Debug, PartialEq)]
pub struct TrialFile {
    pub path: PathBuf,
    /// ต้นฉบับที่ลอง
    pub src: String,
    /// เฟรมแรกคือวินาทีนี้ของต้นฉบับ
    pub from: f64,
    /// ชื่อที่คนอ่าน เช่น crf 18
    pub label: String,
}

static KNOWN: Mutex<Vec<TrialFile>> = Mutex::new(vec![]);

/// ไฟล์ลองทุกไฟล์ที่ยังไม่ถูกลบ
pub fn trials() -> Vec<TrialFile> {
    KNOWN.lock_or_recover().clone()
}

/// ที่เก็บของงานเลขหนึ่ง
#[derive(Clone, Debug)]
pub struct Home {
    films: PathBuf,
    pictures: PathBuf,
}

/// โฟลเดอร์รวมของทุกงาน
#[derive(Clone, Debug)]
pub struct Street {
    /// ใต้ tmp ของโปรแกรม
    pub films: PathBuf,
    /// ใต้ previews ซึ่งหน้าจอเปิดภาพได้
    pub pictures: PathBuf,
}

/// เลขงานมาจากหน้าจอ ใช้เป็นชื่อโฟลเดอร์ตรง ๆ ไม่ได้ จุดกับเครื่องหมายคั่นพาออกไปนอกโฟลเดอร์ได้
fn plain(name: &str) -> String {
    let safe = |c: char| {
        if c.is_ascii_alphanumeric() || c == '-' {
            c
        } else {
            '_'
        }
    };
    let name: String = name.chars().take(60).map(safe).collect();
    // ชื่อว่างต่อท้ายแล้วได้โฟลเดอร์รวมของทุกงาน ปิดห้องเดียวจะลบของทุกห้อง
    if name.is_empty() { "_".into() } else { name }
}

impl Street {
    fn home(&self, id: &str) -> Home {
        Home {
            films: self.films.join(plain(id)),
            pictures: self.pictures.join(plain(id)),
        }
    }

    /// ที่เก็บของงานใหม่ ว่างเปล่า · ของงานก่อนถูกลบ
    pub fn open(&self, id: &str) -> Result<Home, String> {
        self.sweep();
        let home = self.home(id);
        for dir in [&home.films, &home.pictures] {
            std::fs::create_dir_all(dir).map_err(|e| format!("สร้างที่เก็บไฟล์ลองไม่ได้ {e}"))?;
        }
        Ok(home)
    }

    /// ลบไฟล์ลองกับภาพของงานนี้
    pub fn clear(&self, id: &str) {
        self.home(id).clear();
    }

    /// ลบของทุกงาน · ห้องเปิดได้ทีละห้อง งานที่กำลังทำอยู่ถูกหยุดก่อนเสมอ (cmds.rs)
    pub fn sweep(&self) {
        for all in [&self.films, &self.pictures] {
            remove(all);
        }
        KNOWN
            .lock_or_recover()
            .retain(|o| !o.path.starts_with(&self.films));
    }
}

impl Home {
    /// ไฟล์ลองของระดับที่ n ฉากที่ scene
    pub fn film(&self, n: usize, value: &str, scene: usize) -> PathBuf {
        self.films.join(format!("{n}-{}-{scene}.mkv", plain(value)))
    }

    pub fn pictures(&self) -> &Path {
        &self.pictures
    }

    pub fn remember(&self, origin: TrialFile) {
        let mut known = KNOWN.lock_or_recover();
        known.retain(|o| o.path != origin.path);
        known.push(origin);
    }

    fn clear(&self) {
        for dir in [&self.films, &self.pictures] {
            remove(dir);
        }
        KNOWN
            .lock_or_recover()
            .retain(|o| !o.path.starts_with(&self.films));
    }
}

/// เครื่องมือที่เพิ่งถูกหยุดกับโปรแกรมกันไวรัสถือไฟล์ต่ออีกชั่วครู่ · ลบไม่ได้จริง ๆ กวาดรอบหน้า
fn remove(dir: &Path) {
    for _ in 0..20 {
        if !dir.exists() || std::fs::remove_dir_all(dir).is_ok() {
            return;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[cfg(test)]
#[path = "home_tests.rs"]
mod tests;
