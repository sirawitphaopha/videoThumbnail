//! ตัวอ่าน DLgetchu ตามวิธีของ Javinizer Go 1.8.0 (MIT · แยกจาก fetch_extra.rs ตอนไฟล์ยาวเกิน 450 บรรทัด BUGS ข้อ 941)
//! ค้น search_list.php แล้วเปิด /i/item<เลข> (หน้าเป็น EUC-JP ถอดรหัสก่อนส่งมา) · ห้ามใช้ unsafe / unwrap / expect

use super::JavMeta;
use super::fetch_html::{between, clean_text, norm_code, strip_tags};
use super::fields::minutes_of;

/// เลขสินค้าในหน้าค้นหาที่ชื่อเรื่องมีรหัสที่ขอ · ไม่มีรหัสในชื่อไม่รับ (DLgetchu ไม่มีช่องรหัส กันได้เรื่องอื่น)
/// ข้อความมีรหัสนี้เต็มตัวไหม · ไม่สนขีดและวรรค แต่ตัวที่ติดหน้ารหัสในข้อความจริงต้องไม่ใช่ตัวอักษร ตัวที่ติดท้ายต้องไม่ใช่เลข
/// ABC-12 ไม่ตรงกับ ABC-123 หรือ XABC-12 · เดิมเทียบแบบมีอยู่ข้างในก็พอ (Gemini ชี้ BUGS ข้อ 550)
/// ดูขอบจากข้อความจริงก่อนตัดขีด ชื่อ ABC-12 2nd ยังตรง (ตัดก่อนจะกลายเป็น ABC122ND)
pub fn contains_code(hay: &str, want: &str) -> bool {
    let raw: Vec<char> = hay.chars().collect();
    let idx: Vec<usize> = raw
        .iter()
        .enumerate()
        .filter(|(_, c)| c.is_ascii_alphanumeric())
        .map(|(i, _)| i)
        .collect();
    let norm: Vec<char> = idx
        .iter()
        .filter_map(|&i| raw.get(i))
        .map(char::to_ascii_uppercase)
        .collect();
    let w: Vec<char> = want.chars().map(|c| c.to_ascii_uppercase()).collect();
    if w.is_empty() || w.len() > norm.len() {
        return false;
    }
    (0..=norm.len() - w.len()).any(|s| {
        if norm.get(s..s + w.len()) != Some(&w[..]) {
            return false;
        }
        let (Some(&a), Some(&b)) = (idx.get(s), idx.get(s + w.len() - 1)) else {
            return false;
        };
        let prev_ok = a == 0 || !raw.get(a - 1).is_some_and(char::is_ascii_alphabetic);
        let next_ok = !raw.get(b + 1).is_some_and(char::is_ascii_digit);
        prev_ok && next_ok
    })
}

pub fn dlgetchu_pick(html: &str, code: &str) -> Option<String> {
    let want = norm_code(code);
    for part in html.split("/i/item").skip(1) {
        let id: String = part.chars().take_while(char::is_ascii_digit).collect();
        let text = part
            .split_once('>')
            .map(|(_, b)| strip_tags(b.split("</a>").next().unwrap_or("")))
            .unwrap_or_default();
        if id.len() >= 4 && !want.is_empty() && contains_code(&text, &want) {
            return Some(id);
        }
    }
    None
}

/// ความยาวจากเลขหน้าคำว่า 分 ตัวแรกที่มีเลข เลขเต็มความกว้างก็ได้ เช่น １２０分 (คำว่า 部分 ไม่มีเลขนำหน้า ข้ามไป)
pub fn fw_minutes(html: &str) -> String {
    let parts: Vec<&str> = html.split('分').collect();
    for (k, seg) in parts.iter().enumerate().take(parts.len().saturating_sub(1)) {
        // 3分の1 ไม่ใช่ความยาว
        if parts.get(k + 1).is_some_and(|n| n.starts_with('の')) {
            continue;
        }
        let digits: String = seg
            .chars()
            .rev()
            .skip_while(|c| c.is_whitespace())
            .take_while(|c| c.is_ascii_digit() || ('０'..='９').contains(c))
            .collect::<Vec<char>>()
            .into_iter()
            .rev()
            .map(|c| {
                if ('０'..='９').contains(&c) {
                    char::from_u32(c as u32 - '０' as u32 + '0' as u32).unwrap_or(c)
                } else {
                    c
                }
            })
            .collect();
        // เลขที่ใช้ไม่ได้ (0分 เกินช่วง) ดูตัวถัดไป ไม่คืนค่าว่างทันที (Gemini ชี้ BUGS ข้อ 550)
        let m = minutes_of(&digits);
        if !m.is_empty() {
            return m;
        }
    }
    String::new()
}

pub fn parse_dlgetchu(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let og = between(html, "property=\"og:title\"", ">")
        .and_then(|t| between(t, "content=\"", "\""))
        .map(clean_text)
        .unwrap_or_default();
    let title = if og.is_empty() {
        between(html, "<title>", "</title>")
            .map(strip_tags)
            .unwrap_or_default()
    } else {
        og
    };
    if norm_code(code).is_empty() || !contains_code(&title, &norm_code(code)) {
        return Err(format!("DLgetchu ไม่มีเรื่อง {code}"));
    }
    let plot = between(html, "作品内容</td>", "</td>")
        .map(|b| strip_tags(&b.replace("<br>", " ").replace("<br />", " ")))
        .unwrap_or_default();
    let release = html
        .split(|c: char| !(c.is_ascii_digit() || c == '/'))
        .find(|s| {
            s.len() == 10
                && s.as_bytes().get(4) == Some(&b'/')
                && s.as_bytes().get(7) == Some(&b'/')
        })
        .map(|s| s.replace('/', "-"))
        .unwrap_or_default();
    let runtime = fw_minutes(html);
    let maker = html
        .split("dojin_circle_detail.php?id=")
        .nth(1)
        .and_then(|p| p.split_once('>'))
        .map(|(_, b)| strip_tags(b.split("</a>").next().unwrap_or("")))
        .unwrap_or_default();
    let mut tags: Vec<String> = vec![];
    for part in html.split("genre_id=").skip(1) {
        if let Some((_, b)) = part.split_once('>') {
            let t = strip_tags(b.split("</a>").next().unwrap_or(""));
            if !t.is_empty() && !tags.contains(&t) {
                tags.push(t);
            }
        }
    }
    let cover = html
        .split('"')
        .find(|s| s.starts_with("/data/item_img/") && s.ends_with("top.jpg"))
        .map(|s| format!("https://dl.getchu.com{s}"))
        .unwrap_or_default();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.into(),
        title_orig: title,
        release_date: release,
        studio: maker,
        tags,
        cover_url: cover,
        plot,
        runtime,
        source: "DLgetchu".into(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_dlgetchu_tests.rs"]
mod fetch_dlgetchu_tests;
