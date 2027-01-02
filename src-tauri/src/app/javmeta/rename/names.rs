//! ประกอบชื่อไฟล์จากรหัสกับข้อมูลหนัง ทำความสะอาดชื่อ ตัดความยาว ป้ายฉบับกับความละเอียด · แยกจาก rename.rs ตอนจัดรูปแบบ (BUGS ข้อ 708.1)

use std::path::Path;

use crate::app::javmeta::JavMeta;

/// ตัดอักขระต้องห้ามของ Windows และจำกัดความยาวชื่อไฟล์ 150 ตัวอักษร (ใช้ตอนสร้างชื่อจากแพตเทิร์น)
pub fn sanitize_filename(raw: &str) -> String {
    cut_words(&clean_filename(raw), 150)
        .trim_end_matches([' ', '.'])
        .to_string()
}

/// ตัดข้อความไม่เกิน n ตัวอักษร ถ้าตัดกลางคำภาษาที่เว้นวรรค ถอยไปตัดตรงช่องว่างก่อนหน้า (ไม่ถอยเกินครึ่งหนึ่งของความยาว)
/// เดิมตัดตรงตัวที่ n ชื่อใหม่ได้ Yura Hana-720p กับ Natural Thi-720p (BUGS ข้อ 583.6 แคลร์ลองหน้าต่างตั้งชื่อตามรหัสบนโปรแกรมจริง) · ญี่ปุ่นไม่เว้นวรรค ตัดตรงตัวที่ n ได้
pub fn cut_words(s: &str, n: usize) -> String {
    let chars: Vec<char> = s.chars().collect();
    if chars.len() <= n {
        return s.to_string();
    }
    if n == 0 {
        return String::new();
    }
    let mid_word = chars[n] != ' '
        && chars[n - 1] != ' '
        && chars[n].is_ascii_alphanumeric()
        && chars[n - 1].is_ascii_alphanumeric();
    if mid_word
        && let Some(sp) = chars[..n].iter().rposition(|c| *c == ' ')
        && sp >= n / 2
    {
        return chars[..sp].iter().collect();
    }
    chars[..n].iter().collect()
}

/// ตัวที่ไม่กินที่บนจอ ติดมากับชื่อเรื่องจากเว็บได้ สองชื่อจะดูเหมือนกันแต่เป็นคนละไฟล์ (BUGS ข้อ 1533)
fn is_invisible(c: char) -> bool {
    matches!(c, '\u{ad}' | '\u{200b}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2060}'..='\u{2064}' | '\u{feff}')
}

/// ตัดอักขระต้องห้ามของ Windows อย่างเดียว ไม่จำกัดความยาว · ตอนกดเปลี่ยนชื่อจริงใช้ตัวนี้
/// เดิมตัด 150 ซ้ำตอนกดจริง ป้ายท้ายชื่อที่ต่อหลังตัดความยาว (-UC-1080p-cd2) หาย สองแผ่นชื่อชนกันทั้งที่หน้าตัวอย่างบอกไม่ชน (Gemini ชี้ BUGS ข้อ 525)
pub fn clean_filename(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        if matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || ch.is_control() {
            out.push(' ');
        } else if !is_invisible(ch) {
            out.push(ch);
        }
    }
    let collapsed = out.split_whitespace().collect::<Vec<_>>().join(" ");
    collapsed.trim_matches([' ', '.']).to_string()
}

/// ที่อยู่ไฟล์ทั้งเส้นยาวได้ไม่เกินนี้ (ขีดของ Windows 260 เผื่อตัวท้ายไว้) (BUGS ข้อ 374.1 Claude chat เสนอ พี่กันสั่ง "ทำตามที่เสนอ")
pub const MAX_PATH_CHARS: usize = 250;

/// ตัดชื่อไฟล์ให้ที่อยู่ทั้งเส้น (โฟลเดอร์ ชื่อ และตัวท้ายที่ยาวที่สุด เช่น .th.srt) ไม่เกิน MAX_PATH_CHARS · คืน (ชื่อ, ตัดไหม)
pub fn fit_stem(dir: &Path, stem: &str, longest_tail: usize) -> (String, bool) {
    let dir_len = dir.to_string_lossy().chars().count() + 1;
    let room = MAX_PATH_CHARS.saturating_sub(dir_len + longest_tail);
    let n = stem.chars().count();
    if n <= room {
        return (stem.to_string(), false);
    }
    // ที่เหลือไม่ถึง 8 ตัวอักษร คืนชื่อว่าง หน้าตัวอย่างบอกว่าโฟลเดอร์ซ้อนลึกเกิน · เดิมบังคับ 8 ตัว ที่อยู่ยาวเกินที่ Windows รับ เปลี่ยนชื่อพังตอนกดจริง (Gemini ชี้ BUGS ข้อ 525)
    if room < 8 {
        return (String::new(), true);
    }
    let cut = cut_words(stem, room);
    (cut.trim_end_matches([' ', '.', '-', '_']).to_string(), true)
}

