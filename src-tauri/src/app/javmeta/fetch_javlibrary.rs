//! ตัวแกะหน้าค้นหากับหน้าข้อมูลหนังของ JavLibrary · แยกจาก fetch_html.rs 12 ธ.ค. 2569 เนื้อเดิมไม่แก้ ยกเว้นช่องนักแสดง
//! ช่องนักแสดงอ่านชื่ออื่นด้วย JavLibrary เขียนชื่ออื่นต่อท้ายชื่อนักแสดงใน `<span id="alias…">(ชื่อเก่า)</span>` เช่น Kurimiya Futaba
//! ตามด้วย Mochino Yogi กับ Shitara Yuuhi (BUGS ข้อ 395 พี่กันส่งภาพ) · ห้ามใช้ unsafe / unwrap / expect

use super::fetch_html::{
    attr_value, between, extract_anchors, norm_code, push_actress, strip_tags,
};
use super::fields::{minutes_of, rating10};
use super::{Actress, JavMeta};

/// ตำแหน่งชิ้นชื่ออื่นตัวแรก · id="alias…" แบบหน้าจริง หรือ class="alias" แบบเดิม
fn alias_at(s: &str) -> Option<usize> {
    match (s.find("id=\"alias"), s.find("class=\"alias\"")) {
        (Some(a), Some(b)) => Some(a.min(b)),
        (a, b) => a.or(b),
    }
}

/// ช่องนักแสดงของ JavLibrary คนละ `<span class="cast">` ข้างในมีชื่อหลัก (`class="star"`) กับชื่ออื่น (`class="alias"`)
/// หน้าที่ไม่มีโครงนี้ อ่านชื่อจากลิงก์ทั้งช่องแบบเดิม
pub(super) fn parse_cast(c: &str) -> Vec<Actress> {
    let mut out: Vec<Actress> = Vec::new();
    let mut rest = c;
    let mut found = false;
    while let Some(i) = rest.find("class=\"cast\"") {
        found = true;
        let after = &rest[i + 12..];
        let end = after.find("class=\"cast\"").unwrap_or(after.len());
        let one = &after[..end];
        let name = between(one, "class=\"star\"", "</span>")
            .and_then(|s| extract_anchors(s, None).into_iter().next())
            .unwrap_or_default();
        if !name.is_empty() && !out.iter().any(|a| a.name == name) {
            let mut aliases = Vec::new();
            let mut ar = one;
            // หน้าจริงเขียน <span id="alias47523">(Aoi Shino)</span> ไม่มีคลาส alias รับทั้งสองแบบ (BUGS ข้อ 584.35 · เดิมหาแค่ class="alias" ชื่อเก่าหายทุกคน)
            while let Some(j) = alias_at(ar) {
                let tail = &ar[j..];
                let Some(gt) = tail.find('>') else { break };
                let Some(close) = tail[gt + 1..].find("</span>") else {
                    break;
                };
                let al = strip_tags(&tail[gt + 1..gt + 1 + close]);
                let al = al
                    .trim_matches(|ch: char| {
                        ch == '(' || ch == ')' || ch == '（' || ch == '）' || ch.is_whitespace()
                    })
                    .to_string();
                // ซ้ำแบบต่างแค่ตัวพิมพ์ไม่เก็บ (Gemini ชุดแรก BUGS ข้อ 592)
                if !al.is_empty()
                    && !al.eq_ignore_ascii_case(&name)
                    && !aliases.iter().any(|x: &String| x.eq_ignore_ascii_case(&al))
                {
                    aliases.push(al);
                }
                ar = &tail[gt + 1 + close..];
            }
            // ชื่อมีขีดเสียงยาว Satō Shiori ยังเป็นอักษรโรมัน (Gemini ชุดแรก BUGS ข้อ 588.2)
            let latin = super::names_split::fold_macrons(&name).is_ascii();
            out.push(Actress {
                romaji: if latin { name.clone() } else { String::new() },
                kanji: if latin { String::new() } else { name.clone() },
                name,
                aliases,
                ..Default::default()
            });
        }
        rest = &after[end..];
    }
    if !found {
        for name in extract_anchors(c, None) {
            push_actress(&mut out, name);
        }
    }
    out
}

/// หาลิงก์ `?v=...` จากหน้าค้นหาของ JavLibrary (ถ้าเจอหน้าผลลัพธ์หลายคน/หลายเรื่อง)
pub fn parse_javlibrary_search(html: &str, code: &str) -> Option<String> {
    let target = norm_code(code);
    if target.is_empty() {
        return None;
    }
    let mut rest = html;
    while let Some(vi) = rest.find("href=\"./?v=") {
        let after = &rest[vi + 6..];
        let Some(q) = after.find('"') else { break };
        let path = &after[..q];
        // ตัดที่รอยต่อตัวอักษร ไม่ตัดกลางตัวญี่ปุ่นจีน (เดิมโปรแกรมหยุดทำงาน · Gemini ชี้ BUGS ข้อ 556)
        let chunk = match after.find("</a>") {
            Some(e) => &after[..e],
            None => super::fetch_html::slice_up_to(after, 600),
        };
        if let Some(id_raw) = between(chunk, "class=\"id\">", "</div>")
            && norm_code(&strip_tags(id_raw)) == target
        {
            return Some(path.trim_start_matches('.').to_string());
        }
        rest = &after[q + 1..];
    }
    None
}

