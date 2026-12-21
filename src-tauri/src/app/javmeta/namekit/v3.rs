//! ตัวแปลงชื่อรุ่น 3 (BUGS ข้อ 943.4 943.5) ตัวอ่านชื่อเหมือนรุ่น 2 ทุกอย่าง ต่างที่ต่อคลังชื่อของ Javinizer
//! ① ชื่อเต็มจากตารางเป็นคำใบ้เสริมกับตัวยืนยัน ② เดานามสกุลให้คนที่ยังแบ่งไม่ได้ จากคลังเองกับจาก Javinizer
//! ยกจาก scripts/lib/proto-720-names-jv.mjs · ทุกชื่อที่เดาได้ป้ายต้องตรวจสอบ

use std::collections::HashMap;

use super::common::{cap_words, latin_name, loose_romaji, no_space, to_hira};
use super::pipeline::Person;
use super::v2::kana_to_hepburn;

/// ตารางชื่อนักแสดงของ Javinizer (MIT · BUGS ข้อ 469.2) ชื่อเต็มนามสกุลก่อน ชื่อญี่ปุ่นเป็นคันจิหรือคานะ
#[derive(Default)]
pub struct Javinizer {
    /// ชื่อญี่ปุ่นกับฮิรางานะของมัน ไปหาชื่อเต็ม · แถวแรกที่เจอชนะ
    by: HashMap<String, String>,
    /// นามสกุลคานะจากแถวที่เขียนชื่อญี่ปุ่นเป็นคานะ
    sur_kana: HashMap<String, String>,
    /// คันจิสองตัวแรกไปหานามสกุลโรมัน เรียงตามลำดับที่เจอ ไม่ซ้ำ
    sur_kanji: HashMap<String, Vec<String>>,
}

fn is_all_kana(s: &str) -> bool {
    !s.is_empty()
        && s.chars()
            .all(|c| matches!(u32::from(c), 0x3041..=0x3096 | 0x30a1..=0x30fa | 0x30fc))
}

fn is_han(c: char) -> bool {
    matches!(u32::from(c), 0x4e00..=0x9fff) || c == '々'
}

impl Javinizer {
    /// อ่านข้อความไฟล์ src-tauri/data/javinizer-actresses.csv (ทุกช่องอยู่ในเครื่องหมายคำพูด)
    pub fn parse(csv: &str) -> Self {
        let mut t = Self::default();
        for line in csv.lines().skip(1).filter(|l| !l.is_empty()) {
            let f: Vec<String> = line
                .split("\",\"")
                .map(|x| x.strip_prefix('"').unwrap_or(x))
                .map(|x| x.strip_suffix('"').unwrap_or(x).trim().to_string())
                .collect();
            let get = |i: usize| f.get(i).cloned().unwrap_or_default();
            let (full, last, jp) = (get(0), get(1), get(3));
            if !jp.is_empty() && full.contains(' ') {
                for k in [jp.clone(), to_hira(&jp)] {
                    t.by.entry(k).or_insert_with(|| full.clone());
                }
            }
            if last.is_empty() || jp.is_empty() {
                continue;
            }
            if is_all_kana(&jp) {
                let h: Vec<char> = to_hira(&jp).chars().collect();
                for i in 3..h.len().saturating_sub(1) {
                    let head: String = h[..i].iter().collect();
                    if loose_romaji(&kana_to_hepburn(&head, "")) == loose_romaji(&last) {
                        t.sur_kana.entry(head).or_insert_with(|| last.clone());
                        break;
                    }
                }
            } else {
                let k2: Vec<char> = jp.chars().take(2).collect();
                if k2.len() == 2 && k2.iter().all(|&c| is_han(c)) {
                    let list = t.sur_kanji.entry(k2.iter().collect()).or_default();
                    if !list.contains(&last) {
                        list.push(last);
                    }
                }
            }
        }
        t
    }

    /// ชื่อเต็มที่ตรงคันจิ หรือตรงคานะ · ไม่มีคืนค่าว่าง
    pub fn name_of(&self, kanji: &str, kana: &str) -> String {
        self.by
            .get(kanji)
            .or_else(|| self.by.get(&to_hira(&no_space(kana))))
            .cloned()
            .unwrap_or_default()
    }
}

