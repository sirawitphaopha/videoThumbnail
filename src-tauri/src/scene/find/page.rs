//! ไฟล์ดัชนีของหนังหนึ่งเรื่อง ทุกบรรทัดเป็น JSON (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! บรรทัดแรกคือหัว บรรทัดที่สองคือทั้งเรื่องแบบที่ใช้เทียบ (fold.rs) ต่อจากนั้นบรรทัดละประโยค · ตอนค้นอ่านแค่สองบรรทัดแรก
//! แยกไฟล์ละเรื่อง อ่านจบเรื่องหนึ่งไม่ต้องเขียนของเรื่องอื่นใหม่ ปิดโปรแกรมกลางทางของที่อ่านแล้วอยู่ครบ · เปิดโปรแกรมอ่านแค่บรรทัดแรก
//! ไฟล์เสียหรือเป็นของรุ่นก่อนถือว่ายังไม่ได้อ่าน ไม่บอกใคร อ่านซับใหม่ได้เสมอ
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use super::fold::fold;
use super::read::{Kind, Line, Origin, Told};
use super::source::Print;
use crate::app::store::write_atomic;

/// อ่านซับหรือเทียบคำแบบใหม่ที่ได้ผลต่างจากเดิมเมื่อไหร่เพิ่มเลข ทุกเรื่องถูกอ่านใหม่
const VERSION: u32 = 1;

/// อ่านทีละเท่านี้ ทั้งเรื่องแบบที่ใช้เทียบราวหนึ่งถึงสองแสนไบต์
const CHUNK: usize = 64 << 10;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Head {
    version: u32,
    /// หนังกับซับข้างหนังตอนที่อ่าน
    pub print: Print,
    pub kind: Kind,
    pub why: String,
    pub origins: Vec<Origin>,
    /// จำนวนประโยค ใช้รู้ว่าไฟล์ขาดท้าย
    lines: usize,
}

impl Head {
    pub fn new(print: Print, told: &Told) -> Self {
        Self {
            version: VERSION,
            print,
            kind: told.kind,
            why: told.why.clone(),
            origins: told.origins.clone(),
            lines: told.lines.len(),
        }
    }

    /// อ่านไม่ได้ตอนนี้ ไม่เก็บลงดิสก์
    pub fn failed(print: Print, why: String) -> Self {
        Self::new(print, &Told::failed(why))
    }
}

pub fn save(file: &Path, head: &Head, lines: &[Line]) -> Result<(), String> {
    let failed = |why: String| format!("เก็บบทพูดไม่ได้ {why}");
    let mut all = serde_json::to_vec(head).map_err(|e| failed(e.to_string()))?;
    all.push(b'\n');
    let folded = fold(lines.iter().map(|line| line.text.as_str()));
    serde_json::to_writer(&mut all, &folded).map_err(|e| failed(e.to_string()))?;
    for line in lines {
        all.push(b'\n');
        serde_json::to_writer(&mut all, line).map_err(|e| failed(e.to_string()))?;
    }
    write_atomic(file, &all, false).map_err(|e| failed(e.to_string()))
}

/// ยังไม่เคยอ่าน ไฟล์เสีย หรือเป็นของรุ่นก่อนได้ None
pub fn head(file: &Path) -> Option<Head> {
    let mut from = BufReader::new(File::open(file).ok()?);
    let head: Head = next(&mut from)?;
    (head.version == VERSION).then_some(head)
}

/// ทั้งเรื่องแบบที่ใช้เทียบ บรรทัดละประโยค · ไฟล์เสียหรือถูกเปลี่ยนไปแล้วได้ None
pub fn folded(file: &Path, head: &Head) -> Option<String> {
    let mut from = BufReader::with_capacity(CHUNK, File::open(file).ok()?);
    let same = next::<Head>(&mut from)? == *head;
    next(&mut from).filter(|_| same)
}

fn next<T: DeserializeOwned>(from: &mut impl BufRead) -> Option<T> {
    let mut row = vec![];
    from.read_until(b'\n', &mut row).ok()?;
    serde_json::from_slice(&row).ok()
}

/// ทุกประโยคของหัวนี้ · ไฟล์เสียหรือถูกเปลี่ยนไปแล้วได้ None
pub fn lines(file: &Path, head: &Head) -> Option<Vec<Line>> {
    let all = std::fs::read_to_string(file).ok()?;
    let mut rows = all.lines();
    let same = serde_json::from_str::<Head>(rows.next()?).ok()? == *head;
    let lines: Vec<Line> = rows
        .skip(1)
        .map(serde_json::from_str)
        .collect::<Result<_, _>>()
        .ok()?;
    let known = |line: &Line| line.origin < head.origins.len();
    (same && lines.len() == head.lines && lines.iter().all(known)).then_some(lines)
}

#[cfg(test)]
#[path = "page_tests.rs"]
mod tests;
