//! เก็บ .nfo ที่แก้ในโปรแกรมอื่นก่อนส่งออกทับ (AUDIT รอบ 1 ข้อ 113 · BUGS ข้อ 1533)
//! เดิมเก็บสำเนา .nfo.bak ครั้งแรกครั้งเดียว ส่งออกรอบสองทับแนว แท็ก และนักแสดงที่แก้ใน Jellyfin โดยไม่มีสำเนา
//! ท้ายไฟล์ที่โปรแกรมเขียนมีรหัสของเนื้อทั้งไฟล์ ไม่ตรงหรือไม่มีแปลว่าคนอื่นแก้ไปแล้ว
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

const MARK: &str = "\n<!-- medikammer ";

fn code(body: &str) -> String {
    let mut all = crate::media::probe::hex(&Sha256::digest(body));
    all.truncate(16);
    all
}

/// เนื้อไฟล์พร้อมรหัสท้ายไฟล์
pub fn sealed(xml: &str) -> String {
    let body = xml.trim_end();
    format!("{body}{MARK}{} -->\n", code(body))
}

/// โปรแกรมเขียนไว้เองและยังไม่มีใครแก้
fn ours(text: &str) -> bool {
    text.rsplit_once(MARK)
        .and_then(|(body, rest)| Some((body, rest.trim_end().strip_suffix(" -->")?)))
        .is_some_and(|(body, mark)| mark == code(body))
}

/// ที่เก็บสำเนาของไฟล์เดิมก่อนทับ · None ไม่ต้องเก็บ · ตัวแรกชื่อ .nfo.bak ตัวต่อ ๆ ไปมีเวลาในชื่อ ไม่ทับกัน
pub fn place(nfo: &Path, old: &[u8], now: i64) -> Option<PathBuf> {
    let beside = |tail: &str| crate::app::long_path::beside(nfo, tail);
    let first = beside(".bak");
    if !first.exists() {
        return Some(first);
    }
    let kept = || std::fs::read(&first).is_ok_and(|first| first == old);
    let edited = !ours(&String::from_utf8_lossy(old));
    (edited && !kept()).then(|| beside(&format!(".{now}.bak")))
}

#[cfg(test)]
#[path = "nfo_backup_tests.rs"]
mod tests;
