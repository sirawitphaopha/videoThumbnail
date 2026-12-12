//! อ่านและเขียนไฟล์ .nfo มาตรฐาน Kodi / Jellyfin / Javinizer ผ่านตัวอ่าน XML กลาง app/xml.rs (ROADMAP ข้อ 20.6)

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use crate::app::xml::{elements, escape};

use super::{Actress, JavMeta};

/// ที่อยู่ไฟล์ .nfo ข้างไฟล์หนัง เช่น E:\Adult\SSIS-001.mkv -> E:\Adult\SSIS-001.nfo
pub fn nfo_path_for(movie_path: &Path) -> PathBuf {
    movie_path.with_extension("nfo")
}

/// อ่าน XML ของไฟล์ .nfo เข้าเป็น JavMeta
pub fn parse_nfo(xml: &str, movie_id: &str) -> Result<JavMeta, String> {
    let elems = elements(xml);
    if elems.is_empty() {
        return Err("ไฟล์ .nfo ว่างหรือผิดรูปแบบ XML".into());
    }
    let mut meta = JavMeta {
        movie_id: movie_id.to_string(),
        source: "nfo".into(),
        ..Default::default()
    };
    let mut actors: BTreeMap<usize, Actress> = BTreeMap::new();

    for el in &elems {
        let cur = el.name.to_ascii_lowercase();
        let parent = el.parent().map(str::to_ascii_lowercase).unwrap_or_default();
        let text = el.text.trim();
        if text.is_empty() {
            continue;
        }
        if parent == "actor" {
            if let Some(up) = el.up {
                let a = actors.entry(up).or_default();
                if cur == "name" {
                    a.name = text.to_string();
                    if text.is_ascii() {
                        a.romaji = text.to_string();
                    } else {
                        a.kanji = text.to_string();
                    }
                } else if cur == "altname" {
                    if text.is_ascii() {
                        a.romaji = text.to_string();
                    } else {
                        a.kanji = text.to_string();
                    }
                }
            }
            continue;
        }
        if parent == "set" && cur == "name" {
            if meta.series.is_empty() {
                meta.series = text.to_string();
            }
            continue;
        }
        match cur.as_str() {
            "num" | "id" if meta.code.is_empty() => meta.code = text.to_ascii_uppercase(),
            "originaltitle" if meta.title_orig.is_empty() => meta.title_orig = text.to_string(),
            "title" if meta.title_en.is_empty() => meta.title_en = text.to_string(),
            "premiered" | "releasedate" | "release" if meta.release_date.is_empty() => {
                meta.release_date = text.to_string();
            }
            "studio" | "maker" if meta.studio.is_empty() => meta.studio = text.to_string(),
            "label" if meta.label.is_empty() => meta.label = text.to_string(),
            "set" if meta.series.is_empty() => meta.series = text.to_string(),
            "director" if meta.director.is_empty() => meta.director = text.to_string(),
            "tag" | "genre" if !meta.tags.iter().any(|t| t == text) => meta.tags.push(text.to_string()),
            _ => {}
        }
    }

    for mut a in actors.into_values() {
        if a.name.is_empty() {
            a.name = if !a.romaji.is_empty() { a.romaji.clone() } else { a.kanji.clone() };
        }
        if !a.name.is_empty() && !meta.actresses.iter().any(|x| x.name == a.name) {
            meta.actresses.push(a);
        }
    }
    if meta.title_orig.is_empty() && !meta.title_en.is_empty() {
        meta.title_orig = meta.title_en.clone();
    }
    Ok(meta)
}

fn elem(tag: &str, val: &str) -> String {
    if val.trim().is_empty() {
        return String::new();
    }
    format!("  <{tag}>{}</{tag}>\n", escape(val.trim()))
}

