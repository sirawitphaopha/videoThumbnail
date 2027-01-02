//! ตัวอ่าน av-wiki.net (AV女優の名前が知りたい！) ชื่อนักแสดงจริงของหนังสมัครเล่นและหนังเกาะกลุ่ม เช่น 200GANA SIRO
//! (BUGS ข้อ 584.131 พี่กันเคาะ "ได้" · แหล่งจากรายชื่อเว็บของ JavSP) · หน้าเรื่องอยู่ที่ /<รหัสตัวเล็ก>/ ตรง ๆ
//! ข้อมูลในตาราง <dl class="dltable"> ช่อง メーカー 素人名義 AV女優名 メーカー品番 シリーズ 配信開始日
//! อักษรโรมันของนักแสดงมาจากลิงก์หน้านักแสดง /av-actress/taki-yuina/ (นามสกุลก่อน ตรงกับที่โปรแกรมเก็บ)
//! เน็ตบ้านหาเว็บนี้ไม่เจอ ตัวโหลดของโปรแกรมสลับไปถาม DNS ของ Cloudflare ให้เอง · ห้ามใช้ unsafe / unwrap / expect

use super::fetch_html::{between, strip_tags};
use super::fields::real_date;
use super::{Actress, JavMeta};

/// ที่อยู่หน้าเรื่อง · รหัสตัวเล็ก
pub fn avwiki_url(code: &str) -> String {
    let code = super::fetch::url_part(&code.trim().to_ascii_lowercase());
    format!("https://av-wiki.net/{code}/")
}

/// ค่าในช่อง <dt>ชื่อ</dt><dd>…</dd> ของตารางรายละเอียด (HTML ดิบของ dd)
fn dd<'a>(table: &'a str, name: &str) -> Option<&'a str> {
    let i = table.find(&format!("<dt>{name}</dt>"))?;
    between(&table[i..], "<dd>", "</dd>")
}

/// อักษรโรมันจากชื่อลิงก์หน้านักแสดง taki-yuina เป็น Taki Yuina
fn slug_romaji(slug: &str) -> String {
    slug.split('-')
        .filter(|w| !w.is_empty() && w.chars().all(|c| c.is_ascii_alphabetic()))
        .map(|w| {
            let mut c = w.chars();
            c.next()
                .map(|f| f.to_ascii_uppercase().to_string() + c.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// นักแสดงในช่อง AV女優名 · ทุกลิงก์ /av-actress/<ชื่อ>/ เป็นหนึ่งคน คันจิจากข้อความในลิงก์ อักษรโรมันจากชื่อลิงก์
fn actresses(block: &str) -> Vec<Actress> {
    let mut out: Vec<Actress> = vec![];
    for part in block.split("<a ").skip(1) {
        let Some(slug) = between(part, "/av-actress/", "/") else {
            continue;
        };
        let Some(gt) = part.find('>') else { continue };
        let kanji = strip_tags(part[gt + 1..].split("</a>").next().unwrap_or(""));
        let romaji = slug_romaji(slug);
        if kanji.is_empty() && romaji.is_empty() {
            continue;
        }
        if out.iter().any(|a| a.kanji == kanji && a.romaji == romaji) {
            continue;
        }
        let name = if romaji.is_empty() {
            kanji.clone()
        } else {
            romaji.clone()
        };
        out.push(Actress {
            name,
            romaji,
            kanji,
            ..Default::default()
        });
    }
    out
}

/// อ่านหน้าเรื่อง · รหัสในช่อง メーカー品番 หรือ MGS品番 ต้องตรงกับที่ขอ ไม่ตรงถือว่าไม่ใช่เรื่องนี้
pub fn parse_avwiki(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let table = between(html, "<dl class=\"dltable\">", "</dl>")
        .ok_or_else(|| format!("av-wiki ไม่มีเรื่อง {code}"))?;
    let want = code.trim().to_ascii_uppercase();
    let codes: Vec<String> = ["メーカー品番", "MGS品番"]
        .iter()
        .filter_map(|n| dd(table, n))
        .map(|v| strip_tags(v).trim().to_ascii_uppercase())
        .collect();
    if !codes.iter().any(|c| c == &want) {
        return Err(format!(
            "av-wiki พาไปเรื่อง {} ไม่ใช่ {code}",
            codes.first().cloned().unwrap_or_default()
        ));
    }
    // ชื่อเรื่องจากหัว h1 ตัดข้อความของเว็บที่ต่อท้ายออก มีสองแบบ に出てるAV女優は誰？ กับ に出てるAV女優名まとめ (BUGS ข้อ 987.10)
    let title = between(html, "<h1", "</h1>")
        .and_then(|h| h.split_once('>'))
        .map(|(_, t)| strip_tags(t))
        .unwrap_or_default();
    let title = title
        .split("に出てるAV女優")
        .next()
        .unwrap_or("")
        .trim()
        .to_string();
    let release = dd(table, "配信開始日")
        .map(|d| real_date(&strip_tags(d)))
        .unwrap_or_default();
    let acts = dd(table, "AV女優名").map(actresses).unwrap_or_default();
    if acts.is_empty() && title.is_empty() {
        return Err(format!("av-wiki ไม่มีข้อมูลเรื่อง {code}"));
    }
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: want,
        title_orig: title,
        release_date: release,
        studio: dd(table, "メーカー").map(strip_tags).unwrap_or_default(),
        series: dd(table, "シリーズ").map(strip_tags).unwrap_or_default(),
        actresses: acts,
        source: "av-wiki".into(),
        ..Default::default()
    })
}
