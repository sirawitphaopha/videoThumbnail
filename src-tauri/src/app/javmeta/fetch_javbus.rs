//! ตัวแกะหน้าข้อมูลหนังของ JavBus · แยกจาก fetch_html.rs 12 ธ.ค. 2569 ไฟล์นั้นเกิน 450 บรรทัดตอนเติมช่องความยาว (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1)
//! เนื้อเดิมไม่แก้ นอกจากอ่านช่องความยาว · ห้ามใช้ unsafe / unwrap / expect

use super::JavMeta;
use super::fetch_html::{
    attr_value, between, extract_anchors, not_a_film, push_actress, strip_tags,
};
use super::fields::{minutes_of, without_code};

/// แกะหน้าข้อมูลหนังของ JavBus (`https://www.javbus.com/{CODE}`) เป็น `JavMeta`
pub fn parse_javbus_detail(html: &str, movie_id: &str) -> Result<JavMeta, String> {
    let title_raw = between(html, "<h3>", "</h3>")
        .map(strip_tags)
        .unwrap_or_default();
    let mut code = String::new();

    let cover_url = html
        .find("bigImage")
        .and_then(|i| {
            let start = html[..i].rfind('<')?;
            let end = html[i..].find('>')? + i + 1;
            attr_value(&html[start..end], "href")
        })
        // //cdn... เติมแค่ https: ไม่ต่อชื่อเว็บซ้ำ (Gemini ชี้ BUGS ข้อ 555)
        .map(|u| {
            if u.starts_with("//") {
                format!("https:{u}")
            } else if u.starts_with('/') {
                format!("https://www.javbus.com{u}")
            } else {
                u
            }
        })
        .unwrap_or_default();

    let mut release_date = String::new();
    let mut studio = String::new();
    let mut label = String::new();
    let mut series = String::new();
    let mut director = String::new();
    let mut actresses = Vec::new();
    let mut tags = Vec::new();
    let mut runtime = String::new();

    let info = match html.find("class=\"col-md-3 info\"") {
        Some(i) => &html[i..],
        None => html,
    };
    let mut rest = info;
    // ช่องแรกที่อ่านได้ชนะ <p> ท้ายหน้าไม่เขียนทับ (Gemini ชี้ BUGS ข้อ 555)
    let set = |slot: &mut String, v: String| {
        if slot.is_empty() && !v.is_empty() {
            *slot = v;
        }
    };
    let value = |txt: &str| {
        txt.split_once(':')
            .map(|(_, v)| v.trim().to_string())
            .unwrap_or_default()
    };
    while let Some(pi) = rest.find("<p") {
        let after = &rest[pi..];
        // <pre> <picture> ไม่ใช่ <p> ข้ามไป
        if !after[2..].starts_with(|c: char| c == '>' || c.is_whitespace()) {
            rest = &after[2..];
            continue;
        }
        // หา </p> หลัง > ของแท็กเปิดเท่านั้น HTML เพี้ยน <p</p>> เดิมได้ช่วงกลับด้าน โปรแกรมหยุดทำงาน (Gemini ชี้ BUGS ข้อ 555)
        let Some(gt) = after.find('>') else { break };
        let body = &after[gt + 1..];
        let Some(end) = body.find("</p>") else { break };
        let line = &body[..end];
        let txt = strip_tags(line);
        if txt.contains("識別碼:") || txt.contains("ID:") {
            let c = value(&txt).to_ascii_uppercase();
            set(&mut code, c);
        } else if txt.contains("長度:") || txt.contains("Length:") {
            // JavBus บอกความยาวเป็น 120分鐘 (AUDIT-2026-12-12 ข้อ 70)
            set(&mut runtime, minutes_of(&value(&txt)));
        } else if txt.contains("發行日期:") || txt.contains("Release Date:") {
            set(&mut release_date, value(&txt).chars().take(10).collect());
        } else if txt.contains("導演:") || txt.contains("Director:") {
            set(
                &mut director,
                extract_anchors(line, None)
                    .into_iter()
                    .next()
                    .unwrap_or_default(),
            );
        } else if txt.contains("製作商:") || txt.contains("Studio:") {
            set(
                &mut studio,
                extract_anchors(line, None)
                    .into_iter()
                    .next()
                    .unwrap_or_default(),
            );
        } else if txt.contains("發行商:") || txt.contains("Label:") {
            set(
                &mut label,
                extract_anchors(line, None)
                    .into_iter()
                    .next()
                    .unwrap_or_default(),
            );
        } else if txt.contains("系列:") || txt.contains("Series:") {
            set(
                &mut series,
                extract_anchors(line, None)
                    .into_iter()
                    .next()
                    .unwrap_or_default(),
            );
        }
        rest = &body[end + 4..];
    }

    let mut grest = info;
    while let Some(gi) = grest.find("class=\"genre\"") {
        let after = &grest[gi..];
        let Some(end) = after.find("</span>") else {
            break;
        };
        // JavBus ใช้กล่อง genre ครอบชื่อนักแสดงด้วย ลิงก์ /star/ ไม่ใช่แท็ก (Gemini ชี้ BUGS ข้อ 555)
        if after[..end].contains("/star/") {
            grest = &after[end + 7..];
            continue;
        }
        for t in extract_anchors(&after[..end], None) {
            if !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
        grest = &after[end + 7..];
    }

    let mut srest = info;
    while let Some(si) = srest.find("class=\"star-name\"") {
        let after = &srest[si..];
        let Some(end) = after.find("</div>") else {
            break;
        };
        for name in extract_anchors(&after[..end], None) {
            push_actress(&mut actresses, name);
        }
        srest = &after[end + 6..];
    }

    // หน้าที่ไม่บอกรหัสไม่ใช่หน้าของหนัง เว็บพาไปหน้าอื่นเมื่อไม่มีเรื่องที่ขอ
    // เดิมเติมรหัสที่ขอลงไปเอง ชื่อหน้ากับป้ายของเว็บกลายเป็นชื่อหนังและปก แล้วจำไว้ถาวร (BUGS ข้อ 1526)
    if code.trim().is_empty() {
        return Err(not_a_film("JavBus"));
    }
    let title_orig = without_code(&title_raw, &code);

    if title_orig.is_empty() && studio.is_empty() && actresses.is_empty() {
        return Err("แกะข้อมูลจากหน้า JavBus ไม่สำเร็จ".into());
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
        source: "JavBus".into(),
        updated_at: String::new(),
        runtime,
        ..Default::default()
    })
}
