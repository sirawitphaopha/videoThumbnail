//! แทนคำที่เว็บเซ็นเซอร์ไว้ในข้อมูลภาษาอังกฤษ เช่น A*****t เป็น Assault (BUGS ข้อ 470.10 พี่กันตอบ "เอา")
//! ตาราง jvUncensor.csv ของ Javinizer (สัญญาอนุญาต MIT · src-tauri/data/javinizer-uncensor.csv กับ javinizer-LICENSE.txt)
//! Javinizer ใช้กับข้อมูลภาษาอังกฤษจาก r18.dev ที่ FANZA ใส่ดอกจันแทนคำต้องห้าม ที่นี่ใช้กับทุกเรื่องที่ดึงมา
//! ช่องที่แทน ชื่อเรื่องอังกฤษ แนว เรื่องย่อ ซีรีส์ ป้ายค่าย · ชื่อเรื่องญี่ปุ่นไม่แตะ · คำยาวแทนก่อน A*****ted ไม่กลายเป็น Assaulted ผิด
//! ห้ามใช้ unsafe / unwrap / expect

use std::sync::OnceLock;

use super::JavMeta;

const CSV: &str = include_str!("../../../data/javinizer-uncensor.csv");

/// คู่คำ (คำที่ถูกเซ็นเซอร์, คำจริง) เรียงคำยาวก่อน
pub(crate) fn table(csv: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = csv
        .lines()
        .skip(1)
        .filter_map(|l| {
            let f = super::names_seed::split_csv(l.trim_end_matches('\r'));
            let from = f.first()?.to_string();
            let to = f.get(1).map(ToString::to_string).unwrap_or_default();
            if from.trim().is_empty() {
                None
            } else {
                Some((from, to))
            }
        })
        .collect();
    out.sort_by_key(|a| std::cmp::Reverse(a.0.len()));
    out
}

fn bundled() -> &'static [(String, String)] {
    static T: OnceLock<Vec<(String, String)>> = OnceLock::new();
    T.get_or_init(|| table(CSV))
}

/// แทนคำในข้อความเดียว · ข้อความไม่มีดอกจันหรือวงเล็บเหลี่ยม ข้ามเลย (ส่วนใหญ่ไม่มี)
pub(crate) fn fix_text(s: &str, t: &[(String, String)]) -> String {
    if !s.contains('*') && !s.contains('[') {
        return s.to_string();
    }
    let mut out = s.to_string();
    let mut changed = false;
    for (from, to) in t {
        if out.contains(from.as_str()) {
            out = out.replace(from.as_str(), to);
            changed = true;
        }
    }
    // ไม่ได้แทนคำ คืนตามเดิม · แทนแล้วยุบช่องว่างซ้ำทีละบรรทัด คงการขึ้นบรรทัดใหม่ของเรื่องย่อ (เดิมยุบ \n ทิ้ง ย่อหน้าพัง · Gemini ชี้ BUGS ข้อ 536)
    if !changed {
        return s.to_string();
    }
    out.split('\n')
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect::<Vec<_>>()
        .join("\n")
}

/// แทนคำในทุกช่องภาษาอังกฤษของเรื่อง
pub fn fix(m: &mut JavMeta) {
    let t = bundled();
    m.title_en = fix_text(&m.title_en, t);
    m.plot = fix_text(&m.plot, t);
    m.series = fix_text(&m.series, t);
    m.label = fix_text(&m.label, t);
    m.series_en = fix_text(&m.series_en, t);
    m.label_en = fix_text(&m.label_en, t);
    // แท็กที่ซ้ำกันหลังแทนคำตัดออก คงลำดับเดิม (Gemini ชี้ BUGS ข้อ 536)
    let mut tags: Vec<String> = vec![];
    for g in m
        .tags
        .iter()
        .map(|g| fix_text(g, t))
        .filter(|g| !g.is_empty())
    {
        if !tags.contains(&g) {
            tags.push(g);
        }
    }
    m.tags = tags;
}

#[cfg(test)]
#[path = "uncensor_tests.rs"]
mod tests;
