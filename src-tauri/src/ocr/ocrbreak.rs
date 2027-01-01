//! ตัดบรรทัดเองหลังอ่าน OCR (แผน OCR ขั้น 11 · BUGS ข้อ 143) ข้อความที่อ่านได้เกินจำนวนบรรทัดที่ตั้ง (สองบรรทัด) รวมเป็นบรรทัดเดียวแล้วหาจุดตัดใหม่
//! บทพูดสองคน (ขีดนำหน้าทั้งสองบรรทัด) กับเพลง (♪) ไม่ตัดใหม่ · ข้อความสั้นกว่า 33 ตัวรวมเป็นบรรทัดเดียว
//! จุดตัดเลือกจากความกว้างเป็นพิกเซลที่สองบรรทัดใกล้กันที่สุด แต่ละบรรทัดไม่เกิน 43 ตัว และให้บรรทัดล่างยาวกว่านิดหน่อย
//!
//! แปลจาก Utilities.AutoBreakLine AutoBreakLinePrivate CanBreak RemoveLineBreaks ReInsertHtmlTags (src/libse/Common/Utilities.cs)
//! TextSplit.cs TextSplitResult.cs DialogSplitMerge.IsDialog StringExtensions.HasSentenceEnding HtmlUtil.FixUpperTags
//! CalcAll.CountCharacters ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//!
//! ค่าตั้งต้นของ Subtitle Edit ที่ใช้ SubtitleLineMaximumLength 43 MergeLinesShorterThan 33 MaxNumberOfLines 2
//! AutoBreakDashEarly เปิด AutoBreakLineEndingEarly ปิด AutoBreakCommaBreakEarly ปิด AutoBreakUsePixelWidth เปิด
//! AutoBreakPreferBottomHeavy เปิด 5% UseNoLineBreakAfter ปิด (จึงเหลือเช็กแค่ mr. กับ dr.) DialogStyle ไม่มีผลกับการตัด
//! ความกว้างพิกเซล Subtitle Edit วัดด้วย SKFont ขนาด 12 ฟอนต์ตั้งต้นของ Skia ซึ่งบน Windows คือ Segoe UI
//! ชั้นหนังวัดด้วย GDI ฟอนต์ Segoe UI สูง 12 จุด ได้ความกว้างเป็นจำนวนเต็มต่อบรรทัด (Skia ได้ทศนิยม) จุดตัดที่สองแบบเท่ากันพอดีอาจต่างกันได้
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::collections::HashMap;

pub const MAX_LEN: usize = 43;
pub const MERGE_SHORTER: usize = 33;
pub const MAX_LINES: usize = 2;
const DASH_EARLY: bool = true;
const COMMA_EARLY: bool = false;
const PREFER_BOTTOM_PERCENT: f64 = 5.0;
const END_LINE_CHARS: &str = ".!?…؟。？！";
const COMMAS: &str = ",،，、";

// ---------------------------------------------------------------- ความกว้างพิกเซล

/// ความกว้างของข้อความแบบ TextSplitResult.GetWidth · ยาวเกิน 128 ตัวหรือวัดไม่ได้ใช้ ความยาว × 5
fn get_width(t: &str) -> f32 {
    let n = t.chars().count();
    if n > 128 {
        return (n * 5) as f32;
    }
    measure(t).unwrap_or((n * 5) as f32)
}

/// ยาวเกิน 1000 ตัวประมาณ ความยาว × 7 แบบ EstimateOrMeasure
fn estimate_or_measure(t: &str) -> f32 {
    let n = t.chars().count();
    if n > 1000 {
        (n * 7) as f32
    } else {
        get_width(t)
    }
}

