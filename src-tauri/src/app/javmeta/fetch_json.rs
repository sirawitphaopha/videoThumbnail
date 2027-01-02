//! แปลง JSON จาก r18.dev กับ FANZA เป็น JavMeta และเช็กว่าเป็นเรื่องที่ขอจริง
//! แยกจาก fetch.rs 12 ธ.ค. 2569 ไฟล์นั้นยาวเกิน 600 บรรทัด (BUGS ข้อ 429 · กฎขนาดไฟล์ BUGS ข้อ 173) เนื้อโค้ดย้ายมาตรง ๆ ไม่ได้แก้

use serde_json::Value;

use super::{Actress, JavMeta};
use crate::media::javcode::same_code;

pub(crate) fn jstr(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

/// แปลง JSON จาก r18.dev เป็น JavMeta (ใช้ทดสอบได้แบบออฟไลน์ด้วย)
/// อ่าน JSON ของ r18.dev แล้วเช็กว่าเป็นเรื่องที่ขอจริง (content_id หรือ dvd_id ต้องตรงกับรหัส) (BUGS ข้อ 370.7)
pub fn r18_checked(text: &str, movie_id: &str, code: &str) -> Result<JavMeta, String> {
    let v: Value =
        serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก r18.dev ไม่ได้ {e}"))?;
    let (cid, dvd) = (jstr(&v, "content_id"), jstr(&v, "dvd_id"));
    let ok =
        (!dvd.is_empty() && same_code(&dvd, code)) || (!cid.is_empty() && same_code(&cid, code));
    if !ok {
        return Err(format!(
            "r18.dev ส่งเรื่องอื่นมา ({}) ไม่ใช่ {code}",
            if cid.is_empty() { dvd } else { cid }
        ));
    }
    // ใช้ JSON ที่อ่านแล้ว ไม่อ่านซ้ำรอบสอง (Gemini ชี้ BUGS ข้อ 558)
    Ok(parse_r18dev_value(&v, movie_id, code))
}

/// คนเดียวกันในเรื่องเดียวไหม · เลข DMM ตัดสินก่อน แล้วคันจิ เหลือแค่ชื่อโรมันค่อยใช้ชื่อโรมัน
/// เดิมดูชื่อโรมันอย่างเดียว สองคนที่อ่านเหมือนกันเหลือคนเดียว (AUDIT รอบ 1 ข้อ 103 · BUGS ข้อ 1533)
fn same_person(a: &Actress, b: &Actress) -> bool {
    if a.dmm_id > 0 && b.dmm_id > 0 {
        return a.dmm_id == b.dmm_id;
    }
    if !a.kanji.is_empty() && !b.kanji.is_empty() {
        return a.kanji == b.kanji;
    }
    a.name == b.name
}

/// ใช้ในเทส ตัวโปรแกรมเรียก r18_checked ที่อ่าน JSON ครั้งเดียว (BUGS ข้อ 558)
#[cfg(test)]
pub fn parse_r18dev_json(
    text: &str,
    movie_id: &str,
    fallback_code: &str,
) -> Result<JavMeta, String> {
    let v: Value =
        serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก r18.dev ไม่ได้ {e}"))?;
    Ok(parse_r18dev_value(&v, movie_id, fallback_code))
}

/// วันที่ 2021/02/18 หรือมีเวลาต่อท้าย เป็น 2021-02-18
fn date10(s: &str) -> String {
    s.trim().replace('/', "-").chars().take(10).collect()
}

/// รูปนักแสดงของ r18.dev · รูปแทนที่ nowprinting ไม่เก็บ · ลิงก์ // เติม https: (Gemini ชี้ BUGS ข้อ 558)
pub(crate) fn r18_thumb(img: &str) -> String {
    let img = img.trim();
    if img.is_empty() || img.to_ascii_lowercase().contains("nowprinting") {
        String::new()
    } else if img.starts_with("http") {
        img.to_string()
    } else if img.starts_with("//") {
        format!("https:{img}")
    } else {
        format!(
            "https://pics.dmm.co.jp/mono/actjpgs/{}",
            img.trim_start_matches('/')
        )
    }
}

/// ช่องแรกที่มีค่า
fn first_of(v: &Value, keys: &[&str]) -> String {
    keys.iter()
        .map(|k| jstr(v, k))
        .find(|s| !s.is_empty())
        .unwrap_or_default()
}

/// ชื่อค่าย ป้าย ซีรีส์ของ r18.dev คืนชื่อที่ใช้กับชื่ออังกฤษ · ญี่ปุ่นก่อนให้ตรงกับ FANZA ไม่มีญี่ปุ่นใช้อังกฤษ
/// คำตอบแบบ combined ส่งช่องแบน label_name_ja label_name_en แบบ dvd_id ส่งเป็นก้อน label.name_ja
/// (BUGS ข้อ 1417.4 เดิมอ่านป้ายกับซีรีส์เฉพาะแบบก้อน ว่างเกือบทุกเรื่อง)
fn r18_names(v: &Value, field: &str) -> (String, String) {
    let part = v.get(field).unwrap_or(&Value::Null);
    let pick = |flat: &str, keys: &[&str]| {
        let s = jstr(v, &format!("{field}_name_{flat}"));
        if s.is_empty() {
            first_of(part, keys)
        } else {
            s
        }
    };
    let en = pick("en", &["name_en", "name_romaji"]);
    let ja = pick("ja", &["name_ja", "name"]);
    (if ja.is_empty() { en.clone() } else { ja }, en)
}

fn parse_r18dev_value(v: &Value, movie_id: &str, fallback_code: &str) -> JavMeta {
    let code = {
        let c = jstr(v, "dvd_id");
        if c.is_empty() {
            fallback_code.trim().to_ascii_uppercase()
        } else {
            c.to_ascii_uppercase()
        }
    };
    let title_orig = {
        let ja = jstr(v, "title_ja");
        if ja.is_empty() { jstr(v, "title") } else { ja }
    };
    let title_en = jstr(v, "title_en");
    let release_date = date10(&jstr(v, "release_date"));
    let (studio, studio_en) = r18_names(v, "maker");
    let (label, label_en) = r18_names(v, "label");
    let (series, series_en) = r18_names(v, "series");
    // ทุกคน ชื่อญี่ปุ่นก่อน แบบเดียวกับ FANZA (เดิมเอาคนแรกคนเดียวเป็นโรมัน)
    let director = v
        .get("directors")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .map(|d| first_of(d, &["name_kanji", "name_romaji"]))
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
                .join(", ")
        })
        .unwrap_or_default();

    let mut actresses = Vec::new();
    if let Some(arr) = v.get("actresses").and_then(Value::as_array) {
        for a in arr {
            let romaji = {
                let r = jstr(a, "name_romaji");
                if r.is_empty() { jstr(a, "name") } else { r }
            };
            let kanji = jstr(a, "name_kanji");
            let name = if !romaji.is_empty() {
                romaji.clone()
            } else {
                kanji.clone()
            };
            // รูปนักแสดงของ r18.dev เป็นชื่อไฟล์ใต้ pics.dmm.co.jp/mono/actjpgs/ หรือลิงก์เต็ม (AUDIT-2026-12-12 ข้อ 70)
            let thumb = r18_thumb(&jstr(a, "image_url"));
            // เก็บคำอ่าน (name_kana) กับเลขนักแสดง DMM ด้วย เดิมทิ้งทั้งคู่ (BUGS ข้อ 966)
            let one = Actress {
                name,
                romaji,
                kanji,
                thumb,
                kana: jstr(a, "name_kana"),
                dmm_id: a.get("id").and_then(Value::as_u64).unwrap_or(0),
                ..Default::default()
            };
            // คนเดิมซ้ำไม่เพิ่ม (Gemini ชี้ BUGS ข้อ 558)
            if !one.name.is_empty() && !actresses.iter().any(|x| same_person(x, &one)) {
                actresses.push(one);
            }
        }
    }

    let mut tags = Vec::new();
    if let Some(arr) = v.get("categories").and_then(Value::as_array) {
        for c in arr {
            let t = {
                let en = jstr(c, "name_en");
                if !en.is_empty() {
                    en
                } else {
                    let n = jstr(c, "name");
                    if !n.is_empty() { n } else { jstr(c, "name_ja") }
                }
            };
            if !t.is_empty() && !tags.iter().any(|x| x == &t) {
                tags.push(t);
            }
        }
    }

    let cover_url = {
        let u = jstr(v, "jacket_full_url");
        if !u.is_empty() {
            u
        } else {
            v.get("images")
                .and_then(|im| im.get("jacket_image"))
                .map(|ji| {
                    let l2 = jstr(ji, "large2");
                    if !l2.is_empty() {
                        l2
                    } else {
                        jstr(ji, "large")
                    }
                })
                .unwrap_or_default()
        }
    };
    JavMeta {
        movie_id: movie_id.to_string(),
        code,
        title_orig,
        title_en,
        release_date,
        studio,
        label,
        series,
        studio_en,
        label_en,
        series_en,
        director,
        actresses,
        tags,
        cover_url,
        source: "r18.dev".into(),
        updated_at: String::new(),
        runtime: v
            .get("runtime_mins")
            .map(|x| {
                x.as_u64()
                    .map_or_else(|| jstr(v, "runtime_mins"), |n| n.to_string())
            })
            .map(|t| super::fields::minutes_of(&t))
            .unwrap_or_default(),
        ..Default::default()
    }
}

