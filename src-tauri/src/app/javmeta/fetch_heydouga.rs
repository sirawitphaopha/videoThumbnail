//! ตัวอ่านหน้าเรื่องของ Heydouga (HEYDOUGA-4030-1594) เลขชุดแรกคือค่าย ชุดหลังคือเรื่อง (BUGS ข้อ 1396.9)
//! เว็บอื่นที่โปรแกรมถามไม่มีรหัสแบบนี้ · โครงหน้าเว็บดูจากหน้าจริง 29 ธ.ค. 2569 · ห้ามใช้ unsafe / unwrap / expect

use super::fetch_html::{between, strip_tags};
use super::fields::minutes_of;
use super::{Actress, JavMeta};

/// ที่อยู่หน้าเรื่อง · รหัสไม่ใช่สองชุดเลขคืน None
pub fn page_url(code: &str) -> Option<String> {
    let (shop, film) = code
        .to_ascii_uppercase()
        .strip_prefix("HEYDOUGA-")?
        .split_once('-')
        .map(|(a, b)| (a.to_string(), b.to_string()))?;
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    (digits(&shop) && digits(&film))
        .then(|| format!("https://www.heydouga.com/moviepages/{shop}/{film}/index.html"))
}

/// ชื่อเรื่องกับนักแสดงอยู่ในแท็กหัวหน้า ที่เหลืออยู่ในรายการ movie-info เป็นคู่ชื่อช่องกับค่า
pub fn parse(html: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let missing = || format!("Heydouga ไม่มีเรื่อง {code}");
    let prop = |name: &str| {
        between(html, &format!("property=\"{name}\" content=\""), "\"")
            .map(strip_tags)
            .unwrap_or_default()
    };
    // เว็บพาไปหน้าอื่นเมื่อไม่มีเรื่องที่ขอ
    if page_url(code).is_none_or(|url| prop("og:url") != url) {
        return Err(missing());
    }
    let info = html
        .find("id=\"movie-info\"")
        .map(|i| &html[i..])
        .ok_or_else(missing)?;
    let row =
        |name: &str| -> Option<&str> { between(info, &format!("<span>{name}：</span>"), "</li>") };
    let links = |name: &str| -> Vec<String> {
        row(name)
            .map(|b| {
                b.split("title=\"")
                    .skip(1)
                    .filter_map(|p| p.split('"').next())
                    .map(strip_tags)
                    .filter(|n| !n.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    };
    // ค่าของช่องคือ span ตัวที่สอง <span>配信日：</span><span>2015-01-01</span>
    let value = |name: &str| -> String {
        row(name)
            .and_then(|b| between(b, "<span>", "</span>"))
            .map(strip_tags)
            .unwrap_or_default()
    };
    let cast = links("主演");
    let full = prop("og:title");
    // ชื่อเรื่องต่อท้ายด้วยชื่อนักแสดง 見本の題名 - 見本花子
    let title = cast
        .iter()
        .find_map(|n| full.strip_suffix(&format!(" - {n}")))
        .unwrap_or(&full)
        .to_string();
    if title.is_empty() {
        return Err(missing());
    }
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.into(),
        title_orig: title,
        release_date: value("配信日"),
        studio: "Heydouga".into(),
        label: links("提供元").into_iter().next().unwrap_or_default(),
        actresses: cast
            .into_iter()
            .map(|name| Actress {
                name,
                ..Default::default()
            })
            .collect(),
        cover_url: prop("og:image"),
        runtime: minutes_of(&value("動画再生時間")),
        source: "Heydouga".into(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_heydouga_tests.rs"]
mod fetch_heydouga_tests;
