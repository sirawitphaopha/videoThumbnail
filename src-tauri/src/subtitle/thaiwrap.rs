//! ตัดคำไทยในหน้าแก้ซับ (BUGS ข้อ 241.6 พี่กันสั่ง "ทำเลย" ต่อคำถาม "ใช้กับการตัดคำมในการทำซับได้ไหม")
//! thai_wrap   บรรทัดที่ยาวเกินแบ่งเป็นสองบรรทัดตรงรอยคำที่ใกล้กึ่งกลางที่สุด บรรทัดล่างยาวกว่าเล็กน้อยแบบซับทั่วไป
//! thai_check  คำไทยที่ไม่อยู่ในรายการคำ ขึ้นใต้ช่องแก้ข้อความ
//! ตัวตัดคำ kham หรือ nlpo3 ตามค่าตั้ง (ocr/thaiseg.rs) · ไม่เลือกตัวตัดคำ ตัดได้เฉพาะตรงเว้นวรรค

use crate::ocr::thaiseg::{self, ThaiEngine};
use unicode_segmentation::UnicodeSegmentation;

/// จำนวนตัวอักษรที่ตาเห็น สระบนล่างกับวรรณยุกต์รวมกับพยัญชนะเป็นตัวเดียว ที่ ได้ 1 (BUGS ข้อ 309 · ROADMAP 64.3)
/// ตรงกับหน้าจอ readChars ใน subText.ts ที่ใช้ Intl.Segmenter แบบเดียวกัน · เดิมนับทีละรหัส ซับวรรณยุกต์เยอะถูกนับว่ายาวเกินจริง
pub fn seen(s: &str) -> usize {
    s.graphemes(true).count()
}

/// แบ่งข้อความหนึ่งบรรทัดเป็นสองบรรทัด · sep ตัวขึ้นบรรทัดของชนิดซับ (\N ของ ASS หรือขึ้นบรรทัดจริง)
/// ไม่แตะบรรทัดที่สั้นกว่า max ตัว มีขึ้นบรรทัดอยู่แล้ว หรือมีแท็ก {…} <…> (ตำแหน่งตัดอาจไปตกกลางแท็ก)
pub fn wrap_one(text: &str, engine: Option<ThaiEngine>, max: usize, sep: &str) -> String {
    let n = seen(text);
    if n <= max
        || text.contains(sep)
        || text.contains('\n')
        || text.contains("\\N")
        || text.contains('{')
        || text.contains('<')
    {
        return text.into();
    }
    // ตำแหน่งที่ตัดได้ รอยคำของตัวตัดคำ และหลังช่องว่าง
    let mut cuts: Vec<usize> = engine
        .map(|e| thaiseg::boundaries(e, text))
        .unwrap_or_default();
    cuts.extend(
        text.char_indices()
            .filter(|(_, c)| c.is_whitespace())
            .map(|(i, _)| i),
    );
    cuts.sort_unstable();
    cuts.dedup();
    let mut best: Option<(usize, i64)> = None;
    for &b in &cuts {
        if b == 0 || b >= text.len() || !text.is_char_boundary(b) {
            continue;
        }
        let (a, z) = text.split_at(b);
        let (n1, n2) = (seen(a.trim_end()) as i64, seen(z.trim_start()) as i64);
        if n1 == 0 || n2 == 0 {
            continue;
        }
        // ห่างจากกึ่งกลางยิ่งน้อยยิ่งดี · บรรทัดบนยาวกว่าเสียคะแนนเพิ่มนิดหน่อย
        let score = (n2 - n1).abs() * 2 + i64::from(n1 > n2);
        if best.is_none_or(|(_, s)| score < s) {
            best = Some((b, score));
        }
    }
    match best {
        Some((b, _)) => {
            let (a, z) = text.split_at(b);
            format!("{}{sep}{}", a.trim_end(), z.trim_start())
        }
        None => text.into(),
    }
}

/// แบ่งบรรทัดยาวทีละหลายบรรทัด คืนข้อความใหม่เรียงตามที่ส่งมา · engine "kham" "nlpo3" หรือว่าง
#[tauri::command]
pub fn thai_wrap(texts: Vec<String>, engine: String, max: usize, sep: String) -> Vec<String> {
    let e = ThaiEngine::from_cfg(&engine);
    texts
        .iter()
        .map(|t| wrap_one(t, e, max.max(10), &sep))
        .collect()
}

/// คำไทยในข้อความที่ไม่อยู่ในรายการคำ ไม่ซ้ำ เรียงตามที่เจอ · ไม่เลือกตัวตัดคำคืนว่าง
#[tauri::command]
/// คำไทยที่ผู้ใช้เพิ่มไว้ (ไฟล์ th*_user.xml ทั้งคำและชื่อ) นับว่ารู้จัก (BUGS ข้อ 242.6)
pub fn thai_check(app: tauri::AppHandle, text: String, engine: String) -> Vec<String> {
    let user = crate::ocr::ocrjob::Dirs::of(&app)
        .map(|d| crate::ocr::userdict::thai_entries(&d.user.join("dict")))
        .unwrap_or_default();
    check_with(&text, &engine, &user)
}

/// ตัวตรวจจริง แยกจากคำสั่งให้เทสได้ · คำของผู้ใช้ที่อยู่ในข้อความถูกตัดออกก่อนตัดคำ
pub fn check_with(text: &str, engine: &str, user: &[String]) -> Vec<String> {
    let Some(e) = ThaiEngine::from_cfg(engine) else {
        return vec![];
    };
    if !thaiseg::has_thai(text) {
        return vec![];
    }
    let mut plain: String = strip_tags(text);
    for w in user.iter().filter(|w| !w.is_empty()) {
        plain = plain.replace(w.as_str(), " ");
    }
    thaiseg::unknown_spans(e, &plain)
}

/// ตัดแท็ก {…} กับ <…> และตัวขึ้นบรรทัด \N \n \h ออกก่อนตรวจคำ
fn strip_tags(t: &str) -> String {
    let mut out = String::new();
    let mut depth = None::<char>;
    let t = t
        .replace("\\N", " ")
        .replace("\\n", " ")
        .replace("\\h", " ");
    for c in t.chars() {
        match (depth, c) {
            (None, '{') => depth = Some('}'),
            (None, '<') => depth = Some('>'),
            (Some(end), c) if c == end => depth = None,
            (Some(_), _) => {}
            (None, c) => out.push(c),
        }
    }
    out
}

#[cfg(test)]
#[path = "thaiwrap_tests.rs"]
mod tests;
