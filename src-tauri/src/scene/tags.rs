//! คำที่ใช้ไปแล้วกับฉาก แท็กกับท่าแยกกัน ใช้บ่อยมาก่อน (BUGS ข้อ 1112) · สองคลังไม่ปนกัน
//! รายการตั้งต้นของคลังผู้ใหญ่อยู่ฝั่งหน้าจอ src/lib/scene/adultTags.json หน้าจอต่อท้ายเอง
use std::collections::HashMap;

use serde::Serialize;

use super::saved::Scene;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Word {
    pub name: String,
    /// กี่ฉาก
    pub used: usize,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Words {
    pub tags: Vec<Word>,
    pub poses: Vec<Word>,
}

impl Words {
    pub fn of(scenes: &[Scene], adult: bool) -> Self {
        let mut mine: Vec<&Scene> = scenes.iter().filter(|s| s.adult == adult).collect();
        // สะกดตัวใหญ่ตัวเล็กต่างกันนับรวม แสดงแบบที่พิมพ์ล่าสุด
        mine.sort_by_key(|s| std::cmp::Reverse(s.made));
        Self {
            tags: tally(mine.iter().flat_map(|s| &s.tags)),
            poses: tally(mine.iter().flat_map(|s| &s.poses)),
        }
    }
}

fn tally<'a>(words: impl Iterator<Item = &'a String>) -> Vec<Word> {
    let mut found: HashMap<String, Word> = HashMap::new();
    for word in words {
        let entry = found.entry(word.to_lowercase()).or_insert_with(|| Word {
            name: word.clone(),
            used: 0,
        });
        entry.used += 1;
    }
    let mut found: Vec<Word> = found.into_values().collect();
    found.sort_by(|a, b| b.used.cmp(&a.used).then_with(|| a.name.cmp(&b.name)));
    found
}

#[cfg(test)]
#[path = "tags_tests.rs"]
mod tests;
