//! ตัวแกะ HTML สำหรับแหล่งข้อมูลเสริม (JavDB และ MGStage) โดยไม่เพิ่ม crate
//! ใช้ร่วมกับ fetch.rs · ห้ามใช้ unsafe / unwrap / expect

use super::entity;
use super::fields::{minutes_of, rating10, real_date};
use super::{Actress, JavMeta};

// ตัวแกะหน้า JavLibrary แยกไป fetch_javlibrary.rs 12 ธ.ค. 2569 ตอนเพิ่มชื่ออื่นของนักแสดง (BUGS ข้อ 395 ไฟล์นี้เกิน 450 บรรทัด)
pub use super::fetch_javlibrary::{parse_javlibrary_detail, parse_javlibrary_search};
// ตัวแกะหน้า MGStage แยกไป fetch_mgstage.rs ตอนจัดบรรทัดทั้งโปรเจกต์ (BUGS ข้อ 977.1 ไฟล์นี้เกิน 450 บรรทัด)
pub use super::fetch_mgstage::parse_mgstage_detail;

/// ตัดแท็กออก `<br>` เป็นขึ้นบรรทัด
fn without_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut tag: Option<String> = None;
    for ch in s.chars() {
        match (&mut tag, ch) {
            (_, '<') => tag = Some(String::new()),
            (Some(name), '>') => {
                let name = name.trim_end_matches('/').trim_end();
                if name
                    .split_whitespace()
                    .next()
                    .is_some_and(|n| n.eq_ignore_ascii_case("br"))
                {
                    out.push('\n');
                }
                tag = None;
            }
            (Some(name), _) => name.push(ch),
            (None, '>') => {}
            (None, _) => out.push(ch),
        }
    }
    out
}

/// ข้อความบรรทัดเดียวในก้อน HTML · สองฝั่งของ `<br>` ไม่ติดกันเป็นคำเดียว (BUGS ข้อ 1534)
pub(super) fn strip_tags(s: &str) -> String {
    clean_text(&without_tags(s))
}

/// เรื่องย่อ ขึ้นบรรทัดตามที่เว็บเขียน · บรรทัดว่างตัดทิ้ง
pub(super) fn story(s: &str) -> String {
    without_tags(s)
        .split('\n')
        .map(clean_text)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

pub(super) fn clean_text(s: &str) -> String {
    let dec = entity::plain(s).replace('\u{a0}', " ");
    dec.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub(super) fn attr_value(tag_html: &str, attr: &str) -> Option<String> {
    for q in ['"', '\''] {
        let needle = format!("{attr}={q}");
        // ชื่อแอตทริบิวต์ต้องขึ้นต้นคำ src= ไม่นับที่อยู่ใน data-src= (Gemini รอบสอง BUGS ข้อ 584.239)
        for (i, _) in tag_html.match_indices(&needle) {
            let starts = tag_html[..i]
                .chars()
                .next_back()
                .is_none_or(|c| c.is_whitespace() || c == '<');
            if !starts {
                continue;
            }
            let rest = &tag_html[i + needle.len()..];
            if let Some(end) = rest.find(q) {
                return Some(clean_text(&rest[..end]));
            }
        }
    }
    None
}

/// ค่าในช่อง <span class="value"> ของ JavDB · มี span ซ้อนข้างใน (ดาวของคะแนน) ตัดถึงปิด span ตัวสุดท้ายของช่อง ไม่ใช่ตัวแรก (Gemini รอบสอง BUGS ข้อ 584.239)
pub(super) fn value_span(block: &str) -> Option<&str> {
    let start = "<span class=\"value\">";
    let i = block.find(start)? + start.len();
    // ช่องจบที่ปิด div ของแถวนั้น ไม่ลามไปแถวถัดไป
    let rest = &block[i..];
    let rest = &rest[..rest.find("</div>").unwrap_or(rest.len())];
    Some(&rest[..rest.rfind("</span>")?])
}

/// ลิงก์เต็มของที่อยู่ที่เว็บเขียนไว้ · //โฮสต์ เติม https: · /ที่อยู่ ต่อท้ายชื่อเว็บ site เช่น `https://www.javbus.com`
pub(super) fn full_url(site: &str, u: &str) -> String {
    if u.starts_with("//") {
        format!("https:{u}")
    } else if u.starts_with('/') {
        format!("{site}{u}")
    } else {
        u.to_string()
    }
}

pub(super) fn between<'a>(s: &'a str, start_pat: &str, end_pat: &str) -> Option<&'a str> {
    let i = s.find(start_pat)?;
    let rest = &s[i + start_pat.len()..];
    let j = rest.find(end_pat)?;
    Some(&rest[..j])
}

