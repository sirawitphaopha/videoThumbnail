//! ตัวอ่านเว็บเสริมชุดสองตามวิธีของ Javinizer Go 1.8.0 (MIT · internal/scraper ของ github.com/javinizer/javinizer-go)
//! (BUGS ข้อ 475.1 475.2 พี่กันสั่ง "ทำ 6 เว็บเลย และดูว่า jevizer เขาทำยังไงด้วย")
//! libredmm ตอบ JSON /api/v1/movies/<รหัส> รวมข้อมูล FANZA MGStage SOD FC2 · AVEntertainment ค้น /ppv/search แล้วเปิด /ppv/detail
//! DLgetchu แยกไป fetch_dlgetchu.rs แล้ว · ห้ามใช้ unsafe / unwrap / expect

use serde_json::Value;

use crate::media::javcode::date_house;

use super::fetch_html::{between, clean_text, norm_code, strip_tags};
use super::fetch_json::jstr;
use super::fields::{minutes_of, rating10};
use super::{Actress, JavMeta};

fn actress(name: String, romaji: String, thumb: String) -> Actress {
    let (kanji, romaji) = if name.is_ascii() {
        (String::new(), name.clone())
    } else {
        (name.clone(), romaji)
    };
    Actress {
        name,
        romaji,
        kanji,
        aliases: vec![],
        thumb,
        ..Default::default()
    }
}

fn anchor_texts(block: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for part in block.split("<a ").skip(1) {
        let Some(gt) = part.find('>') else { continue };
        let t = strip_tags(part[gt + 1..].split("</a>").next().unwrap_or(""));
        if !t.is_empty() && !out.contains(&t) {
            out.push(t);
        }
    }
    out
}

/// ชื่อเรื่องที่เว็บต่อชื่อนักแสดงไว้ท้าย ตัดออก · ชื่อเรื่องที่เป็นชื่อคนล้วนไม่ตัดจนว่าง (BUGS ข้อ 1533)
pub(super) fn strip_names(title: &str, names: &[String]) -> String {
    let mut t = title.trim().to_string();
    for n in names.iter().rev() {
        let rest = t.strip_suffix(n.as_str()).map(str::trim_end);
        if let Some(rest) = rest.filter(|rest| !rest.is_empty()) {
            t = rest.to_string();
        }
    }
    t
}

// ---------------------------------------------------------------- libredmm

/// ผลจาก libredmm สามแบบ ได้ข้อมูล · ให้ถามรหัสอื่นต่อ · เว็บยังเตรียมข้อมูลไม่เสร็จ (เว็บตอบ 202 แบบที่ Javinizer รอแล้วถามซ้ำ)
pub enum Libre {
    Found(Box<JavMeta>),
    /// ถามรหัสนี้ต่อ (มีหลายเรื่องชื่อซ้ำ เว็บส่งรายการมาให้เลือก Javinizer เลือกตัวที่ preferred)
    Retry(String),
    /// เว็บกำลังเตรียมข้อมูล ลองใหม่อีกครู่
    Pending,
}

