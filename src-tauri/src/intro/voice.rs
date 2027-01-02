//! ลายเสียงของตอนหนึ่ง ไว้บอกว่าไฟล์ในชื่อเดิมยังเป็นตอนเดิมไหม (AUDIT รอบ 3 ข้อ 93 · BUGS ข้อ 1533)
//! ใช้ก้อนเสียงกลางเรื่องตามที่อยู่ในไฟล์ ไม่ถอดเสียง · ฝังปก แก้ป้าย หรือห่อใหม่ ก้อนเสียงยังเหมือนเดิม เพลงเปิดเหมือนกันทุกตอนจึงไม่ดูตรงนั้น
use std::collections::HashSet;
use std::path::Path;
use std::time::Duration;

use crate::app::tools::{run_tool_timeout, tool_succeeded, words};

/// ก้อนที่ไม่ซ้ำกันน้อยกว่านี้คือเสียงเงียบ เหมือนกันได้ทุกตอน ตัดสินไม่ได้
const ENOUGH: usize = 8;
/// เก็บเท่านี้ก็พอเทียบ
const MOST: usize = 48;

/// None อ่านไฟล์ไม่ได้ · ว่างคือไม่มีเสียงหรือกลางเรื่องเงียบ
pub fn of(tools: &Path, film: &Path, long: f64, patience: Duration) -> Option<Vec<String>> {
    let line = format!(
        "-v error -select_streams a:0 -read_intervals {:.3}%+3 -show_data_hash md5 -show_entries packet=data_hash -of csv=p=0",
        long / 2.0
    );
    let mut args = words(&line);
    args.push(film.into());
    let out = run_tool_timeout(tools, "ffprobe", &args, patience).ok()?;
    if !tool_succeeded("ffprobe", &out.status) {
        return None;
    }
    let said = String::from_utf8_lossy(&out.stdout);
    let mut seen = HashSet::new();
    let codes = said.lines().filter_map(|l| l.trim().strip_prefix("MD5:"));
    let short = codes.map(|code| code.chars().take(12).collect::<String>());
    Some(
        short
            .filter(|c| seen.insert(c.clone()))
            .take(MOST)
            .collect(),
    )
}

/// ลายนี้ใช้บอกตอนได้ไหม
pub fn told(voice: &[String]) -> bool {
    voice.len() >= ENOUGH
}

/// เปิดอ่านคนละรอบได้ต้นช่วงเหลื่อมกันได้ จึงดูว่าตรงกันเกินครึ่ง
pub fn same(a: &[String], b: &[String]) -> bool {
    let has: HashSet<&String> = a.iter().collect();
    let both = b.iter().filter(|code| has.contains(code)).count();
    both * 2 > a.len().min(b.len())
}

#[cfg(test)]
#[path = "voice_tests.rs"]
mod tests;