#[cfg(windows)]
fn measure(t: &str) -> Option<f32> {
    use std::sync::{Mutex, OnceLock};
    use windows_sys::Win32::Foundation::SIZE;
    use windows_sys::Win32::Graphics::Gdi::{
        CreateCompatibleDC, CreateFontIndirectW, GetTextExtentPoint32W, LOGFONTW, SelectObject,
    };
    static DC: OnceLock<Mutex<usize>> = OnceLock::new();
    let dc = DC.get_or_init(|| unsafe {
        let dc = CreateCompatibleDC(std::ptr::null_mut());
        if dc.is_null() {
            return Mutex::new(0);
        }
        let mut lf: LOGFONTW = std::mem::zeroed();
        lf.lfHeight = -12;
        for (k, u) in "Segoe UI".encode_utf16().enumerate() {
            lf.lfFaceName[k] = u;
        }
        let font = CreateFontIndirectW(&lf);
        if font.is_null() {
            return Mutex::new(0);
        }
        SelectObject(dc, font);
        Mutex::new(dc as usize)
    });
    let g = dc.lock().ok()?;
    if *g == 0 {
        return None;
    }
    let w: Vec<u16> = t.encode_utf16().collect();
    if w.is_empty() {
        return Some(0.0);
    }
    let mut sz = SIZE { cx: 0, cy: 0 };
    let ok = unsafe { GetTextExtentPoint32W(*g as _, w.as_ptr(), w.len() as i32, &mut sz) };
    if ok == 0 { None } else { Some(sz.cx as f32) }
}

#[cfg(not(windows))]
fn measure(_t: &str) -> Option<f32> {
    None
}

// ---------------------------------------------------------------- AutoBreakLine

/// รวมบรรทัดเป็นบรรทัดเดียว ย้ายแท็กปิดที่หัวบรรทัดไปท้ายบรรทัดก่อน แบบ Utilities.RemoveLineBreaks
pub fn remove_line_breaks(input: &str) -> String {
    let mut s = fix_upper_tags(input);
    if !s.contains('\n') {
        return s.trim().to_string();
    }
    for (a, b) in [
        ("</i> \n<i>", "\n"),
        ("</i>\n <i>", "\n"),
        ("</i>\n<i>", "\n"),
        ("\n </i>", "</i>\n"),
        ("\n </b>", "</b>\n"),
        ("\n </u>", "</u>\n"),
        ("\n </font>", "</font>\n"),
        (" \n</i>", "</i>\n"),
        (" \n</b>", "</b>\n"),
        (" \n</u>", "</u>\n"),
        (" \n</font>", "</font>\n"),
        ("\n</i>", "</i>\n"),
        ("\n</b>", "</b>\n"),
        ("\n</u>", "</u>\n"),
        ("\n</font>", "</font>\n"),
    ] {
        s = s.replace(a, b);
    }
    while s.contains(" \n") {
        s = s.replace(" \n", "\n");
    }
    while s.contains("\n ") {
        s = s.replace("\n ", "\n");
    }
    s.replace('\n', " ").trim().to_string()
}

/// ใส่แท็กที่ถอดไว้กลับตามลำดับตัวอักษร (ไม่นับตัวขึ้นบรรทัด) แบบ Utilities.ReInsertHtmlTags
fn reinsert_html_tags(s: &str, tags: &HashMap<usize, String>) -> String {
    if tags.is_empty() {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len() + 16);
    let mut six = 0usize;
    for c in s.chars() {
        if c == '\r' || c == '\n' {
            out.push(c);
            continue;
        }
        if let Some(t) = tags.get(&six) {
            out.push_str(t);
        }
        out.push(c);
        six += 1;
    }
    for k in 0..15 {
        if let Some(t) = tags.get(&(six + k)) {
            out.push_str(t);
        }
    }
    out
}