/// สร้างชื่อไฟล์ใหม่ (ไม่รวมนามสกุล) จากแพตเทิร์น เช่น "{code} [{actress}] {title}"
pub fn format_pattern(pattern: &str, m: &JavMeta, name_mode: &str) -> String {
    let acts: Vec<String> = m
        .actresses
        .iter()
        .take(3)
        .map(|a| match name_mode {
            "kanji" => {
                if !a.kanji.is_empty() {
                    a.kanji.clone()
                } else {
                    a.name.clone()
                }
            }
            _ => {
                if !a.romaji.is_empty() {
                    a.romaji.clone()
                } else {
                    a.name.clone()
                }
            }
        })
        .filter(|s| !s.is_empty())
        .collect();
    let act_str = if acts.is_empty() {
        String::new()
    } else if m.actresses.len() > 3 {
        format!("{}, …", acts.join(", "))
    } else {
        acts.join(", ")
    };
    let title = if !m.title_en.is_empty() {
        &m.title_en
    } else {
        &m.title_orig
    };
    let year: String = m.release_date.chars().take(4).collect();
    let rendered = pattern
        .replace("{code}", &m.code)
        .replace("{actress}", &act_str)
        .replace("{studio}", &m.studio)
        .replace("{title}", title)
        .replace("{year}", &year)
        .replace("[]", "")
        .replace("()", "");
    sanitize_filename(&rendered)
}

/// ป้ายความละเอียดจากขนาดภาพจริง (กว้าง สูง) · 2160p ขึ้นไปเขียน 4K แบบที่วงการใช้ (BUGS ข้อ 514.1)
pub fn res_tag(w: u64, h: u64) -> String {
    match crate::media::probe::res_label(w, h).as_str() {
        "2160p" => "-4K".into(),
        l => format!("-{l}"),
    }
}

/// กว้าง สูง จากช่องวิดีโอของคลัง ("1280 × 720 H.264 …")
pub fn size_of_video(video: &str) -> Option<(u64, u64)> {
    let mut it = video.split_whitespace();
    let w = it.next()?.parse().ok()?;
    // ตัวคูณแบบยูนิโค้ดที่ probe.rs เขียน หรือตัว x ธรรมดา
    if !matches!(it.next()?, "×" | "x" | "X") {
        return None;
    }
    let h = it.next()?.parse().ok()?;
    Some((w, h))
}

/// ป้ายฉบับกับเลขแผ่นจากชื่อไฟล์เดิม · (ป้ายฉบับ เช่น -UC -U -C -leak -RM -BD แล้วตามด้วยความละเอียดจริง, เลขแผ่น เช่น -cd2)
/// ตัวท้ายรหัสพวกนี้ไม่ใช่ส่วนของรหัส ตั้งชื่อใหม่แล้วต้องไม่หาย (AUDIT-2026-12-12 ข้อ 13)
/// ความละเอียดใช้จากไฟล์จริงเท่านั้น ชื่อบอก 4K แต่ไฟล์ 720 ใส่ -720p (BUGS ข้อ 514.1 พี่กันสั่ง "ระบบจะใส่ความละเอียดหลังชื่อจากความละเอียดจริง")
/// ป้ายทุกตัวอยู่หลังชื่อ (BUGS ข้อ 512) · -RM ฉบับลดโมเสก (512) · -BD ฉบับบลูเรย์ (514.2)
pub fn edition_parts(old_name: &str, real: Option<(u64, u64)>) -> (String, String) {
    let n = crate::media::javname::parse_name(old_name);
    let has = |t: &str| n.tags.iter().any(|x| x == t);
    let mut ed = String::new();
    match (has("uncensored"), has("chinese-sub")) {
        (true, true) => ed.push_str("-UC"),
        (true, false) => ed.push_str("-U"),
        (false, true) => ed.push_str("-C"),
        _ => {}
    }
    if has("leak") {
        ed.push_str("-leak");
    }
    if has("reduced-mosaic") {
        ed.push_str("-RM");
    }
    if has("bluray") {
        ed.push_str("-BD");
    }
    if let Some((w, h)) = real {
        ed.push_str(&res_tag(w, h));
    }
    let part = n.disc.map(|d| format!("-cd{d}")).unwrap_or_default();
    (ed, part)
}

/// แทน {edition} {part} ในแพตเทิร์นด้วยค่าจากชื่อไฟล์เดิม · แพตเทิร์นที่ไม่มีตัวแทน ต่อท้ายให้ (ป้ายอยู่หลังชื่อเสมอ)
/// คนเรียกต่อท้ายหลังตัดความยาว จะได้ไม่โดนตัดทิ้ง (หนังสองแผ่นชื่อใหม่ไม่ชนกัน)
pub fn split_tail(pattern: &str, old_name: &str, real: Option<(u64, u64)>) -> (String, String) {
    let (ed, part) = edition_parts(old_name, real);
    let mut tail = String::new();
    if !pattern.contains("{edition}") {
        tail.push_str(&ed);
    }
    if !pattern.contains("{part}") {
        tail.push_str(&part);
    }
    (
        pattern.replace("{edition}", &ed).replace("{part}", &part),
        tail,
    )
}