pub fn parse_libredmm(text: &str, movie_id: &str, code: &str) -> Result<Libre, String> {
    let v: Value =
        serde_json::from_str(text).map_err(|e| format!("libredmm ตอบข้อมูลที่อ่านไม่ได้ {e}"))?;
    // เว็บตอบ 202 พร้อมเนื้อว่าง (null) ตอนยังเตรียมข้อมูล นับว่ากำลังเตรียม รอแล้วถามใหม่ ไม่ใช่ไม่มีเรื่อง
    // (เจอตอนดึงคลังทดสอบ SIRO-5051 21 ธ.ค. 2569 BUGS ข้อ 940)
    if v.is_null() {
        return Ok(Libre::Pending);
    }
    let Some(m) = v.get("movie").filter(|m| m.is_object()) else {
        if let Some(works) = v.get("works").and_then(Value::as_array) {
            let pick = works
                .iter()
                .find(|w| w.get("preferred").and_then(Value::as_bool) == Some(true))
                .or_else(|| works.first());
            if let Some(c) = pick.map(|w| jstr(w, "code")).filter(|c| !c.is_empty()) {
                return Ok(Libre::Retry(c));
            }
        }
        let err = [jstr(&v, "err"), jstr(&v, "detail")]
            .into_iter()
            .find(|s| !s.is_empty())
            .unwrap_or_default();
        // เว็บตอบ Processing หรือ Queued ตัวใหญ่ก็นับว่ากำลังเตรียม (Gemini ชี้ BUGS ข้อ 550)
        let low = err.to_ascii_lowercase();
        if low.contains("process") || low.contains("queue") {
            return Ok(Libre::Pending);
        }
        return Err(if err.is_empty() {
            format!("libredmm ไม่มีเรื่อง {code}")
        } else {
            format!("libredmm {err}")
        });
    };
    let names = |k: &str| -> Vec<String> {
        m.get(k)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .map(|x| jstr(x, "name"))
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    };
    let first = |k: &str| names(k).into_iter().next().unwrap_or_default();
    let actresses: Vec<Actress> = m
        .get("actresses")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter(|x| !jstr(x, "name").is_empty())
                .map(|x| {
                    // เก็บคำอ่าน (ช่อง ruby) กับเลขนักแสดง DMM ด้วย เดิมทิ้งทั้งคู่ คานะหาย 1,127 จาก 1,127 ครั้ง (BUGS ข้อ 965 966)
                    let mut a = actress(jstr(x, "name"), String::new(), jstr(x, "image_url"));
                    a.kana = jstr(x, "ruby");
                    a.dmm_id = x.get("id").and_then(Value::as_u64).unwrap_or(0);
                    a
                })
                .collect()
        })
        .unwrap_or_default();
    let act_names: Vec<String> = actresses.iter().map(|a| a.name.clone()).collect();
    // ป้ายรูปแบบไฟล์กับการขาย ไม่ใช่แนวของเรื่อง
    let tags: Vec<String> = names("genres")
        .into_iter()
        .filter(|g| {
            !matches!(
                g.as_str(),
                "ハイビジョン"
                    | "独占配信"
                    | "4K"
                    | "サンプル動画"
                    | "DVDトースター"
                    | "デジモ"
                    | "セール中"
                    | "Blu-ray（ブルーレイ）"
                    | "特典付き・セット商品"
            )
        })
        .collect();
    let runtime = match m.get("runtime_minutes") {
        Some(Value::Number(n)) => n
            .as_u64()
            .filter(|x| *x > 0)
            .map(|x| x.to_string())
            .unwrap_or_default(),
        Some(Value::String(s)) => minutes_of(s),
        _ => String::new(),
    };
    let rating = m
        .get("review")
        .and_then(|r| r.get("average"))
        .and_then(Value::as_f64)
        .filter(|r| r.is_finite() && *r > 0.0)
        .map(|r| rating10(&format!("{r:.2}"), 5.0))
        .unwrap_or_default();
    let got = jstr(m, "code");
    Ok(Libre::Found(Box::new(JavMeta {
        movie_id: movie_id.into(),
        code: if got.is_empty() {
            code.into()
        } else {
            got.to_ascii_uppercase()
        },
        title_orig: strip_names(&jstr(m, "title"), &act_names),
        release_date: jstr(m, "release_date"),
        studio: first("makers"),
        label: first("labels"),
        series: first("series"),
        director: first("directors"),
        actresses,
        tags,
        cover_url: m.get("cover").map(|c| jstr(c, "url")).unwrap_or_default(),
        plot: clean_text(&jstr(m, "description")),
        runtime,
        rating,
        source: "libredmm".into(),
        ..Default::default()
    })))
}

// ---------------------------------------------------------------- AVEntertainment

/// ที่อยู่หน้าเรื่องจากหน้าค้นหา ไม่ซ้ำ ตามลำดับที่เจอ (ไม่เกิน 6 เรื่อง แบบ Javinizer ที่ตรวจไม่เกิน 12)
pub fn ave_detail_links(html: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for part in html.split("/ppv/detail?pro=").skip(1) {
        let pro: String = part.chars().take_while(char::is_ascii_digit).collect();
        if !pro.is_empty() && !out.contains(&pro) {
            out.push(pro);
        }
        if out.len() == 6 {
            break;
        }
    }
    out
}

/// เลขสินค้าของ AVE ตรงกับรหัสที่ขอไหม · ตัด DL หน้าเลข (ฉบับดาวน์โหลด) · รหัสแบบวันที่ยอมให้มีชื่อค่ายนำหน้า (1pon_020125_001)
/// ค่ายนำหน้าต้องเป็นค่ายเดียวกับที่ชื่อไฟล์บอก (house) เลขเดียวกันคนละค่ายเป็นคนละเรื่อง · ไม่รู้ค่ายไม่รับ (BUGS ข้อ 1518)
pub fn ave_same(item: &str, code: &str, house: Option<&str>) -> bool {
    let i = norm_code(item);
    let i = i.strip_prefix("DL").unwrap_or(&i).to_string();
    let c = norm_code(code);
    if c.is_empty() {
        return false;
    }
    // เทียบท้ายเลขต้องไม่มีเลขอื่นติดหน้า 9010123001 ไม่ตรงกับ 010123001 (Gemini ชี้ BUGS ข้อ 550)
    // รหัสขีดกลางเป็นของ Caribbeancom ค่ายเดียว
    let house = if code.contains('-') {
        Some("Caribbeancom")
    } else {
        house
    };
    let tail_ok = i.strip_suffix(c.as_str()).is_some_and(|front| {
        !front.ends_with(|x: char| x.is_ascii_digit())
            && (front.is_empty() || house.is_some() && date_house(front) == house)
    });
    i == c || (c.len() >= 9 && c.chars().all(|x| x.is_ascii_digit()) && tail_ok)
}