fn first_two(s: &str) -> String {
    s.chars().take(2).collect()
}

fn set_guess(p: &mut Person, h: &[char], i: usize, sur: &str, how: &str) {
    let rest: String = h[i..].iter().collect();
    p.romaji = format!(
        "{} {}",
        cap_words(&sur.to_lowercase()),
        cap_words(&kana_to_hepburn(&rest, &p.kanji))
    );
    p.how = how.to_string();
    p.split = true;
}

/// เดานามสกุลให้คนที่ยังแบ่งไม่ได้ แก้ในที่ · ลำดับ ① นามสกุลที่เรียนจากคลังเอง ② Javinizer คันจิสองตัวแรกตรง ③ Javinizer นามสกุลคานะ
pub fn guess_surnames(people: &mut [Person], jv: &Javinizer) {
    // ① นามสกุลคานะจากคนที่แบ่งได้แล้ว พร้อมคันจิสองตัวแรกของคนที่ให้ (กัน 桐山 ได้ きりや ของ 桐谷 BUGS ข้อ 943.3)
    let mut lib: HashMap<String, (String, Vec<String>)> = HashMap::new();
    for p in people.iter() {
        if !p.split || p.how == "ชื่อตัวอังกฤษ" {
            continue;
        }
        let sur = p.romaji.split(' ').next().unwrap_or_default();
        let h: Vec<char> = to_hira(&no_space(&p.kana)).chars().collect();
        for i in 2..h.len().saturating_sub(1) {
            let head: String = h[..i].iter().collect();
            if loose_romaji(&kana_to_hepburn(&head, &p.kanji)) == loose_romaji(sur) {
                // สคริปต์เดิมเขียนนามสกุลของคนล่าสุดทับ คันจิสะสมต่อ
                let e = lib.entry(head).or_default();
                sur.clone_into(&mut e.0);
                e.1.push(first_two(&p.kanji));
                break;
            }
        }
    }
    for p in people.iter_mut() {
        if p.split {
            continue;
        }
        let h: Vec<char> = to_hira(&no_space(&p.kana)).chars().collect();
        if h.len() < 4 {
            continue;
        }
        for i in (2..=h.len() - 2).rev() {
            let head: String = h[..i].iter().collect();
            let Some((sur, kanji)) = lib.get(&head) else {
                continue;
            };
            if !kanji.contains(&first_two(&p.kanji)) {
                continue;
            }
            let sur = sur.clone();
            set_guess(p, &h, i, &sur, "นามสกุลจากคลัง");
            break;
        }
    }
    for p in people.iter_mut() {
        if p.split || !latin_name(&p.kanji).is_empty() {
            continue;
        }
        let h: Vec<char> = to_hira(&no_space(&p.kana)).chars().collect();
        if h.len() < 4 {
            continue;
        }
        // ② คันจิสองตัวแรกตรงกับคนในตาราง และคานะขึ้นต้นด้วยเสียงนามสกุลของคนนั้น
        let lasts = jv
            .sur_kanji
            .get(&first_two(&p.kanji))
            .cloned()
            .unwrap_or_default();
        for last in &lasts {
            let at = (2..h.len()).find(|&i| {
                let head: String = h[..i].iter().collect();
                loose_romaji(&kana_to_hepburn(&head, &p.kanji)) == loose_romaji(last)
            });
            if let Some(i) = at {
                set_guess(p, &h, i, last, "นามสกุลจาก Javinizer คันจิตรง");
                break;
            }
        }
        if p.split {
            continue;
        }
        // ③ นามสกุลคานะยาวอย่างน้อย 3 ตัว เลือกตัวยาวสุด
        for i in (3..=h.len() - 2).rev() {
            let head: String = h[..i].iter().collect();
            if let Some(last) = jv.sur_kana.get(&head).cloned() {
                set_guess(p, &h, i, &last, "นามสกุลจาก Javinizer คานะตรง");
                break;
            }
        }
    }
}