/// บรรทัดไทยที่ตัดกลางคำ ต่อชิดกัน · ตัดตรงรอยคำเหลือไว้ให้แทนด้วยเว้นวรรคซึ่งเป็นตัวแบ่งวรรคของไทย
fn join_split_words(text: &str) -> String {
    use crate::ocr::thaiseg::{ThaiEngine, boundaries};
    let mut out = String::new();
    for line in text.split('\n').map(str::trim) {
        let thai = |c: Option<char>| c.is_some_and(|c| ('\u{e01}'..='\u{e5b}').contains(&c));
        if out.is_empty() {
            out.push_str(line);
            continue;
        }
        let last = out.rsplit([' ', '\n']).next().unwrap_or_default();
        let next = line.split(' ').next().unwrap_or_default();
        let whole = thai(last.chars().last())
            && thai(next.chars().next())
            && !boundaries(ThaiEngine::Kham, &format!("{last}{next}")).contains(&last.len());
        if !whole {
            out.push('\n');
        }
        out.push_str(line);
    }
    out
}

fn is_cjk(lang: &str) -> bool {
    matches!(lang, "zh" | "ja" | "ko")
}

/// แทนช่องว่างที่ติดกันหลายช่องด้วยช่องเดียว
fn collapse_spaces(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev = false;
    for c in s.chars() {
        if c == ' ' {
            if prev {
                continue;
            }
            prev = true;
        } else {
            prev = false;
        }
        out.push(c);
    }
    out
}

fn ends_one_of(s: &str, set: &str) -> bool {
    s.chars().last().is_some_and(|c| set.contains(c))
}

