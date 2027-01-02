//! ภาพซับที่ถอดไว้ใช้ซ้ำ ชุดละโฟลเดอร์ในโฟลเดอร์ tmp · เพดานรวม และเก็บกวาดชุดที่ไม่ได้เปิดนานสุด (BUGS ข้อ 1534)
//! หนังเปลี่ยนชื่อ ย้าย หรือใส่ปก กุญแจของชุดเปลี่ยน ถอดใหม่ทั้งชุด ของเดิมไม่มีใครใช้อีก เดิมค้างไปเรื่อย ๆ
//! กวาดตอนเปิดโปรแกรมเท่านั้น ตอนนั้นยังไม่มีหน้าไหนถือภาพอยู่ · ลบแล้วเปิดซับใหม่ถอดให้เอง
use std::path::{Path, PathBuf};
use std::time::SystemTime;

/// ชื่อโฟลเดอร์ของรุ่นที่ใช้อยู่ · ขึ้นรุ่นใหม่เมื่อวิธีถอดเปลี่ยน ชุดของรุ่นเก่าถูกลบตอนเปิดโปรแกรม
const NOW: &str = "subimg-v3-";
/// ทุกรุ่นขึ้นต้นเหมือนกัน
const ANY: &str = "subimg-";
/// รวมทุกชุดไม่เกินเท่านี้ ราวร้อยแทร็ก
const ROOM: u64 = 2 << 30;
/// รายการภาพของชุด เขียนเป็นไฟล์สุดท้าย เวลาแก้ไฟล์นี้คือครั้งล่าสุดที่เปิด
pub(super) const INDEX: &str = "index.json";

/// โฟลเดอร์ของซับหนึ่งแทร็ก
pub(super) fn folder(work: &Path, key: &str) -> PathBuf {
    work.join(format!("{NOW}{key}"))
}

/// เปิดชุดนี้อีกครั้ง เก็บไว้นานขึ้น · ตั้งเวลาไม่ได้ แค่ถูกกวาดเร็วขึ้น
pub(super) fn touch(index: &Path) {
    if let Ok(f) = std::fs::OpenOptions::new().write(true).open(index) {
        let _ = f.set_modified(SystemTime::now());
    }
}

/// ไฟล์ภาพของชุดนี้อยู่ครบตามรายการไหม · อ่านรายชื่อของโฟลเดอร์ครั้งเดียว
pub(super) fn whole(dir: &Path, items: &[super::SubImg]) -> bool {
    let files = std::fs::read_dir(dir).into_iter().flatten().flatten();
    let have: std::collections::HashSet<_> = files.map(|e| e.file_name()).collect();
    items
        .iter()
        .all(|i| i.file.file_name().is_some_and(|n| have.contains(n)))
}

fn size_of(dir: &Path) -> u64 {
    let files = std::fs::read_dir(dir).into_iter().flatten().flatten();
    files
        .filter_map(|e| e.metadata().ok())
        .filter(std::fs::Metadata::is_file)
        .map(|m| m.len())
        .sum()
}

/// ลบชุดของรุ่นเก่ากับชุดที่ถอดไม่จบ แล้วลบชุดที่ไม่ได้เปิดนานสุดจนรวมไม่เกินเพดาน · คืนจำนวนชุดที่ลบ
pub fn sweep(work: &Path) -> usize {
    sweep_to(work, ROOM)
}

fn sweep_to(work: &Path, room: u64) -> usize {
    let mut gone = 0;
    let mut drop_set = |dir: &Path| gone += usize::from(std::fs::remove_dir_all(dir).is_ok());
    let mut kept = vec![];
    for e in std::fs::read_dir(work).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        // ทางเชื่อมไปที่อื่นไม่แตะ
        if !name.starts_with(ANY) || !e.file_type().is_ok_and(|t| t.is_dir()) {
            continue;
        }
        let opened = std::fs::metadata(e.path().join(INDEX)).and_then(|m| m.modified());
        match opened {
            Ok(at) if name.starts_with(NOW) => kept.push((at, e.path())),
            _ => drop_set(&e.path()),
        }
    }
    kept.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    let mut total = 0u64;
    for (_, dir) in kept {
        total = total.saturating_add(size_of(&dir));
        if total > room {
            drop_set(&dir);
        }
    }
    gone
}

#[cfg(test)]
#[path = "picture_shelf_tests.rs"]
mod tests;
