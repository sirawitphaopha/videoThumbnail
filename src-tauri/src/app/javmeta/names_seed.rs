//! รายชื่อนักแสดงตั้งต้นจาก Javinizer (jvThumbs.csv 10,520 คน สัญญาอนุญาต MIT · src-tauri/data/javinizer-actresses.csv กับ javinizer-LICENSE.txt)
//! (AUDIT-2026-12-12 ข้อ 75 · BUGS ข้อ 469.2 พี่กันสั่ง "งั้นเอาเข้ามาเลย")
//! เดิมโปรแกรมรู้ชื่ออักษรโรมันของนักแสดงทีละคน ต้องรอดึงเรื่องที่เว็บบอกทั้งสองภาษาก่อน เรื่องที่ได้แต่ชื่อญี่ปุ่น (JavDB ค่ายที่ไม่ลง FANZA) การ์ดขึ้นแต่คันจิ
//! ตารางนี้ฝังมากับโปรแกรม ใช้เมื่อชื่อที่เรียนเองยังไม่มี (ชื่อที่เรียนจากข้อมูลจริงชนะเสมอ) เติมชื่ออักษรโรมัน ชื่อญี่ปุ่น และลิงก์รูปนักแสดง
//! ชื่อญี่ปุ่นเดียวกันที่ตารางให้อักษรโรมันต่างกัน (56 ชื่อ คนละคนที่ชื่อซ้ำ) ไม่เติม กันเติมผิดคน
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::HashMap;
use std::sync::OnceLock;

const CSV: &str = include_str!("../../../data/javinizer-actresses.csv");

/// หนึ่งคนในตาราง
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeedActress {
    pub romaji: String,
    pub kanji: String,
    pub thumb: String,
}

pub struct Seed {
    by_kanji: HashMap<String, SeedActress>,
    by_romaji: HashMap<String, SeedActress>,
}

/// แยกหนึ่งบรรทัดของ CSV ช่องในอัญประกาศมีจุลภาคได้ อัญประกาศซ้อนเขียนเป็นสองตัว
pub(crate) fn split_csv(line: &str) -> Vec<String> {
    let mut out = vec![];
    let mut cur = String::new();
    let mut quoted = false;
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        match (c, quoted) {
            ('"', true) if chars.peek() == Some(&'"') => {
                cur.push('"');
                chars.next();
            }
            ('"', _) => quoted = !quoted,
            (',', false) => out.push(std::mem::take(&mut cur)),
            _ => cur.push(c),
        }
    }
    out.push(cur);
    out
}

/// สร้างตารางจากข้อความ CSV (หัวตาราง FullName LastName FirstName JapaneseName ThumbUrl Alias)
pub(crate) fn build(csv: &str) -> Seed {
    let mut lines = csv.lines();
    let head = lines.next().map(|h| split_csv(h.trim_start_matches('\u{feff}'))).unwrap_or_default();
    let col = |name: &str| head.iter().position(|h| h == name);
    let (Some(fi), Some(ji), Some(ti)) = (col("FullName"), col("JapaneseName"), col("ThumbUrl")) else {
        return Seed { by_kanji: HashMap::new(), by_romaji: HashMap::new() };
    };
    let mut by_kanji: HashMap<String, SeedActress> = HashMap::new();
    let mut by_romaji: HashMap<String, SeedActress> = HashMap::new();
    let mut bad_kanji: Vec<String> = vec![];
    let mut bad_romaji: Vec<String> = vec![];
    for l in lines {
        let f = split_csv(l);
        let get = |i: usize| f.get(i).map(|s| s.trim().to_string()).unwrap_or_default();
        let a = SeedActress { romaji: get(fi), kanji: get(ji), thumb: get(ti) };
        if a.romaji.is_empty() || !a.romaji.is_ascii() {
            continue;
        }
        if !a.kanji.is_empty() {
            match by_kanji.get(&a.kanji) {
                Some(o) if !o.romaji.eq_ignore_ascii_case(&a.romaji) => bad_kanji.push(a.kanji.clone()),
                Some(_) => {}
                None => {
                    by_kanji.insert(a.kanji.clone(), a.clone());
                }
            }
        }
        let rk = a.romaji.to_ascii_lowercase();
        match by_romaji.get(&rk) {
            Some(o) if o.kanji != a.kanji => bad_romaji.push(rk),
            Some(_) => {}
            None => {
                by_romaji.insert(rk, a);
            }
        }
    }
    for k in bad_kanji {
        by_kanji.remove(&k);
    }
    for k in bad_romaji {
        by_romaji.remove(&k);
    }
    Seed { by_kanji, by_romaji }
}

fn seed() -> &'static Seed {
    static S: OnceLock<Seed> = OnceLock::new();
    S.get_or_init(|| build(CSV))
}

impl Seed {
    pub fn kanji(&self, k: &str) -> Option<&SeedActress> {
        self.by_kanji.get(k.trim())
    }
    pub fn romaji(&self, r: &str) -> Option<&SeedActress> {
        self.by_romaji.get(&r.trim().to_ascii_lowercase())
    }
    #[cfg(test)]
    pub fn len(&self) -> usize {
        self.by_kanji.len()
    }
}

/// หาในตารางตั้งต้นด้วยชื่อญี่ปุ่น
pub fn by_kanji(k: &str) -> Option<SeedActress> {
    seed().kanji(k).cloned()
}

/// หาในตารางตั้งต้นด้วยชื่ออักษรโรมัน (ไม่สนตัวพิมพ์ใหญ่เล็ก)
pub fn by_romaji(r: &str) -> Option<SeedActress> {
    seed().romaji(r).cloned()
}

#[cfg(test)]
#[path = "names_seed_tests.rs"]
mod tests;