/// แกะหน้าข้อมูลหนังของ JavLibrary (`https://www.javlibrary.com/en/?v=...`) เป็น `JavMeta`
pub fn parse_javlibrary_detail(
    html: &str,
    movie_id: &str,
    fallback_code: &str,
) -> Result<JavMeta, String> {
    if !html.contains("video_title") && !html.contains("video_id") {
        return Err("ไม่พบข้อมูลหนังในหน้า JavLibrary".into());
    }
    let title_raw = between(html, "id=\"video_title\"", "</h3>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let code = between(html, "id=\"video_id\"", "</tr>")
        .and_then(|s| between(s, "class=\"text\">", "</td>"))
        .map(strip_tags)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback_code.trim().to_ascii_uppercase())
        .to_ascii_uppercase();
    let title = if !code.is_empty() && title_raw.to_ascii_uppercase().starts_with(&code) {
        title_raw[code.len()..].trim().to_string()
    } else {
        title_raw
    };
    // ชื่อเรื่องมีอักษรญี่ปุ่นเข้าช่องชื่อญี่ปุ่น ไม่มีเข้าช่องชื่ออังกฤษ · หน้า /en/ เคยใส่ชื่ออังกฤษในช่องญี่ปุ่น ช่องอังกฤษว่างเสมอ
    // ตัวแบ่งชื่อติดกันจากชื่อเรื่องอังกฤษ (split_from_title) จึงใช้ข้อมูล JavLibrary ไม่ได้ (Gemini ชุดแรก BUGS ข้อ 588.2)
    let ja = title
        .chars()
        .any(|c| matches!(c, '\u{3040}'..='\u{30FF}' | '\u{4E00}'..='\u{9FFF}'));
    let (title_orig, title_en) = if ja {
        (title, String::new())
    } else {
        (String::new(), title)
    };
    // ไล่ทุกที่ที่เจอชื่อนี้ เอาแท็กแรกที่มี src · #video_jacket_img ใน <style> <script> ไม่หลอกให้ได้ปกว่าง (Gemini ชี้ BUGS ข้อ 556)
    let cover_url = html
        .match_indices("video_jacket_img")
        .find_map(|(i, _)| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "src").filter(|u| !u.is_empty())
        })
        .map(|u| {
            if u.starts_with("//") {
                format!("https:{u}")
            } else if u.starts_with('/') {
                format!("https://www.javlibrary.com{u}")
            } else {
                u
            }
        })
        .unwrap_or_default();

    let release_date = between(html, "id=\"video_date\"", "</tr>")
        .and_then(|s| between(s, "class=\"text\">", "</td>"))
        .map(|s| {
            strip_tags(s)
                .trim()
                .replace('/', "-")
                .chars()
                .take(10)
                .collect()
        })
        .unwrap_or_default();
    let director = between(html, "id=\"video_director\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let studio = between(html, "id=\"video_maker\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let label = between(html, "id=\"video_label\"", "</tr>")
        .and_then(|s| extract_anchors(s, None).into_iter().next())
        .unwrap_or_default();
    let mut tags = Vec::new();
    if let Some(g) = between(html, "id=\"video_genres\"", "</tr>") {
        for t in extract_anchors(g, None) {
            if !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
    }
    let actresses = between(html, "id=\"video_cast\"", "</tr>")
        .map(parse_cast)
        .unwrap_or_default();
    // ความยาวกับคะแนนผู้ใช้ (เต็ม 10 เช่น (7.80)) สำหรับ .nfo (AUDIT-2026-12-12 ข้อ 70)
    let runtime = between(html, "id=\"video_length\"", "</tr>")
        .and_then(|s| between(s, "class=\"text\">", "</span>"))
        .map(|s| minutes_of(&strip_tags(s)))
        .unwrap_or_default();
    let rating = between(html, "id=\"video_review\"", "</tr>")
        .and_then(|s| between(s, "class=\"score\">", "</span>"))
        .map(|s| rating10(&strip_tags(s), 10.0))
        .unwrap_or_default();

    if title_orig.is_empty() && title_en.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavLibrary ไม่สำเร็จ".into());
    }

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en,
        release_date,
        studio,
        label,
        series: String::new(),
        director,
        actresses,
        tags,
        cover_url,
        source: "JavLibrary".into(),
        updated_at: String::new(),
        runtime,
        rating,
        ..Default::default()
    })
}
