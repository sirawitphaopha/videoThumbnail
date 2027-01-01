//! FANZA ช่องทางใหม่ ถาม api.video.dmm.co.jp ด้วย ppvContent ไม่ต้องใช้กุญแจ (BUGS ข้อ 941 · ยกจาก scripts/lib/proto-sites.mjs ที่ลองกับคลังทดสอบ 905 รหัสแล้ว)
//! ตัวเลือกรหัสภายในเรียงกัน เติมศูนย์ห้าหลัก → ตารางเลขค่าย → r18.dev บอก · วันออกแปลงเวลาสากลเป็นเวลาญี่ปุ่น · เก็บคำอ่านคานะของนักแสดง
use serde_json::Value;

use super::fetch_html::strip_tags;
use super::fetch_json::jstr;
use super::{Actress, JavMeta};

/// ช่องที่ถาม ชุดเดียวกับสคริปต์ทดลอง
const QUERY: &str = "query($id: ID!){ ppvContent(id: $id){ id makerContentId title description deliveryStartDate makerReleasedAt duration maker{ name } label{ name } series{ name } directors{ name } actresses{ name nameRuby imageUrl } genres{ name } packageImage{ largeUrl } } }";

/// ที่อยู่ของช่องทางใหม่
pub(super) const URL: &str = "https://api.video.dmm.co.jp/graphql";

/// หัวคำขอที่เว็บต้องการ ไม่ใส่แล้วตอบว่าไม่มีสิทธิ์
pub(super) const HEADERS: [&str; 3] = [
    "Content-Type: application/json",
    "Referer: https://video.dmm.co.jp/",
    "Fanza-Device: BROWSER",
];

/// เนื้อคำขอของรหัสภายในหนึ่งตัว
pub(super) fn body_of(cid: &str) -> String {
    serde_json::json!({ "query": QUERY, "variables": { "id": cid } }).to_string()
}

/// รหัสภายในแบบเติมศูนย์ห้าหลัก ABC-12 → abc00012 · รหัสไม่ใช่ ตัวอักษร-ตัวเลข คืนค่าว่าง
pub(super) fn padded(code: &str) -> String {
    let Some((label, num)) = code.trim().rsplit_once('-') else {
        return String::new();
    };
    if num.is_empty() || label.is_empty() || !num.bytes().all(|c| c.is_ascii_digit()) {
        return String::new();
    }
    format!("{}{num:0>5}", label.to_ascii_lowercase())
}

/// ตัวเลือกรหัสภายในไม่ซ้ำตามลำดับ เติมศูนย์ก่อน แล้วรหัสจากตารางเลขค่าย
pub(super) fn candidates(code: &str, from_table: &[String]) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for c in std::iter::once(padded(code)).chain(from_table.iter().cloned()) {
        if !c.is_empty() && !out.contains(&c) {
            out.push(c);
        }
    }
    out
}

/// ข้อความเมื่อ FANZA ไม่มีเรื่องนี้ บอกรหัสภายในที่ลองไปแล้ว · รหัสวันที่ของค่ายไม่เซ็นเซอร์ไม่มีรหัสภายในให้ลอง (BUGS ข้อ 1520)
pub(super) fn not_sold(tried: &[String]) -> String {
    let base = "FANZA ไม่มีเรื่องนี้ในร้านดิจิทัล";
    if tried.is_empty() {
        base.to_string()
    } else {
        format!("{base} ลองรหัส {}", tried.join(" "))
    }
}

/// ถามด้วยกุญแจ API v3 ของเจ้าของ
pub(super) type ByKey<'a> = &'a dyn Fn() -> Result<JavMeta, String>;

/// ถามช่องทางใหม่ทีละรหัส ไม่ได้ค่อยใช้กุญแจ · `more` รหัสที่เว็บอื่นช่วยบอก
/// ช่องทางใหม่ล่มหรือปฏิเสธคือตอนที่กุญแจมีประโยชน์ที่สุด เดิมเลิกตั้งแต่ตรงนั้น (BUGS ข้อ 1526)
pub(super) fn any_way(
    first: &[String],
    more: &dyn Fn(&[String]) -> Vec<String>,
    ask: &dyn Fn(&str) -> Result<Option<JavMeta>, String>,
    by_key: Option<ByKey>,
) -> Result<JavMeta, String> {
    let (mut tried, mut why): (Vec<String>, Vec<String>) = (vec![], vec![]);
    for late in [false, true] {
        // ต่อไม่ติดหรือโดนปฏิเสธ รหัสอื่นก็เหมือนกัน ไปใช้กุญแจเลย
        if !why.is_empty() {
            break;
        }
        let cids = if late { more(&tried) } else { first.to_vec() };
        for cid in cids {
            match ask(&cid) {
                Ok(Some(m)) => return Ok(m),
                Ok(None) => tried.push(cid),
                Err(e) => {
                    why.push(e);
                    break;
                }
            }
        }
    }
    if why.is_empty() {
        why.push(not_sold(&tried));
    }
    if let Some(by_key) = by_key {
        match by_key() {
            Ok(m) => return Ok(m),
            Err(e) => why.push(format!("ถามด้วยกุญแจ {e}")),
        }
    }
    Err(why.join(" · "))
}

