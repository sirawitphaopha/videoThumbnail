//! บรรทัดท้าย ๆ ที่เครื่องมือพิมพ์ ใช้บอกเหตุตอนล้มผ่าน explain_fail (ย้ายจาก anim/feed.rs BUGS ข้อ 1534)
//! งานที่ใช้ผลจากท่อหลักอย่างเดียว ต้องอ่านท่อข้อความผิดพลาดพร้อมกันด้วย ไม่งั้นท่อเต็มแล้วเครื่องมือค้าง
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read};
use std::process::ExitStatus;
use std::thread::JoinHandle;

use super::tools::{explain_fail, tool_lines};

/// เก็บเท่านี้ ไฟล์ที่เสียทั้งเรื่องพิมพ์ได้เป็นแสนบรรทัด
const TAIL: usize = 60;

/// อ่านในเธรดของตัวเองจนท่อปิด
pub fn last_words(pipe: impl Read + Send + 'static) -> JoinHandle<Vec<String>> {
    std::thread::spawn(move || {
        let mut kept: VecDeque<String> = VecDeque::with_capacity(TAIL);
        for line in BufReader::new(pipe).split(b'\n').map_while(Result::ok) {
            if kept.len() == TAIL {
                kept.pop_front();
            }
            kept.push_back(String::from_utf8_lossy(&line).into_owned());
        }
        tool_lines(&Vec::from(kept).join("\n"))
    })
}

/// เหตุที่ ffmpeg ล้มเป็นประโยคไทย จากบรรทัดที่เก็บไว้ · เรียกหลังเครื่องมือจบแล้ว
pub fn why(said: Option<JoinHandle<Vec<String>>>, status: Option<&ExitStatus>) -> String {
    let said = said.and_then(|s| s.join().ok()).unwrap_or_default();
    explain_fail("ffmpeg", &said, status).line()
}

#[cfg(test)]
#[path = "last_words_tests.rs"]
mod tests;