pub fn parse_ave(
    html: &str,
    movie_id: &str,
    code: &str,
    house: Option<&str>,
) -> Result<JavMeta, String> {
    // อ่านจากกล่อง product-info-block-rev ไปจนสุดหน้า ช่องแต่ละช่องเจอครั้งแรกในกล่องเสมอ (ขอบท้ายกล่องไม่มีตัวบอกแน่นอน)
    let info = html
        .find("product-info-block-rev")
        .map_or("", |i| &html[i..]);
    let item = between(info, "<span class=\"tag-title\">", "</span>")
        .map(strip_tags)
        .unwrap_or_default();
    if item.is_empty() {
        return Err(format!("AVEntertainment ไม่มีเรื่อง {code}"));
    }
    if !ave_same(&item, code, house) {
        return Err(format!("AVEntertainment พาไปเรื่อง {item} ไม่ใช่ {code}"));
    }
    // ช่องเป็น <span class="title">ชื่อช่อง</span> แล้ว <span class="value"> หรือ value-category
    let row = |name: &str| -> Option<&str> {
        let i = info.find(&format!("<span class=\"title\">{name}"))?;
        let rest = &info[i..];
        let rest = &rest[rest.find("</span>").map_or(0, |j| j + 7)..];
        Some(
            &rest[..rest
                .find("<div class=\"single-info\"")
                .unwrap_or(rest.len())],
        )
    };
    let pick = |names: &[&str]| names.iter().find_map(|n| row(n));
    let names = pick(&["Starring", "主演女優"])
        .map(anchor_texts)
        .unwrap_or_default();
    let tags: Vec<String> = pick(&["Category", "カテゴリ"])
        .map(anchor_texts)
        .unwrap_or_default()
        .into_iter()
        .filter(|t| {
            !matches!(
                t.as_str(),
                "iPhone/iPad Movie"
                    | "Sample Movie"
                    | "Streaming Video"
                    | "Photo Gallery"
                    | "Gril on top 2"
                    | "iPhone/iPad対応"
                    | "サンプル動画上映中"
                    | "ストリーミング配信"
                    | "フォトギャラリー"
            )
        })
        .collect();
    // 10/28/2014 (Available) เป็น 2014-10-28
    let release = pick(&["Date", "発売日", "配信日"])
        .map(strip_tags)
        .and_then(|d| {
            let p: Vec<u32> = d
                .split(|c: char| !c.is_ascii_digit())
                .filter(|s| !s.is_empty())
                .filter_map(|s| s.parse().ok())
                .collect();
            match p.as_slice() {
                // เดือนวันนอกช่วงไม่ใช้ (Gemini ชี้ BUGS ข้อ 550)
                [m, dd, y, ..] if *y > 1990 && (1..=12).contains(m) && (1..=31).contains(dd) => {
                    Some(format!("{y}-{m:02}-{dd:02}"))
                }
                [y, m, dd, ..] if *y > 1990 && (1..=12).contains(m) && (1..=31).contains(dd) => {
                    Some(format!("{y}-{m:02}-{dd:02}"))
                }
                _ => None,
            }
        })
        .unwrap_or_default();
    let runtime = pick(&["Play Time", "収録時間"])
        .map(|t| minutes_of(&strip_tags(t)))
        .unwrap_or_default();
    let head = between(html, "class=\"section-title\">", "</div>").unwrap_or("");
    let title = ["<h1>", "<h2>", "<h3>"]
        .iter()
        .find_map(|h| between(head, h, "</h"))
        .map(strip_tags)
        .unwrap_or_default();
    let plot = between(html, "<div class=\"product-description", "</div>")
        .and_then(|b| b.split_once('>'))
        .map(|(_, b)| strip_tags(b))
        .filter(|p| p != "--" && !p.is_empty())
        .unwrap_or_default();
    let cover = between(html, "id=\"PlayerCover\"", "</div>")
        .and_then(|b| between(b, "src=\"", "\""))
        .map(str::to_string)
        .unwrap_or_default();
    Ok(JavMeta {
        movie_id: movie_id.into(),
        code: code.into(),
        title_orig: strip_names(&title.replace(" : ", " "), &names),
        release_date: release,
        studio: pick(&["Studio", "スタジオ"])
            .map(strip_tags)
            .unwrap_or_default(),
        series: pick(&["Series", "シリーズ"])
            .map(strip_tags)
            .unwrap_or_default(),
        actresses: names
            .into_iter()
            .map(|n| actress(n, String::new(), String::new()))
            .collect(),
        tags,
        cover_url: cover,
        plot,
        runtime,
        source: "AVEntertainment".into(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_extra_tests.rs"]
mod fetch_extra_tests;
