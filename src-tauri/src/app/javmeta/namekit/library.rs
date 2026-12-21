//! อ่านข้อมูลที่ดึงมาทั้งคลัง เว็บละไฟล์ <dir>/ข้อมูล/<เว็บ>.jsonl เรื่องละบรรทัด (BUGS ข้อ 943.5)
//! แยกจาก pipeline.rs ตอนไฟล์ยาวเกิน 450 บรรทัด

use std::collections::{HashMap, HashSet};
use std::path::Path;

/// เว็บที่อ่าน เรียงตามลำดับในสคริปต์
pub const SITES: [&str; 5] = ["FANZA", "r18.dev", "JavLibrary", "libredmm", "Jav321"];

/// นักแสดงหนึ่งคนตามที่เว็บหนึ่งเขียน
#[derive(Clone, Default, Debug)]
pub struct Actress {
    pub name: String,
    pub romaji: String,
    pub kanji: String,
    pub kana: String,
    pub aliases: Vec<String>,
}

/// ข้อมูลทั้งคลัง เว็บละตาราง รหัสเรื่องไปหารายชื่อนักแสดง
#[derive(Default)]
pub struct Library {
    pub sites: Vec<(String, HashMap<String, Vec<Actress>>)>,
}

impl Library {
    /// อ่าน <dir>/ข้อมูล/<เว็บ>.jsonl เรื่องละบรรทัด · เว็บที่ไม่มีไฟล์ข้าม
    pub fn load(dir: &Path) -> Result<Self, String> {
        let mut sites = vec![];
        for s in SITES {
            let f = dir.join("ข้อมูล").join(format!("{s}.jsonl"));
            if !f.exists() {
                continue;
            }
            let text =
                std::fs::read_to_string(&f).map_err(|e| format!("อ่าน {} ไม่ได้ {e}", f.display()))?;
            let mut map = HashMap::new();
            for line in text.lines().filter(|l| !l.trim().is_empty()) {
                let v: serde_json::Value =
                    serde_json::from_str(line).map_err(|e| format!("{s} บรรทัดเสีย {e}"))?;
                let code = str_of(&v, "code");
                let acts =
                    v.get("actresses")
                        .and_then(|a| a.as_array())
                        .map_or_else(Vec::new, |a| {
                            a.iter()
                                .map(|x| Actress {
                                    name: str_of(x, "name"),
                                    romaji: str_of(x, "romaji"),
                                    kanji: str_of(x, "kanji"),
                                    kana: str_of(x, "kana"),
                                    aliases: x
                                        .get("aliases")
                                        .and_then(|a| a.as_array())
                                        .map_or_else(Vec::new, |a| {
                                            a.iter()
                                                .filter_map(|n| n.as_str().map(str::to_string))
                                                .collect()
                                        }),
                                })
                                .collect()
                        });
                map.insert(code, acts);
            }
            sites.push((s.to_string(), map));
        }
        Ok(Self { sites })
    }

    /// รหัสเรื่องทุกเรื่องจากทุกเว็บ เรียงตามตัวอักษร
    pub fn codes(&self) -> Vec<String> {
        let mut v: Vec<String> = self
            .sites
            .iter()
            .flat_map(|(_, m)| m.keys().cloned())
            .collect::<HashSet<_>>()
            .into_iter()
            .collect();
        v.sort();
        v
    }

    pub(super) fn read(&self, code: &str, site: &str) -> Option<&Vec<Actress>> {
        self.sites
            .iter()
            .find(|(s, _)| s == site)
            .and_then(|(_, m)| m.get(code))
    }
}

fn str_of(v: &serde_json::Value, key: &str) -> String {
    v.get(key)
        .and_then(|x| x.as_str())
        .unwrap_or_default()
        .to_string()
}