/// ตัดบรรทัดใหม่ แบบ Utilities.AutoBreakLinePrivate · ข้อความใช้ \n คั่นบรรทัด
pub fn auto_break_line_private(
    input: &str,
    max_len: usize,
    merge_shorter: usize,
    lang: &str,
    line_ending_early: bool,
) -> String {
    if input.chars().count() < 3 {
        return input.to_string();
    }
    let text = input.replace('\u{a0}', " ");
    if !(text.contains(' ') || text.contains('\n')) && !is_cjk(lang) {
        return input.to_string();
    }

    // บทพูดสองคนกับเพลงไม่ตัดใหม่
    if text.contains('\n') && (text.contains('-') || text.contains('♪')) {
        let lines = split_to_lines(&remove_unicode_control_chars(&remove_html_tags(
            &text, true,
        )));
        if lines.len() == 2 {
            let arr0 = trim_quotes_end(lines[0].trim()).trim_end().to_string();
            let n0 = arr0.chars().count();
            let ends_mark = ends_one_of(&arr0, ".?!)]♪؟");
            if lang == "ar" {
                let starts_mark = arr0.chars().next().is_some_and(|c| ".?!)]♪؟".contains(c));
                if arr0.ends_with('-')
                    && lines[1].trim_start().ends_with('-')
                    && n0 > 1
                    && (starts_mark || arr0.starts_with("--") || arr0.starts_with('–'))
                    && DASH_EARLY
                {
                    return input.to_string();
                }
            } else if arr0.starts_with('-')
                && lines[1].trim_start().starts_with('-')
                && n0 > 1
                && (ends_mark
                    || arr0.ends_with("--")
                    || arr0.ends_with('–')
                    || arr0 == "- _"
                    || arr0 == "-_")
                && DASH_EARLY
            {
                return input.to_string();
            }
            let (s0, s1) = (&lines[0], &lines[1]);
            if (s0.starts_with('♪') && s0.ends_with('♪'))
                || (s1.starts_with('♪') && s1.ends_with('♪'))
            {
                return input.to_string();
            }
            if s0.starts_with('[')
                && s0.chars().count() > 1
                && ends_mark
                && (s1.starts_with('-') || s1.starts_with('['))
            {
                return input.to_string();
            }
            if s0.starts_with('-')
                && s0.chars().count() > 1
                && ends_mark
                && (s1.starts_with('-') || s1.starts_with('['))
                && DASH_EARLY
            {
                return input.to_string();
            }
        }
        if DASH_EARLY && is_dialog(&lines, lang) && lines.len() <= MAX_LINES {
            return input.to_string();
        }
    }

    // ภาษาที่ไม่เว้นวรรคระหว่างคำ (จีน ญี่ปุ่น เกาหลี) ต่อบรรทัดชิดกัน ไม่แทรกเว้นวรรคตรงรอยต่อ (ผู้ช่วยตรวจทาน T1)
    let mut s = if is_cjk(lang) {
        remove_line_breaks(&text.split('\n').map(str::trim).collect::<Vec<_>>().join(""))
    } else if lang == "th" {
        remove_line_breaks(&join_split_words(&text))
    } else {
        remove_line_breaks(&text)
    };
    if s.contains("  ") {
        s = collapse_spaces(&s);
    }

    // ตัวเต็มความกว้างกินที่สองเท่า รวมบรรทัดเดียวได้ครึ่งของภาษาอื่น · สามบรรทัดขึ้นไปมักมีคำอ่านหรือเป็นคอลัมน์ ไม่รวม
    if is_cjk(lang) && count_characters(&s) < merge_shorter {
        let lines = number_of_lines(&text);
        if lines > MAX_LINES || (lines > 1 && count_characters(&s) * 2 >= merge_shorter) {
            return input.to_string();
        }
    }
    // ข้อความสั้นรวมเป็นบรรทัดเดียว · ถ้ามีขีดขึ้นคนที่สองหลังประโยคจบ ตัดตรงนั้น
    if count_characters(&s) < merge_shorter {
        let cs: Vec<char> = s.chars().collect();
        let last_dash = (0..cs.len().saturating_sub(1))
            .rev()
            .find(|&k| cs[k] == ' ' && cs[k + 1] == '-');
        if let Some(k) = last_dash {
            let head: String = cs[..k].iter().collect();
            if DASH_EARLY && k > 4 && has_sentence_ending(&head, lang) {
                let tail: String = cs[k + 1..].iter().collect();
                return format!("{head}\n{tail}");
            }
        }
        return s;
    }

    // ถอดแท็กออกก่อนหาจุดตัด จำตำแหน่งไว้ใส่กลับ
    let mut tags: HashMap<usize, String> = HashMap::new();
    let cs: Vec<char> = s.chars().collect();
    let mut plain = String::with_capacity(s.len());
    let mut n_plain = 0usize;
    let mut i = 0usize;
    let starts_ci = |at: usize, p: &str| -> bool {
        let pc: Vec<char> = p.chars().collect();
        at + pc.len() <= cs.len()
            && cs[at..at + pc.len()]
                .iter()
                .zip(&pc)
                .all(|(a, b)| a.to_ascii_lowercase() == *b)
    };
    while i < cs.len() {
        let c = cs[i];
        if c == '<'
            && ["<font", "</font", "<u", "</u", "<b", "</b", "<i", "</i"]
                .iter()
                .any(|p| starts_ci(i, p))
        {
            if let Some(e) = cs[i + 1..]
                .iter()
                .position(|&x| x == '>')
                .map(|p| p + i + 1)
            {
                let tag: String = cs[i..=e].iter().collect();
                tags.entry(n_plain)
                    .and_modify(|t| t.push_str(&tag))
                    .or_insert(tag);
                i = e + 1;
                continue;
            }
        } else if c == '{'
            && cs.get(i + 1) == Some(&'\\')
            && let Some(e) = cs[i..].iter().position(|&x| x == '}').map(|p| p + i)
        {
            let tag: String = cs[i..=e].iter().collect();
            tags.entry(n_plain)
                .and_modify(|t| t.push_str(&tag))
                .or_insert(tag);
            i = e + 1;
            continue;
        }
        plain.push(c);
        n_plain += 1;
        i += 1;
    }
    let mut s = match text_split(&plain, max_len, lang, line_ending_early) {
        Some(two) => two,
        // ซับญี่ปุ่นปกติไม่มีจุดกับเว้นวรรค ไม่มีที่ตัด ใช้บรรทัดเดิม ไม่ต่อเป็นบรรทัดเดียวยาว (BUGS ข้อ 1526)
        None if is_cjk(lang) => return input.to_string(),
        None => plain,
    };
    s = reinsert_html_tags(&s.replace('\n', " \n"), &tags);
    // แท็กปิดที่ตกไปหัวบรรทัดล่าง ย้ายกลับไปท้ายบรรทัดบน
    if let Some(idx) = s.find("\n</")
        && s[..idx].chars().count() > 2
        && let Some(end) = s[idx + 2..].find('>').map(|p| p + idx + 2)
    {
        let tag = s[idx + 1..=end].to_string();
        s.insert_str(idx, &tag);
        let from = idx + tag.len() + 1;
        s.replace_range(from..from + tag.len(), "");
    }
    s.replace(" \n", "\n")
        .replace("\n ", "\n")
        .trim_end()
        .to_string()
}