/// รหัสที่ r18.dev บอก ลองทั้งตรงตัวกับแบบเติมศูนย์ห้าหลักท้ายรหัส · ตัดตัวที่ลองไปแล้ว
pub(super) fn from_r18(cid: &str, tried: &[String]) -> Vec<String> {
    let digits = cid.len() - cid.trim_end_matches(|c: char| c.is_ascii_digit()).len();
    let (head, num) = cid.split_at(cid.len() - digits);
    let pad = if digits > 0 {
        format!("{head}{num:0>5}")
    } else {
        String::new()
    };
    let mut out: Vec<String> = vec![];
    for c in [cid.to_string(), pad] {
        if !c.is_empty() && !tried.contains(&c) && !out.contains(&c) {
            out.push(c);
        }
    }
    out
}

/// วันที่สิบตัว · เวลาสากลลงท้าย Z บวก 9 ชั่วโมงเป็นเวลาญี่ปุ่นก่อน (FANZA ให้ 15:00Z ของวันก่อน = เที่ยงคืนญี่ปุ่น)
pub(super) fn jst_day(s: &str) -> String {
    let t = s.trim();
    let utc = t.ends_with('Z') && t.get(10..11) == Some("T");
    let (Some(d), true) = (t.get(..10), utc) else {
        return t.replace('/', "-").chars().take(10).collect();
    };
    let hour: u32 = t.get(11..13).and_then(|h| h.parse().ok()).unwrap_or(0);
    if hour + 9 < 24 {
        return d.to_string();
    }
    next_day(d).unwrap_or_else(|| d.to_string())
}

/// วันถัดไปของ ปปปป-ดด-วว ตามปฏิทินสากล
fn next_day(d: &str) -> Option<String> {
    let mut it = d.split('-').map(|x| x.parse::<u32>().ok());
    let (y, m, day) = (it.next()??, it.next()??, it.next()??);
    let leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
    let last = match m {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    let (y, m, day) = if day < last {
        (y, m, day + 1)
    } else if m < 12 {
        (y, m + 1, 1)
    } else {
        (y + 1, 1, 1)
    };
    Some(format!("{y:04}-{m:02}-{day:02}"))
}

/// แกะคำตอบ · ได้เรื่องที่รหัสตรงคืนข้อมูล · ไม่มีเรื่องนี้หรือรหัสไม่ตรงคืน None · อ่านไม่ได้หรือเว็บตอบข้อผิดพลาดคืน Err
pub(super) fn parse(text: &str, movie_id: &str, code: &str) -> Result<Option<JavMeta>, String> {
    let v: Value = serde_json::from_str(text).map_err(|e| format!("FANZA ตอบข้อมูลที่อ่านไม่ได้ {e}"))?;
    if let Some(err) = v
        .get("errors")
        .and_then(Value::as_array)
        .and_then(|a| a.first())
    {
        return Err(format!("FANZA ตอบข้อผิดพลาด {}", jstr(err, "message")));
    }
    let Some(c) = v.pointer("/data/ppvContent").filter(|c| c.is_object()) else {
        return Ok(None);
    };
    if !jstr(c, "makerContentId").eq_ignore_ascii_case(code.trim()) {
        return Ok(None);
    }
    let names = |k: &str| -> Vec<String> {
        c.get(k)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .map(|x| jstr(x, "name"))
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default()
    };
    let one = |k: &str| c.get(k).map(|x| jstr(x, "name")).unwrap_or_default();
    let actresses = c
        .get("actresses")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter(|x| !jstr(x, "name").is_empty())
                .map(|x| Actress {
                    name: jstr(x, "name"),
                    kanji: jstr(x, "name"),
                    kana: jstr(x, "nameRuby"),
                    thumb: jstr(x, "imageUrl"),
                    ..Default::default()
                })
                .collect()
        })
        .unwrap_or_default();
    let released = Some(jstr(c, "makerReleasedAt"))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| jstr(c, "deliveryStartDate"));
    let runtime = c
        .get("duration")
        .and_then(Value::as_f64)
        .filter(|s| s.is_finite() && *s > 0.0)
        .map(|s| format!("{}", (s / 60.0).round()))
        .unwrap_or_default();
    Ok(Some(JavMeta {
        movie_id: movie_id.to_string(),
        code: code.trim().to_ascii_uppercase(),
        title_orig: jstr(c, "title"),
        plot: strip_tags(&jstr(c, "description")),
        release_date: jst_day(&released),
        runtime,
        studio: one("maker"),
        label: one("label"),
        series: one("series"),
        director: names("directors").join(", "),
        actresses,
        tags: names("genres"),
        cover_url: c
            .pointer("/packageImage/largeUrl")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string(),
        source: "FANZA".into(),
        ..Default::default()
    }))
}

/// ข้อความเมื่อเว็บไม่ยอมตอบ ชี้ให้เปิด VPN ญี่ปุ่น (พี่กันสั่ง "เเละเตือนด้วย ถ้าไม่ใช่ ip ญี่ปุ่น ให้เราเปิด vpn" BUGS ข้อ 941)
pub(super) fn net_hint(err: &str) -> String {
    let low = err.to_ascii_lowercase();
    let refused = matches!(super::pace::http_status(err), Some(403 | 451));
    if refused || low.contains("forbidden") || low.contains("not available") {
        return format!("FANZA ไม่ตอบ อาจเพราะไม่ได้ออกเน็ตจากญี่ปุ่น เปิด VPN ญี่ปุ่นแล้วลองใหม่ ({err})");
    }
    err.to_string()
}

#[cfg(test)]
#[path = "fetch_fanza_tests.rs"]
mod tests;
