//! คลังหนังที่โปรแกรมคนละรุ่นเปิดสลับกัน (AUDIT รอบ 1 ข้อ 82 · BUGS ข้อ 1533)
//! รุ่นเก่าอ่านช่องที่มันไม่รู้จักทิ้ง พอบันทึกช่องนั้นก็หายจากไฟล์ รุ่น 0.14.9 จำเรื่องที่ออกจากชั้นได้แค่ปก ดาว และหัวใจ
//! รุ่นนี้จึงจดเรื่องที่ออกจากชั้นไว้อีกไฟล์ซึ่งรุ่นเก่าไม่แตะ เปิดมาเจอว่ารุ่นเก่าเขียนคลังไปแล้ว เอาส่วนที่หายคืน
use super::same_film::take_history;
use super::*;

/// เพิ่มเลขเมื่อเพิ่มช่องที่รุ่นก่อนหน้าไม่รู้จัก
pub(super) const VERSION: u32 = 2;

/// เรื่องที่ออกจากชั้นฉบับเต็ม อยู่ข้างไฟล์คลัง
pub(super) struct Beside {
    file: PathBuf,
    /// ที่เขียนไว้ล่าสุด ไม่เปลี่ยนไม่เขียนซ้ำ
    last: Mutex<Vec<u8>>,
}

impl Beside {
    pub fn of(library: &Path) -> Self {
        Self {
            file: library.with_file_name("library.parked.json"),
            last: Mutex::default(),
        }
    }

    pub fn read(&self) -> Vec<Movie> {
        held::json(&self.file).good().unwrap_or_default()
    }

    /// เขียนไม่ได้ไม่ทำให้บันทึกคลังล้ม ตัวคลังยังมีครบ
    pub fn write(&self, parked: &[Movie]) {
        let Ok(bytes) = serde_json::to_vec(parked) else {
            return;
        };
        let mut last = self.last.lock_or_recover();
        if *last == bytes {
            return;
        }
        match write_atomic(&self.file, &bytes, true) {
            Ok(()) => *last = bytes,
            Err(e) => crate::app::actlog::note("จดเรื่องที่ออกจากชั้นแยกไว้ไม่ได้", &e.to_string()),
        }
    }
}

/// รุ่นเก่าบันทึกคลังไปแล้ว คืนเฉพาะที่รุ่นเก่าไม่รู้จัก · ปก ดาว หัวใจใช้ของในคลัง ผู้ใช้อาจเพิ่งแก้ในรุ่นเก่า
pub(super) fn give_back(movies: &mut [Movie], parked: &mut Vec<Movie>, kept: Vec<Movie>) {
    for mut full in kept {
        if let Some(m) = movies.iter_mut().find(|m| m.id == full.id) {
            take_history(m, &full);
            if m.pairs.is_empty() {
                m.pairs = full.pairs;
            }
            if full.added > 0 && (m.added == 0 || full.added < m.added) {
                m.added = full.added;
            }
        } else if let Some(p) = parked.iter_mut().find(|p| p.id == full.id) {
            full.path = std::mem::take(&mut p.path);
            full.linked = std::mem::take(&mut p.linked);
            full.cover_pick = std::mem::take(&mut p.cover_pick);
            full.likes = std::mem::take(&mut p.likes);
            full.frames_saved = std::mem::take(&mut p.frames_saved);
            full.rating = p.rating;
            *p = full;
        } else {
            parked.push(full);
        }
    }
}

/// คลังที่รุ่นใหม่กว่านี้เขียนไว้ เก็บสำเนาก่อนรุ่นนี้เขียนทับ · คืนข้อความบอกผู้ใช้
pub(super) fn keep_newer(library: &Path, version: u32) -> String {
    let name = format!("library.newer-{version}-{}.json", now());
    let kept = match fs::copy(library, library.with_file_name(&name)) {
        Ok(_) => format!("เก็บไฟล์เดิมไว้ในโฟลเดอร์ข้อมูล ชื่อ {name}"),
        Err(e) => format!("เก็บไฟล์เดิมไว้ไม่ได้ {e} ปิดโปรแกรมแล้วคัดลอก library.json เก็บเองก่อน"),
    };
    format!("คลังนี้โปรแกรมรุ่นใหม่กว่าเขียนไว้ ข้อมูลที่รุ่นนี้ไม่รู้จักจะหายเมื่อบันทึก ควรกลับไปใช้รุ่นใหม่ {kept}")
}

#[cfg(test)]
#[path = "other_version_tests.rs"]
mod tests;