/// แปลง JavMeta เป็นข้อความ XML มาตรฐาน Kodi / Jellyfin .nfo
pub fn render_nfo(m: &JavMeta) -> String {
    let mut out = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<movie>\n");
    out.push_str(&elem("num", &m.code));
    out.push_str(&elem("title", if !m.title_en.is_empty() { &m.title_en } else { &m.title_orig }));
    out.push_str(&elem("originaltitle", &m.title_orig));
    out.push_str(&elem("premiered", &m.release_date));
    out.push_str(&elem("studio", &m.studio));
    out.push_str(&elem("label", &m.label));
    if !m.series.trim().is_empty() {
        out.push_str(&format!("  <set>\n    <name>{}</name>\n  </set>\n", escape(m.series.trim())));
    }
    out.push_str(&elem("director", &m.director));
    for a in &m.actresses {
        let name = if !a.name.trim().is_empty() { a.name.trim() } else if !a.romaji.trim().is_empty() { a.romaji.trim() } else { a.kanji.trim() };
        if !name.is_empty() {
            out.push_str("  <actor>\n");
            out.push_str(&format!("    <name>{}</name>\n", escape(name)));
            let alt = if name == a.romaji.trim() { a.kanji.trim() } else { a.romaji.trim() };
            if !alt.is_empty() && alt != name {
                out.push_str(&format!("    <altname>{}</altname>\n", escape(alt)));
            }
            out.push_str("  </actor>\n");
        }
    }
    for t in &m.tags {
        out.push_str(&elem("tag", t));
    }
    out.push_str("</movie>\n");
    out
}

/// แท็กชั้นบนสุดที่โปรแกรมเขียนเอง · แท็กอื่นในไฟล์เดิม (rating thumb fileinfo genre uniqueid ฯลฯ) คงไว้ตามเดิม
const OWN_TAGS: [&str; 10] = ["num", "title", "originaltitle", "premiered", "studio", "label", "set", "director", "actor", "tag"];

/// แท็กชั้นบนสุดใน <movie> ของไฟล์เดิมที่โปรแกรมไม่ได้ดูแล เป็นข้อความดิบตามไฟล์ · ไฟล์ไม่ใช่ <movie> หรืออ่านพังคืนว่าง
pub fn foreign_parts(old: &str) -> Vec<String> {
    use quick_xml::events::Event;
    let mut r = quick_xml::Reader::from_str(old);
    r.config_mut().check_end_names = false;
    let (mut depth, mut in_movie, mut start, mut keep) = (0usize, false, 0usize, false);
    let mut out = vec![];
    loop {
        let before = r.buffer_position() as usize;
        match r.read_event() {
            Ok(Event::Start(e)) => {
                let name = e.name().as_ref().to_string();
                depth += 1;
                if depth == 1 { in_movie = name == "movie"; }
                if depth == 2 && in_movie { start = before; keep = !OWN_TAGS.contains(&name.as_str()); }
            }
            Ok(Event::Empty(e)) => {
                let name = e.name().as_ref().to_string();
                if depth == 1 && in_movie && !OWN_TAGS.contains(&name.as_str()) {
                    out.push(old[before..r.buffer_position() as usize].to_string());
                }
            }
            Ok(Event::End(_)) => {
                if depth == 2 && in_movie && keep { out.push(old[start..r.buffer_position() as usize].to_string()); }
                depth = depth.saturating_sub(1);
            }
            Ok(Event::Eof) => break,
            Err(_) => return vec![],
            _ => {}
        }
    }
    out
}

/// ไฟล์ใหม่ที่คงแท็กที่โปรแกรมไม่ได้ดูแลจากไฟล์เดิม ต่อท้ายก่อน </movie>
/// เดิมส่งออกทับทั้งไฟล์ แท็กที่ Jellyfin หรือ Javinizer เขียนไว้หายหมด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
pub fn merge_nfo(old: &str, fresh: &str) -> String {
    let parts = foreign_parts(old);
    if parts.is_empty() { return fresh.to_string(); }
    let Some(at) = fresh.rfind("</movie>") else { return fresh.to_string() };
    let mut s = fresh[..at].to_string();
    for p in parts { s.push_str("  "); s.push_str(p.trim()); s.push('\n'); }
    s.push_str(&fresh[at..]);
    s
}
