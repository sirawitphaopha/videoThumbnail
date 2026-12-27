//! ซับที่ขึ้นเฉพาะตอนพูดภาษาอื่น (forced) ซึ่งไฟล์ไม่ได้ติดป้ายไว้ (แผน encode ชั้น 5.5 · BUGS ข้อ 1175 · รายงานข้อ 7.6.5)
//! เป็นข้อเสนอเท่านั้น โปรแกรมไม่ติดป้ายเอง ซับป้ายร้านกับเพลงก็สั้นเหมือนกัน คนดูเท่านั้นที่รู้
//! ดูสองทาง ชื่อแทร็กบอกเอง หรือมีบรรทัดน้อยกว่าแทร็กเต็มของภาษาและชนิดเดียวกันมาก · จำนวนมาจากป้ายสถิติใน MKV ไม่ต้องอ่านทั้งไฟล์
use super::source::SubTrack;
use crate::vencode::text::count_text;

/// แทร็กเต็มของหนังหนึ่งเรื่องมีหลายร้อยบรรทัด ต่ำกว่านี้เทียบแล้วไม่มีความหมาย
const WHOLE: u64 = 200;
/// น้อยกว่าหนึ่งในสี่ของแทร็กเต็ม
const PART: u64 = 4;

/// คำในชื่อแทร็กที่คนทำไฟล์ใช้ · ไม่นับ signs เพราะแทร็กป้ายกับเพลงของอนิเมะเป็นคนละอย่าง
fn named(title: &str) -> bool {
    let title = title.to_lowercase();
    ["forced", "foreign", "บังคับ"]
        .iter()
        .any(|w| title.contains(w))
}

/// แทร็กที่น่าจะเป็น forced แต่ไม่มีป้าย พร้อมเหตุผลให้คนอ่าน
pub fn likely(subs: &[SubTrack]) -> Vec<(u64, String)> {
    let full = |s: &SubTrack| {
        let same = subs
            .iter()
            .filter(|o| o.tag.lang == s.tag.lang && o.codec == s.codec);
        same.filter_map(|o| o.lines).max()
    };
    let why = |s: &SubTrack| {
        if named(&s.tag.title) {
            return Some("ชื่อแทร็กบอกว่าเป็น forced".to_string());
        }
        let (lines, full) = (s.lines?, full(s)?);
        let few = lines > 0 && full >= WHOLE && lines < full / PART;
        few.then(|| {
            format!(
                "มีแค่ {} บรรทัด ขณะที่แทร็กเต็มภาษาเดียวกันมี {} บรรทัด",
                count_text(lines),
                count_text(full)
            )
        })
    };
    subs.iter()
        .filter(|s| !s.forced)
        .filter_map(|s| Some((s.stream, why(s)?)))
        .collect()
}

#[cfg(test)]
#[path = "forced_tests.rs"]
mod tests;
