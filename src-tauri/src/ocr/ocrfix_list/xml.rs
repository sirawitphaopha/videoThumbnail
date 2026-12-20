//! อ่านรายการแก้คำจากไฟล์ XML ของ Subtitle Edit (แบ่งจาก ocrfix_list.rs BUGS ข้อ 850)

use super::*;

/// ค่าของคุณสมบัติในข้อความแท็กเปิด (find="…" หรือ find='…') · ใช้ตอนแก้ไฟล์ของผู้ใช้ทีละแท็ก
/// อ่านด้วย crate quick-xml (BUGS ข้อ 313.2) เดิมหาชื่อคุณสมบัติกับเครื่องหมายคำพูดเอง
pub(super) fn attr(tag: &str, name: &str) -> Option<String> {
    crate::app::xml::elements(&format!("<{tag}/>"))
        .first()?
        .attr(name)
}

/// แท็กลูกทุกตัวของหมวดชื่อนี้ (ทุกหมวดชื่อซ้ำ) ตามลำดับในไฟล์ · อ่านด้วย crate quick-xml (BUGS ข้อ 313.2)
pub(super) fn section_items(doc: &str, section: &str) -> Vec<crate::app::xml::Elem> {
    crate::app::xml::elements(doc)
        .into_iter()
        .filter(|e| e.parent() == Some(section))
        .collect()
}

pub(super) fn has_section(doc: &str, section: &str) -> bool {
    doc.contains(&format!("<{section}>")) || doc.contains(&format!("<{section} "))
}

/// รายการคู่ from to ไม่ซ้ำคีย์ ตามลำดับในไฟล์ · from กับ to ต้องต่างกัน · ตาม LoadReplaceList
/// เอาแท็กที่ from ตรงกับคำนี้ออกจากหมวดในไฟล์ของผู้ใช้ (ก่อนใส่คู่ใหม่ของคำเดียวกัน)
pub(super) fn remove_items(doc: &mut String, section: &str, from: &str) {
    let (open, close) = (format!("<{section}>"), format!("</{section}>"));
    let mut from_at = 0;
    while let Some(a) = doc[from_at..].find(&open).map(|x| x + from_at + open.len()) {
        let Some(end) = doc[a..].find(&close).map(|x| x + a) else {
            break;
        };
        let mut i = a;
        let mut stop = end;
        while let Some(lt) = doc[i..stop].find('<').map(|x| x + i) {
            let Some(gt) = doc[lt..stop].find('>').map(|x| x + lt) else {
                break;
            };
            let tag = doc[lt + 1..gt].trim_end_matches('/').to_string();
            if !tag.starts_with('/') && attr(&tag, "from").as_deref() == Some(from) {
                doc.replace_range(lt..=gt, "");
                stop -= gt + 1 - lt;
                i = lt;
            } else {
                i = gt + 1;
            }
        }
        from_at = stop + close.len();
    }
}

pub(super) fn load_pairs(doc: &str, section: &str, unique_key: bool) -> Vec<(String, String)> {
    let mut v: Vec<(String, String)> = vec![];
    if !has_section(doc, section) {
        return v;
    }
    for t in section_items(doc, section) {
        let (Some(f), Some(to)) = (t.attr("from"), t.attr("to")) else {
            continue;
        };
        if f == to {
            continue;
        }
        let dup = if unique_key {
            v.iter().any(|p| p.0 == f)
        } else {
            v.iter().any(|p| p.0 == f && p.1 == to)
        };
        if !dup {
            v.push((f, to));
        }
    }
    v
}

/// แปลงแม่แบบการแทนแบบ .NET ($1 ตามด้วยอักษร) เป็นแบบ fancy-regex (${1})
pub fn net_replacement(r: &str) -> String {
    let c: Vec<char> = r.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < c.len() {
        if c[i] == '$' && i + 1 < c.len() {
            if c[i + 1] == '$' {
                out.push_str("$$");
                i += 2;
                continue;
            }
            if c[i + 1].is_ascii_digit() {
                let mut j = i + 1;
                while j < c.len() && c[j].is_ascii_digit() {
                    j += 1;
                }
                out.push_str("${");
                out.extend(&c[i + 1..j]);
                out.push('}');
                i = j;
                continue;
            }
            if c[i + 1] == '{'
                && let Some(e) = (i..c.len()).find(|&k| c[k] == '}')
            {
                out.extend(&c[i..=e]);
                i = e + 1;
                continue;
            }
        }
        out.push(c[i]);
        i += 1;
    }
    out
}

/// นิพจน์ที่ใช้ได้ (คอมไพล์ผ่าน) · ตาม RegexUtils.IsValidRegex
pub(super) fn valid_regex(p: &str) -> bool {
    Regex::new(p).is_ok()
}

pub(super) fn load_regex_list(doc: &str, section: &str) -> Vec<(String, String)> {
    let mut v: Vec<(String, String)> = vec![];
    if !has_section(doc, section) {
        return v;
    }
    for t in section_items(doc, section) {
        let (Some(f), Some(r)) = (t.attr("find"), t.attr("replaceWith")) else {
            continue;
        };
        if f.is_empty() || !valid_regex(&f) {
            continue;
        }
        if !v.iter().any(|p| p.0 == f) {
            v.push((f, r));
        }
    }
    v
}