/// ตัดบรรทัดตามค่าตั้งต้นของ Subtitle Edit (43 ตัว รวมเมื่อสั้นกว่า 33 ตัว ไม่ตัดหลังจบประโยคก่อน)
/// งานจริงใช้ auto_break_line_max ตามค่าตั้งซับไตเติล (BUGS ข้อ 242.2) ตัวนี้เหลือให้เทสเทียบกับค่าตั้งต้นของ Subtitle Edit
#[cfg(test)]
pub fn auto_break_line(text: &str, lang: &str) -> String {
    auto_break_line_private(
        &text.replace("\r\n", "\n"),
        MAX_LEN,
        MERGE_SHORTER,
        lang,
        false,
    )
}

/// ตัดบรรทัดด้วยความยาวสูงสุดตามค่าตั้งซับไตเติล (BUGS ข้อ 242.2) · ค่าน้อยกว่า 20 ใช้ค่าตั้งต้นของ Subtitle Edit
pub fn auto_break_line_max(text: &str, lang: &str, max: usize) -> String {
    let max = if max < 20 { MAX_LEN } else { max };
    auto_break_line_private(
        &text.replace("\r\n", "\n"),
        max,
        MERGE_SHORTER.min(max),
        lang,
        false,
    )
}

/// ภาษาสองตัวจากชื่อพจนานุกรม (en_US → en) แบบ GetAutoBreakLanguage · ไม่มีพจนานุกรมคือว่าง
pub fn lang_of_dict(dict: &str) -> String {
    dict.split(['_', '-']).next().unwrap_or("").to_lowercase()
}

/// ภาษาจากตัวอักษรในข้อความ · คานะเป็นญี่ปุ่น ฮันกึลเป็นเกาหลี มีแต่คันจิเป็นจีน อักษรไทยเป็นไทย ไม่ใช่ทั้งหมดใช้ภาษาจากพจนานุกรม
/// PaddleOCR แบบหลายภาษา (อังกฤษ ญี่ปุ่น จีน) ใช้พจนานุกรม en_US ซับญี่ปุ่นเลยได้ภาษา en ตัวตัดบรรทัดรวมบรรทัดแล้วแทรกเว้นวรรค (ผู้ช่วยตรวจทาน T1)
pub fn lang_of_text(text: &str, fallback: &str) -> String {
    let has = |a: char, b: char| text.chars().any(|c| (a..=b).contains(&c));
    if has('\u{3040}', '\u{30FF}') {
        return "ja".into();
    }
    if has('\u{AC00}', '\u{D7AF}') {
        return "ko".into();
    }
    if has('\u{4E00}', '\u{9FFF}') {
        return "zh".into();
    }
    if has('\u{0E00}', '\u{0E7F}') {
        return "th".into();
    }
    fallback.to_string()
}

mod plain;
pub use plain::*;

mod balance;
use balance::*;

#[cfg(test)]
#[path = "ocrbreak_tests.rs"]
mod tests;