/// แปลง JSON จาก DMM / FANZA Affiliate API v3 เป็น JavMeta
pub fn parse_fanza_json(
    text: &str,
    movie_id: &str,
    fallback_code: &str,
) -> Result<JavMeta, String> {
    let v: Value =
        serde_json::from_str(text).map_err(|e| format!("อ่าน JSON จาก FANZA ไม่ได้ {e}"))?;
    let items = v
        .get("result")
        .and_then(|r| r.get("items"))
        .and_then(Value::as_array)
        .filter(|a| !a.is_empty())
        .ok_or_else(|| "ไม่พบข้อมูลรหัสนี้บน FANZA".to_string())?;
    // ค้นด้วยคำค้น FANZA ตอบได้หลายเรื่อง เอาเรื่องที่รหัสตรงจริง ไม่ตรงสักเรื่องคืนข้อผิดพลาด ให้ไปเว็บถัดไป
    // เดิมหยิบเรื่องแรกเลย ข้อมูลของเรื่องอื่นลงหนังเรื่องนี้ได้ (AUDIT-2026-12-12 ข้อ 11 · BUGS ข้อ 443.1)
    let item = items
        .iter()
        .find(|it| {
            ["content_id", "product_id"].iter().any(|k| {
                let c = jstr(it, k);
                !c.is_empty() && same_code(&c, fallback_code)
            })
        })
        .ok_or_else(|| {
            format!(
                "FANZA ตอบมา {} เรื่อง ไม่มีเรื่องที่รหัสตรงกับ {fallback_code}",
                items.len()
            )
        })?;

    let info = item.get("iteminfo");
    let first_name = |k: &str| -> String {
        info.and_then(|x| x.get(k))
            .and_then(Value::as_array)
            .and_then(|arr| arr.first())
            .map(|o| jstr(o, "name"))
            .unwrap_or_default()
    };
    let mut actresses = Vec::new();
    if let Some(arr) = info
        .and_then(|x| x.get("actress"))
        .and_then(Value::as_array)
    {
        for a in arr {
            // ruby ของ FANZA เป็นฮิระงะนะ ไม่ใช่โรมาจิ ไม่ใส่ช่องโรมาจิ · ชื่อตัวอังกฤษล้วนเก็บเป็นโรมาจิ · ชื่อซ้ำไม่เพิ่ม (Gemini ชี้ BUGS ข้อ 558)
            let name = jstr(a, "name");
            if !name.is_empty() && !actresses.iter().any(|x: &Actress| x.name == name) {
                let ascii = name.is_ascii();
                actresses.push(Actress {
                    name: name.clone(),
                    romaji: if ascii { name.clone() } else { String::new() },
                    kanji: if ascii { String::new() } else { name },
                    ..Default::default()
                });
            }
        }
    }
    let mut tags = Vec::new();
    if let Some(arr) = info.and_then(|x| x.get("genre")).and_then(Value::as_array) {
        for g in arr {
            let n = jstr(g, "name");
            if !n.is_empty() && !tags.iter().any(|x| x == &n) {
                tags.push(n);
            }
        }
    }
    let cover_url = item
        .get("imageURL")
        .map(|u| {
            let l = jstr(u, "large");
            if l.is_empty() { jstr(u, "small") } else { l }
        })
        .unwrap_or_default();

    Ok(JavMeta {
        movie_id: movie_id.to_string(),
        code: fallback_code.trim().to_ascii_uppercase(),
        title_orig: jstr(item, "title"),
        title_en: String::new(),
        release_date: date10(&jstr(item, "date")),
        studio: first_name("maker"),
        label: first_name("label"),
        series: first_name("series"),
        director: first_name("director"),
        actresses,
        tags,
        cover_url,
        source: "FANZA".into(),
        updated_at: String::new(),
        // ความยาวเป็นนาที (volume) คะแนนรีวิวเต็ม 5 (AUDIT-2026-12-12 ข้อ 70)
        // volume เป็นได้ทั้งตัวเลขและข้อความ (Gemini ชี้ BUGS ข้อ 558)
        runtime: super::fields::minutes_of(
            &item
                .get("volume")
                .and_then(Value::as_u64)
                .map_or_else(|| jstr(item, "volume"), |n| n.to_string()),
        ),
        rating: item
            .get("review")
            .map(|r| {
                r.get("average")
                    .map(|a| {
                        a.as_f64()
                            .map_or_else(|| jstr(r, "average"), |f| f.to_string())
                    })
                    .unwrap_or_default()
            })
            .map(|t| super::fields::rating10(&t, 5.0))
            .unwrap_or_default(),
        ..Default::default()
    })
}

#[cfg(test)]
#[path = "fetch_json_tests.rs"]
mod tests;
