//! ตัวอ่านหน้าเรื่องของ Jav321 (BUGS ข้อ 471.3 · เว็บที่ Javinizer ใช้ ดึงข้อมูลมาจาก FANZA ภาษาญี่ปุ่น)
//! เปิดตรงด้วยรหัสภายใน https://www.jav321.com/video/<รหัสภายใน> เช่น ssis00001 ไม่ต้องส่งฟอร์มค้นหา
//! ช่องอยู่ใน div col-md-9 เป็น `<b>ชื่อช่อง</b>: ค่า<br>` · มีรูปนักแสดงจาก FANZA ในแผงล่าง เติมให้ .actors ได้
//! ห้ามใช้ unsafe / unwrap / expect

use super::fetch_html::{anchor_texts, between, person, story, strip_tags};
use super::fields::{minutes_of, rating10, real_date};
use super::{Actress, JavMeta};

/// ค่าของช่องในก้อน col-md-9 · ตัดที่ `<br>` ตัวถัดไป
fn field<'a>(info: &'a str, name: &str) -> Option<&'a str> {
    let i = info.find(&format!("<b>{name}</b>"))?;
    let rest = &info[i + name.len() + 7..];
    let rest = rest.trim_start_matches(|c: char| c == ':' || c == '：' || c.is_whitespace());
    Some(&rest[..rest.find("<br").unwrap_or(rest.len())])
}

pub fn parse_jav321(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let Some(info) = between(html, "<div class=\"col-md-9\">", "</div>") else {
        return Err(format!("Jav321 ไม่มีเรื่อง {code}"));
    };
    let no = field(info, "品番").map(strip_tags).unwrap_or_default();
    if no.is_empty() {
        return Err(format!("Jav321 ไม่มีเรื่อง {code}"));
    }
    // หัวเรื่องมีชื่อนักแสดงต่อท้าย และ <small> ซ้ำรหัสกับชื่อนักแสดง ตัดทั้งสองออก
    let head = between(html, "<div class=\"panel-heading\"><h3>", "</h3>").unwrap_or("");
    let mut title = strip_tags(head.split("<small>").next().unwrap_or(""));
    // นักแสดงที่ไม่ได้ทำเป็นลิงก์ ใช้ข้อความในช่อง (Gemini ชี้ BUGS ข้อ 554)
    let names = field(info, "出演者")
        .map(|b| {
            let a = anchor_texts(b);
            if !a.is_empty() {
                return a;
            }
            let t = strip_tags(b);
            if t.is_empty() || t.chars().all(|c| c == '-') {
                vec![]
            } else {
                vec![t]
            }
        })
        .unwrap_or_default();
    title = super::fetch_extra::strip_names(&title, &names);
    // รูปนักแสดงจากแผงล่าง <img src=".../mono/actjpgs/xxx.jpg" onerror="...ลิงก์สำรอง...">ชื่อ</a> อ่านทีละแท็กรูป
    // (เดิมตัดข้อความตาม /mono/actjpgs/ ลิงก์สำรองใน onerror ทำให้ไม่เจอชื่อ ลองกับหน้าจริงแล้วรูปว่างทุกคน)
    let thumb_of = |name: &str| -> String {
        for part in html.split("<img").skip(1) {
            let Some(gt) = part.find('>') else { continue };
            let Some(src) = between(&part[..gt], "src=\"", "\"") else {
                continue;
            };
            if !src.contains("/mono/actjpgs/")
                || !src.ends_with(".jpg")
                || src.to_ascii_lowercase().contains("nowprinting")
            {
                continue;
            }
            if strip_tags(part[gt + 1..].split("</a>").next().unwrap_or("")) == name {
                return src.replace("http://", "https://");
            }
        }
        String::new()
    };
    // เลขนักแสดง DMM จากลิงก์ /star/<เลข>/1 ของชื่อนั้น ชื่อซ้ำหลายเลข (AIKA สองคน) ใช้เลขแรก (BUGS ข้อ 966)
    let id_of = |name: &str| -> u64 {
        for part in info.split("href=\"/star/").skip(1) {
            let digits: String = part.chars().take_while(char::is_ascii_digit).collect();
            let text = part
                .split_once('>')
                .map_or("", |(_, t)| t.split("</a>").next().unwrap_or(""));
            if strip_tags(text) == name {
                return digits.parse().unwrap_or(0);
            }
        }
        0
    };
    let actresses = names
        .iter()
        .map(|n| Actress {
            thumb: thumb_of(n),
            dmm_id: id_of(n),
            ..person(n.clone(), String::new())
        })
        .collect();
    // หาในกล่อง col-md-3 ก่อนแล้วค่อยหา <img ข้างใน มีวรรคหรือขึ้นบรรทัดก็ยังเจอ (เดิมต้องติดกันเป๊ะ · Gemini ชี้ BUGS ข้อ 554)
    let cover = between(html, "<div class=\"col-md-3\">", "</div>")
        .and_then(|b| b.split("<img").nth(1))
        .and_then(|t| between(t.split('>').next().unwrap_or(""), "src=\"", "\""))
        .map(|u| u.replace("http://", "https://").replace("ps.jpg", "pl.jpg"))
        .unwrap_or_default();
    // เรื่องย่ออยู่ใน col-md-12 ตัวแรกหลังวิดีโอตัวอย่างที่เป็นข้อความล้วน
    // ไม่มีวิดีโอตัวอย่าง ไล่จากหลังกล่องข้อมูล col-md-9 แทน (เดิมเรื่องย่อหายหมด · Gemini ชี้ BUGS ข้อ 554)
    let plot = html
        .split("</video>")
        .nth(1)
        .or_else(|| html.split("<div class=\"col-md-9\">").nth(1))
        .map(|rest| {
            rest.split("<div class=\"col-md-12\">")
                .skip(1)
                .map(|b| b.split("</div>").next().unwrap_or(""))
                .find(|b| !b.trim_start().starts_with('<') && b.chars().count() > 20)
                .map(story)
                .unwrap_or_default()
        })
        .unwrap_or_default();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: no.to_ascii_uppercase(),
        title_orig: title,
        // 2021/02/18 เป็น 2021-02-18 สิบตัวแรก ให้ตรงกับเว็บอื่น (Gemini ชี้ BUGS ข้อ 554)
        release_date: field(info, "配信開始日")
            .or_else(|| field(info, "発売日"))
            .map(|d| real_date(&strip_tags(d)))
            .unwrap_or_default(),
        studio: field(info, "メーカー").map(strip_tags).unwrap_or_default(),
        label: field(info, "レーベル").map(strip_tags).unwrap_or_default(),
        series: field(info, "シリーズ").map(strip_tags).unwrap_or_default(),
        actresses,
        tags: field(info, "ジャンル")
            .map(anchor_texts)
            .unwrap_or_default(),
        cover_url: cover,
        plot,
        runtime: field(info, "収録時間")
            .map(|t| minutes_of(&strip_tags(t)))
            .unwrap_or_default(),
        rating: field(info, "平均評価")
            .map(|t| rating10(&strip_tags(t), 5.0))
            .unwrap_or_default(),
        source: "Jav321".into(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_jav321_tests.rs"]
mod fetch_jav321_tests;
