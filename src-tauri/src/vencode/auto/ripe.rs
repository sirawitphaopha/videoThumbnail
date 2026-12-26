//! ไฟล์ในโฟลเดอร์ที่เฝ้า ใส่คิวได้หรือยัง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171) · ตัวตัดสินล้วน ไม่แตะดิสก์ ตัวเดินอยู่ watch.rs
use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

/// ขนาดกับเวลาแก้ต้องไม่เปลี่ยนนานเท่านี้
pub const QUIET: Duration = Duration::from_secs(10);

/// ไฟล์หนึ่งไฟล์ตอนที่ดู
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Shape {
    pub size: u64,
    pub time: i64,
}

/// เปิดอ่านได้และไม่มีใครเขียนอยู่ ถามดิสก์จริง จึงถามเฉพาะไฟล์ที่นิ่งแล้ว
type Free<'a> = &'a dyn Fn(&str) -> bool;

/// ไฟล์ที่เห็นแล้วแต่ยังไม่นิ่ง · จำในแรมอย่างเดียว ปิดเปิดโปรแกรมแล้วเริ่มนับใหม่
#[derive(Default)]
pub struct Waiting(HashMap<String, (Shape, Instant)>);

impl Waiting {
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// files คือไฟล์หนังทั้งหมดในโฟลเดอร์ตอนนี้ คืนไฟล์ที่ใส่คิวได้ตามลำดับเดิม
    pub fn ripe(
        &mut self,
        files: &[(String, Shape)],
        seen: &HashSet<String>,
        now: Instant,
        free: Free,
    ) -> Vec<(String, Shape)> {
        let here: HashSet<&str> = files.iter().map(|(f, _)| f.as_str()).collect();
        self.0.retain(|f, _| here.contains(f.as_str()));
        let mut out = vec![];
        for (file, shape) in files {
            if seen.contains(&mark(file, *shape)) {
                self.0.remove(file);
                continue;
            }
            let kept = self.0.entry(file.clone()).or_insert((*shape, now));
            if kept.0 != *shape {
                *kept = (*shape, now);
            }
            // ไฟล์ว่างคือที่จองไว้ก่อนคัดลอก
            let still = shape.size > 0 && now.duration_since(kept.1) >= QUIET;
            if still && free(file) {
                self.0.remove(file);
                out.push((file.clone(), *shape));
            }
        }
        out
    }
}

/// ไฟล์เดิมที่ถูกแทนด้วยไฟล์ใหม่ชื่อเดียวกันนับเป็นไฟล์ใหม่
pub fn mark(file: &str, shape: Shape) -> String {
    format!("{}|{}|{}", file.to_lowercase(), shape.size, shape.time)
}

/// ที่อยู่กับรูปร่างที่จดไว้ใน mark · ชื่อไฟล์ของ Windows มีขีดตั้งไม่ได้
pub fn parts(mark: &str) -> (&str, &str) {
    mark.split_once('|').unwrap_or((mark, ""))
}

#[cfg(test)]
#[path = "ripe_tests.rs"]
mod tests;
