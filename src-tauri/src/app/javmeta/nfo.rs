//! อ่านและเขียนไฟล์ .nfo มาตรฐาน Kodi / Jellyfin / Javinizer ผ่านตัวอ่าน XML กลาง app/xml.rs (ROADMAP ข้อ 20.6)

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use crate::app::xml::{elements, escape};

use super::names::is_latin;
use super::{Actress, JavMeta};

/// ที่อยู่ไฟล์ .nfo ข้างไฟล์หนัง เช่น E:\Adult\SSIS-001.mkv -> E:\Adult\SSIS-001.nfo
pub fn nfo_path_for(movie_path: &Path) -> PathBuf {
    crate::app::long_path::with_tail(movie_path, ".nfo")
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
                    if is_latin(text) {
                        a.romaji = text.to_string();
                    } else {
                        a.kanji = text.to_string();
                    }
                } else if cur == "thumb" {
                    a.thumb = text.to_string();
                } else if cur == "altname" {
                    // ชื่ออื่นไม่ทับชื่อหลักที่มีแล้ว เก็บเป็นชื่ออื่นแทน (Gemini ชี้ BUGS ข้อ 565)
                    let slot = if is_latin(text) {
                        &mut a.romaji
                    } else {
                        &mut a.kanji
                    };
                    if slot.is_empty() {
                        *slot = text.to_string();
                    } else if slot != text && a.name != text && !a.aliases.iter().any(|x| x == text)
                    {
                        a.aliases.push(text.to_string());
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
                // 2021/02/18 หรือมีเวลาต่อท้าย เป็น 2021-02-18 (Gemini ชี้ BUGS ข้อ 565)
                meta.release_date = text.replace('/', "-").chars().take(10).collect();
            }
            "studio" | "maker" if meta.studio.is_empty() => meta.studio = text.to_string(),
            "label" if meta.label.is_empty() => meta.label = text.to_string(),
            "set" if meta.series.is_empty() => meta.series = text.to_string(),
            "director" if meta.director.is_empty() => meta.director = text.to_string(),
            "tag" | "genre" if !meta.tags.iter().any(|t| t == text) => {
                meta.tags.push(text.to_string())
            }
            "plot" | "outline" if meta.plot.is_empty() => meta.plot = text.to_string(),
            "runtime" if meta.runtime.is_empty() => meta.runtime = super::fields::minutes_of(text),
            "rating" if meta.rating.is_empty() && parent == "movie" => {
                meta.rating = super::fields::rating10(text, 10.0)
            }
            // ปกจาก <thumb aspect="poster"> หรือ <fanart><thumb> (ไม่ใช่รูปนักแสดง ซึ่งอยู่ใต้ <actor> ข้างบน)
            "thumb" if meta.cover_url.is_empty() && text.starts_with("http") => {
                meta.cover_url = text.to_string()
            }
            _ => {}
        }
    }

    for mut a in actors.into_values() {
        if a.name.is_empty() {
            a.name = if !a.romaji.is_empty() {
                a.romaji.clone()
            } else {
                a.kanji.clone()
            };
        }
        if !a.name.is_empty() && !meta.actresses.iter().any(|x| x.name == a.name) {
            meta.actresses.push(a);
        }
    }
    // ไฟล์ที่โปรแกรมเขียนเอง ไม่มีชื่ออังกฤษ ใส่ชื่อญี่ปุ่นใน <title> · อ่านกลับแล้วไม่ให้ชื่ออังกฤษเป็นชื่อญี่ปุ่นซ้ำ (Gemini ชี้ BUGS ข้อ 565)
    if !meta.title_orig.is_empty() && meta.title_en == meta.title_orig && !meta.title_en.is_ascii()
    {
        meta.title_en.clear();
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

/// ชื่อนักแสดงที่เขียนลง `<actor><name>` · ชื่อไฟล์รูปใน .actors ต้องตรงชื่อนี้ Kodi กับ Jellyfin จึงจับคู่ได้ (BUGS ข้อ 471.2)
pub fn nfo_name(a: &Actress) -> &str {
    if !a.name.trim().is_empty() {
        a.name.trim()
    } else if !a.romaji.trim().is_empty() {
        a.romaji.trim()
    } else {
        a.kanji.trim()
    }
}

/// แปลง JavMeta เป็นข้อความ XML มาตรฐาน Kodi / Jellyfin .nfo ครบช่องแบบ Javinizer
/// (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1 · เดิมไม่มีเรื่องย่อ ความยาว คะแนน แนว รหัสอ้างอิง ปก และรูปนักแสดง Jellyfin ขึ้นไม่ครบ)
/// ช่องที่ว่างไม่เขียน แท็กเดิมในไฟล์ชื่อเดียวกันจึงยังอยู่ (merge_nfo)
pub fn render_nfo(m: &JavMeta) -> String {
    let mut out =
        String::from("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n<movie>\n");
    out.push_str(&elem(
        "title",
        if !m.title_en.trim().is_empty() {
            &m.title_en
        } else {
            &m.title_orig
        },
    ));
    out.push_str(&elem("originaltitle", &m.title_orig));
    out.push_str(&elem("num", &m.code));
    if !m.code.trim().is_empty() {
        let _ = writeln!(
            out,
            "  <uniqueid type=\"num\" default=\"true\">{}</uniqueid>",
            escape(m.code.trim())
        );
    }
    out.push_str(&elem("premiered", &m.release_date));
    out.push_str(&elem("releasedate", &m.release_date));
    out.push_str(&elem("year", &super::fields::year_of(&m.release_date)));
    out.push_str(&elem("runtime", &m.runtime));
    out.push_str(&elem("plot", &m.plot));
    out.push_str(&elem("rating", &m.rating));
    out.push_str("  <mpaa>XXX</mpaa>\n");
    out.push_str(&elem("studio", &m.studio));
    out.push_str(&elem("label", &m.label));
    if !m.series.trim().is_empty() {
        let _ = writeln!(
            out,
            "  <set>\n    <name>{}</name>\n  </set>",
            escape(m.series.trim())
        );
    }
    out.push_str(&elem("director", &m.director));
    // Jellyfin อ่าน <genre> เป็นแนว และ <tag> เป็นแท็ก เขียนทั้งคู่แบบ Javinizer
    for t in &m.tags {
        out.push_str(&elem("genre", t));
    }
    for t in &m.tags {
        out.push_str(&elem("tag", t));
    }
    // ปกเต็มกล่องเป็นภาพแนวนอน เขียนเป็น fanart อย่างเดียว ไม่เขียน <thumb aspect="poster"> ที่ชี้ภาพแนวนอน
    // ปกตั้งให้ Jellyfin อ่านจากปกที่โปรแกรมครอปแล้วฝังใน MKV หรือไฟล์ปกข้างหนัง (BUGS ข้อ 471.7)
    if m.cover_url.trim().starts_with("http") {
        let u = escape(m.cover_url.trim());
        let _ = writeln!(out, "  <fanart>\n    <thumb>{u}</thumb>\n  </fanart>");
    }
    for a in &m.actresses {
        let name = nfo_name(a);
        if !name.is_empty() {
            out.push_str("  <actor>\n");
            let _ = writeln!(out, "    <name>{}</name>", escape(name));
            let alt = if name == a.romaji.trim() {
                a.kanji.trim()
            } else {
                a.romaji.trim()
            };
            if !alt.is_empty() && alt != name {
                let _ = writeln!(out, "    <altname>{}</altname>", escape(alt));
            }
            out.push_str("    <role>Actress</role>\n");
            if a.thumb.trim().starts_with("http") {
                let _ = writeln!(out, "    <thumb>{}</thumb>", escape(a.thumb.trim()));
            }
            out.push_str("  </actor>\n");
        }
    }
    out.push_str("</movie>\n");
    out
}

/// ชื่อที่ใช้เทียบแท็กชั้นบนสุด · uniqueid กับ thumb แยกตามชนิด (type aspect) รหัสอ้างอิงของ JavDB กับปกแนวนอนเดิมจึงไม่หาย
/// ตัวพิมพ์ไม่ต่างกัน <Title> ในไฟล์เดิมคือ <title> ไม่ต่อท้ายซ้ำ (Gemini ชี้ BUGS ข้อ 565)
fn key_of(e: &quick_xml::events::BytesStart) -> String {
    let name = e.name().as_ref().to_ascii_lowercase();
    let attr = match name.as_str() {
        "uniqueid" => "type",
        "thumb" => "aspect",
        _ => return name,
    };
    let v = e
        .attributes()
        .flatten()
        .find(|a| a.key.as_ref().eq_ignore_ascii_case(attr))
        .map(|a| a.value.to_ascii_lowercase())
        .unwrap_or_default();
    format!("{name}:{v}")
}

/// ชื่อแท็กชั้นบนสุดใน <movie> ของไฟล์ (ใช้ทั้งไฟล์ใหม่ที่โปรแกรมเขียน และไฟล์เดิม)
fn top_parts(xml: &str) -> Option<Vec<(String, String)>> {
    use quick_xml::events::Event;
    let mut r = quick_xml::Reader::from_str(xml);
    r.config_mut().check_end_names = false;
    let (mut depth, mut in_movie, mut start, mut key) = (0usize, false, 0usize, String::new());
    let mut out = vec![];
    loop {
        let before = r.buffer_position() as usize;
        match r.read_event() {
            Ok(Event::Start(e)) => {
                depth += 1;
                if depth == 1 {
                    in_movie = e.name().as_ref().eq_ignore_ascii_case("movie");
                }
                if depth == 2 && in_movie {
                    start = before;
                    key = key_of(&e);
                }
            }
            Ok(Event::Empty(e)) => {
                if depth == 1 && in_movie {
                    out.push((
                        key_of(&e),
                        xml.get(before..r.buffer_position() as usize)
                            .unwrap_or_default()
                            .to_string(),
                    ));
                }
            }
            Ok(Event::End(_)) => {
                if depth == 2 && in_movie {
                    out.push((
                        key.clone(),
                        xml.get(start..r.buffer_position() as usize)
                            .unwrap_or_default()
                            .to_string(),
                    ));
                }
                // ปิด </movie> แล้ว แท็กที่ตามมาไม่ใช่ของ <movie> (Gemini ชี้ BUGS ข้อ 565)
                if depth == 1 {
                    in_movie = false;
                }
                depth = depth.saturating_sub(1);
            }
            Ok(Event::Eof) => break,
            Err(_) => return None,
            _ => {}
        }
    }
    if out.is_empty() && !in_movie {
        None
    } else {
        Some(out)
    }
}

/// แท็กชั้นบนสุดในไฟล์เดิมที่ไฟล์ใหม่ไม่ได้เขียน เป็นข้อความดิบตามไฟล์ · ไฟล์ไม่ใช่ <movie> หรืออ่านพังคืนว่าง
/// เดิมเทียบกับรายชื่อแท็กตายตัว ช่องที่โปรแกรมไม่มีค่า (เช่น คะแนนที่ Jellyfin เขียนไว้) ถูกลบทั้งที่ไม่ได้เขียนแทน (AUDIT-2026-12-12 ข้อ 70)
pub fn foreign_parts(old: &str, fresh: &str) -> Vec<String> {
    let mine: Vec<String> = top_parts(fresh)
        .unwrap_or_default()
        .into_iter()
        .map(|(k, _)| k)
        .collect();
    top_parts(old)
        .unwrap_or_default()
        .into_iter()
        .filter(|(k, _)| !mine.contains(k))
        .map(|(_, raw)| raw)
        .collect()
}

/// ไฟล์ใหม่ที่คงแท็กที่โปรแกรมไม่ได้ดูแลจากไฟล์เดิม ต่อท้ายก่อน </movie>
/// เดิมส่งออกทับทั้งไฟล์ แท็กที่ Jellyfin หรือ Javinizer เขียนไว้หายหมด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
pub fn merge_nfo(old: &str, fresh: &str) -> String {
    let parts = foreign_parts(old, fresh);
    if parts.is_empty() {
        return fresh.to_string();
    }
    let Some(at) = fresh.rfind("</movie>") else {
        return fresh.to_string();
    };
    let mut s = fresh[..at].to_string();
    for p in parts {
        s.push_str("  ");
        s.push_str(p.trim());
        s.push('\n');
    }
    s.push_str(&fresh[at..]);
    s
}
