//! รายชื่อนักแสดงตั้งต้นจาก Javinizer (jvThumbs.csv 10,520 คน สัญญาอนุญาต MIT · src-tauri/data/javinizer-actresses.csv กับ javinizer-LICENSE.txt)
//! (AUDIT-2026-12-12 ข้อ 75 · BUGS ข้อ 469.2 พี่กันสั่ง "งั้นเอาเข้ามาเลย")
//! เดิมโปรแกรมรู้ชื่ออักษรโรมันของนักแสดงทีละคน ต้องรอดึงเรื่องที่เว็บบอกทั้งสองภาษาก่อน เรื่องที่ได้แต่ชื่อญี่ปุ่น (JavDB ค่ายที่ไม่ลง FANZA) การ์ดขึ้นแต่คันจิ
//! ตารางนี้ฝังมากับโปรแกรม ใช้เมื่อชื่อที่เรียนเองยังไม่มี (ชื่อที่เรียนจากข้อมูลจริงชนะเสมอ) เติมชื่ออักษรโรมัน ชื่อญี่ปุ่น และลิงก์รูปนักแสดง
//! ชื่อญี่ปุ่นเดียวกันที่ตารางให้อักษรโรมันต่างกัน (56 ชื่อ คนละคนที่ชื่อซ้ำ) ไม่เติม กันเติมผิดคน
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

pub(super) const CSV: &str = include_str!("../../../data/javinizer-actresses.csv");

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

/// คีย์ชื่อญี่ปุ่น ตัดช่องว่างทุกแบบรวมวรรคเต็มความกว้าง "三上 悠亜" กับ "三上悠亜" เป็นคนเดียวกัน (Gemini ชี้ BUGS ข้อ 563)
pub(crate) fn kanji_key(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).collect()
}

/// คีย์อักษรโรมัน ยุบวรรคซ้ำ ตัวเล็ก
pub(crate) fn romaji_key(s: &str) -> String {
    s.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_lowercase()
}

/// รูปนักแสดงที่ใช้ได้ · nowprinting หรือไม่ใช่ลิงก์เว็บเป็นค่าว่าง · http เป็น https (Gemini ชี้ BUGS ข้อ 563)
pub(crate) fn clean_thumb(u: &str) -> String {
    let u = u.trim();
    if u.to_ascii_lowercase().contains("nowprinting") {
        String::new()
    } else if let Some(rest) = u.strip_prefix("http://") {
        format!("https://{rest}")
    } else if u.starts_with("https://") {
        u.to_string()
    } else {
        String::new()
    }
}

/// สร้างตารางจากข้อความ CSV (หัวตาราง FullName LastName FirstName JapaneseName ThumbUrl Alias)
pub(crate) fn build(csv: &str) -> Seed {
    let mut lines = csv.lines();
    let head = lines
        .next()
        .map(|h| split_csv(h.trim_start_matches('\u{feff}')))
        .unwrap_or_default();
    let col = |name: &str| head.iter().position(|h| h.trim() == name);
    let (Some(fi), Some(ji), Some(ti)) = (col("FullName"), col("JapaneseName"), col("ThumbUrl"))
    else {
        return Seed {
            by_kanji: HashMap::new(),
            by_romaji: HashMap::new(),
        };
    };
    let mut by_kanji: HashMap<String, SeedActress> = HashMap::new();
    let mut by_romaji: HashMap<String, SeedActress> = HashMap::new();
    let mut bad_kanji: HashSet<String> = HashSet::new();
    let mut bad_romaji: HashSet<String> = HashSet::new();
    for l in lines {
        let f = split_csv(l);
        let get = |i: usize| f.get(i).map(|s| s.trim().to_string()).unwrap_or_default();
        let a = SeedActress {
            romaji: get(fi),
            kanji: get(ji),
            thumb: clean_thumb(&get(ti)),
        };
        if a.romaji.is_empty() || !a.romaji.is_ascii() {
            continue;
        }
        // แถวซ้ำของคนเดียวกัน ตัวเดิมไม่มีรูปแต่แถวใหม่มี เติมรูปให้ (Gemini ชี้ BUGS ข้อ 563)
        let kk = kanji_key(&a.kanji);
        if !kk.is_empty() {
            match by_kanji.get_mut(&kk) {
                Some(o) if romaji_key(&o.romaji) != romaji_key(&a.romaji) => {
                    bad_kanji.insert(kk);
                }
                Some(o) => {
                    if o.thumb.is_empty() && !a.thumb.is_empty() {
                        o.thumb.clone_from(&a.thumb);
                    }
                }
                None => {
                    by_kanji.insert(kk, a.clone());
                }
            }
        }
        let rk = romaji_key(&a.romaji);
        match by_romaji.get_mut(&rk) {
            Some(o) if kanji_key(&o.kanji) != kanji_key(&a.kanji) => {
                bad_romaji.insert(rk);
            }
            Some(o) => {
                if o.thumb.is_empty() && !a.thumb.is_empty() {
                    o.thumb = a.thumb;
                }
            }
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
    Seed {
        by_kanji,
        by_romaji,
    }
}

fn seed() -> &'static Seed {
    static S: OnceLock<Seed> = OnceLock::new();
    S.get_or_init(|| build(CSV))
}

impl Seed {
    pub fn kanji(&self, k: &str) -> Option<&SeedActress> {
        self.by_kanji.get(&kanji_key(k))
    }
    pub fn romaji(&self, r: &str) -> Option<&SeedActress> {
        self.by_romaji.get(&romaji_key(r))
    }
    #[cfg(test)]
    pub fn len(&self) -> usize {
        self.by_kanji.len()
    }
}

/// นามสกุลกับชื่อต้นทุกคำในตารางตั้งต้น (ตัวเล็ก ตัดเสียงยาวแบบ loose) ใช้แบ่งชื่อที่ติดกันเมื่อไม่มีรูปของ DMM บอก (BUGS ข้อ 584.115 Asaminami)
pub fn name_parts() -> &'static (HashSet<String>, HashSet<String>) {
    static P: OnceLock<(HashSet<String>, HashSet<String>)> = OnceLock::new();
    P.get_or_init(|| {
        let (mut fam, mut giv) = (HashSet::new(), HashSet::new());
        for a in seed().by_romaji.values() {
            let w: Vec<&str> = a.romaji.split_whitespace().collect();
            if let [f, g] = w.as_slice() {
                fam.insert(super::names_split::loose(f));
                giv.insert(super::names_split::loose(g));
            }
        }
        (fam, giv)
    })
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