pub(super) fn extract_anchors(html: &str, only_class: Option<&str>) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = html;
    while let Some(i) = rest.find("<a ") {
        let after_a = &rest[i..];
        let Some(gt) = after_a.find('>') else { break };
        let open_tag = &after_a[..gt + 1];
        let body_start = &after_a[gt + 1..];
        let Some(close) = body_start.find("</a>") else {
            break;
        };
        let inner = &body_start[..close];
        let keep = match only_class {
            Some(cls) => open_tag.contains(cls),
            None => true,
        };
        if keep {
            let txt = strip_tags(inner);
            if !txt.is_empty() && txt != "N/A" && !out.iter().any(|x| x == &txt) {
                out.push(txt);
            }
        }
        rest = &body_start[close + 4..];
    }
    out
}

/// ข้อความในลิงก์ทุกตัวของก้อนนี้ ตัดซ้ำ
pub(super) fn anchor_texts(block: &str) -> Vec<String> {
    extract_anchors(block, None)
}

pub(super) fn norm_code(s: &str) -> String {
    s.chars()
        .filter(char::is_ascii_alphanumeric)
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

/// หาลิงก์ `/v/...` ที่ตรงกับรหัสจากหน้าค้นหาของ JavDB
pub fn parse_javdb_search(html: &str, code: &str) -> Option<String> {
    let target_exact = code.trim().to_ascii_uppercase();
    let target_norm = norm_code(&target_exact);
    if target_norm.is_empty() {
        return None;
    }
    let list_html = match html.find("movie-list") {
        Some(i) => &html[i..],
        None => html,
    };
    let mut fallback: Option<String> = None;
    let mut rest = list_html;
    while let Some(i) = rest.find("href=\"/v/") {
        let after = &rest[i + 6..];
        let Some(q) = after.find('"') else { break };
        let path = &after[..q];
        let chunk = match after.find("</a>") {
            Some(e) => &after[..e],
            None => slice_up_to(after, 1200),
        };
        if let Some(strong) = between(chunk, "<strong>", "</strong>") {
            let found = clean_text(strong).to_ascii_uppercase();
            if found == target_exact {
                return Some(path.to_string());
            }
            if fallback.is_none() && norm_code(&found) == target_norm {
                fallback = Some(path.to_string());
            }
        }
        rest = &after[q + 1..];
    }
    fallback
}

/// หน้าที่ได้ไม่ใช่หน้าของหนังเรื่องไหน
pub(super) fn not_a_film(site: &str) -> String {
    format!("ไม่มีเรื่องนี้ {site} พาไปหน้าที่ไม่ใช่หน้าของหนัง")
}

/// ชื่อนักแสดงหญิงในช่องนักแสดงของ JavDB · ลิงก์ของหญิงมีป้าย actor-female ของชายไม่มีป้าย
/// (เทียบกับหน้าจริงที่เก็บไว้ 16 หน้า BUGS ข้อ 1526) ไม่มีป้ายหญิงเลยคือเว็บบอกแต่ชื่อชาย ไม่เอามาใส่ช่องนักแสดง
fn actresses_of(cell: &str) -> Vec<String> {
    extract_anchors(cell, Some("actor-female"))
}

/// แกะหน้าข้อมูลหนังของ JavDB (`?locale=en`) เป็น `JavMeta`
pub fn parse_javdb_detail(html: &str, movie_id: &str) -> Result<JavMeta, String> {
    let detail = match html.find("video-detail") {
        Some(i) => &html[i..],
        None => return Err("ไม่พบข้อมูลหนังในหน้า JavDB".into()),
    };

    let title_orig = between(detail, "class=\"origin-title\">", "</span>")
        .or_else(|| between(detail, "class=\"current-title\">", "</strong>"))
        .map(strip_tags)
        .unwrap_or_default();

    // ปก · ไล่ทุกจุดที่มีคำ video-cover เอา src ของแท็กนั้น ถ้าแท็กนั้นไม่มี src (เช่น div column-video-cover) เอารูปตัวถัดไป
    // (BUGS ข้อ 370.7 เดิมหยุดที่จุดแรกซึ่งเป็น div ปกว่างทุกเรื่องที่ได้จาก JavDB 9 จาก 9 เรื่องในรายงาน)
    let cover_url = detail
        .match_indices("video-cover")
        .find_map(|(i, _)| {
            let start = detail[..i].rfind('<')?;
            let end = detail[i..].find('>')? + i + 1;
            attr_value(&detail[start..end], "src")
                .filter(|u| !u.is_empty())
                .or_else(|| {
                    let rest = slice_up_to(detail.get(end..).unwrap_or_default(), 800);
                    let j = rest.find("<img")?;
                    let k = rest[j..].find('>')? + j + 1;
                    attr_value(&rest[j..k], "src").filter(|u| !u.is_empty())
                })
        })
        .map(|u| full_url("https://javdb.com", &u))
        .unwrap_or_default();

    let mut code = String::new();
    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut director = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();
    let (mut runtime, mut rating) = (String::new(), String::new());

    if let Some(pi) = detail.find("movie-panel-info") {
        let panel = &detail[pi..];
        let panel_end = panel.find("</nav>").unwrap_or(panel.len());
        let mut rest = &panel[..panel_end];
        while let Some(bi) = rest.find("panel-block") {
            let after = &rest[bi + 11..];
            let next_bi = after.find("panel-block").unwrap_or(after.len());
            let block = &after[..next_bi];
            if let (Some(k_raw), Some(v_raw)) =
                (between(block, "<strong>", "</strong>"), value_span(block))
            {
                let key = strip_tags(k_raw).to_ascii_lowercase();
                if key.starts_with("id:") || key.starts_with("番號") {
                    let c = strip_tags(v_raw).to_ascii_uppercase();
                    if !c.is_empty() {
                        code = c;
                    }
                } else if key.starts_with("duration") || key.starts_with("時長") {
                    runtime = minutes_of(&strip_tags(v_raw));
                } else if key.starts_with("rating") || key.starts_with("評分") {
                    // JavDB ให้คะแนนเต็ม 5 เช่น 4.37, by 120 users (AUDIT-2026-12-12 ข้อ 70)
                    rating = rating10(&strip_tags(v_raw), 5.0);
                } else if key.starts_with("released date") || key.starts_with("日期") {
                    release_date = real_date(&strip_tags(v_raw));
                } else if key.starts_with("director") || key.starts_with("導演") {
                    director = extract_anchors(v_raw, None)
                        .into_iter()
                        .next()
                        .unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("maker") || key.starts_with("片商") {
                    studio = extract_anchors(v_raw, None)
                        .into_iter()
                        .next()
                        .unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("publisher") || key.starts_with("發行") {
                    label = extract_anchors(v_raw, None)
                        .into_iter()
                        .next()
                        .unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("series") || key.starts_with("系列") {
                    series = extract_anchors(v_raw, None)
                        .into_iter()
                        .next()
                        .unwrap_or_else(|| strip_tags(v_raw));
                } else if key.starts_with("tags") || key.starts_with("類別") {
                    for t in extract_anchors(v_raw, None) {
                        if !tags.iter().any(|x| x == &t) {
                            tags.push(t);
                        }
                    }
                } else if key.starts_with("actor") || key.starts_with("演員") {
                    for name in actresses_of(v_raw) {
                        push_actress(&mut actresses, name);
                    }
                }
            }
            rest = &after[next_bi..];
        }
    }

    // หน้าที่ไม่บอกรหัสไม่ใช่หน้าของหนัง เว็บพาไปหน้าอื่นเมื่อไม่มีเรื่องที่ขอ
    // เดิมเติมรหัสที่ขอลงไปเอง ชื่อหน้ากับป้ายของเว็บกลายเป็นชื่อหนังและปก แล้วจำไว้ถาวร (BUGS ข้อ 1526)
    if code.trim().is_empty() {
        return Err(not_a_film("JavDB"));
    }
    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavDB ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en: String::new(),
        release_date,
        studio,
        label,
        series,
        director,
        actresses,
        tags,
        cover_url,
        source: "JavDB".into(),
        updated_at: String::new(),
        runtime,
        rating,
        ..Default::default()
    })
}

/// ตัดสตริงไม่เกินจำนวนไบต์ ถอยจนถึงรอยต่อตัวอักษร ไม่ตัดกลางตัวญี่ปุ่นจีน (เดิมตัดตรงไบต์ โปรแกรมหยุดทำงาน · Gemini ชี้ BUGS ข้อ 553)
pub(crate) fn slice_up_to(s: &str, max_bytes: usize) -> &str {
    let mut end = s.len().min(max_bytes);
    while end > 0 && !s.is_char_boundary(end) {
        end -= 1;
    }
    s.get(..end).unwrap_or_default()
}

pub(super) fn push_actress(actresses: &mut Vec<Actress>, name: String) {
    if name.is_empty() || actresses.iter().any(|a| a.name == name) {
        return;
    }
    actresses.push(person(name, String::new()));
}

/// นักแสดงจากชื่อที่เว็บเขียน ใส่ช่องโรมันหรือช่องคันจิตามตัวอักษร · romaji ชื่อโรมันที่เว็บบอกแยกมา ไม่มีส่งค่าว่าง
/// ชื่อมีขีดเสียงยาว Satō Shiori ยังเป็นอักษรโรมัน ไม่ใช่คันจิ (Gemini รอบสอง BUGS ข้อ 584.239) · ทุกเว็บใช้ตัวนี้ (BUGS ข้อ 1534)
pub(super) fn person(name: String, romaji: String) -> Actress {
    let latin = super::names_split::fold_macrons(&name).is_ascii();
    let (romaji, kanji) = if latin {
        (name.clone(), String::new())
    } else {
        (romaji, name.clone())
    };
    Actress {
        name,
        romaji,
        kanji,
        ..Default::default()
    }
}
