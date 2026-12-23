//! อ่านบรรทัดของตัวเข้ารหัสเอง x264 x265 SvtAv1EncApp aomenc rav1e vvencapp (BUGS ข้อ 1075)
//! สวิตช์ไม่มีค่าตามหลังใน x264 x265 rav1e · SVT-AV1 กับ VVenC ใส่ 0 หรือ 1 ตามหลัง · aomenc ใส่ด้วย =
use super::super::fields::{Kind, Usable};
use super::fill::{FILE_WHY, Fill};
use super::names;
use super::rates::Unit;

/// ชื่อย่อขีดเดียวของแต่ละตัว
fn long(encoder: &str, short: &str) -> Option<&'static str> {
    Some(match (encoder, short) {
        ("x264" | "x265" | "aom" | "rav1e" | "vvenc", "o") => "output",
        ("x264" | "x265" | "rav1e", "I") => "keyint",
        ("x264" | "x265" | "rav1e", "i") => "min-keyint",
        ("x264" | "x265", "b") => "bframes",
        ("x264" | "x265", "m") => "subme",
        ("x264" | "x265" | "vvenc" | "svt-av1", "q") => "qp",
        ("x264", "r") => "ref",
        ("x264", "f") => "deblock",
        ("x264" | "rav1e" | "vvenc", "B") | ("rav1e" | "vvenc", "b") => "bitrate",
        ("x264", "p") => "pass",
        ("x264", "A") => "partitions",
        ("x264", "w") => "weightb",
        ("x264", "t") => "trellis",
        ("x264", "8") => "8x8dct",
        ("x265", "p") => "preset",
        ("x265", "t") => "tune",
        ("x265", "F") => "frame-threads",
        ("x265", "s") => "ctu",
        ("x265", "w") => "weightp",
        ("x265", "D") => "output-depth",
        ("x265", "P") => "profile",
        ("aom", "p") | ("vvenc", "p") => "passes",
        ("aom" | "vvenc", "t") => "threads",
        ("aom", "b") => "bit-depth",
        ("rav1e", "s") => "speed",
        ("vvenc", "ip") => "intraperiod",
        ("vvenc", "rs") => "refreshsec",
        ("vvenc", "g") => "gopsize",
        ("vvenc", "c") => "format",
        _ => return None,
    })
}

pub fn read(words: &[String], fill: &mut Fill) {
    let id = fill.codec.id;
    fill.rates.whole = true;
    // vvencapp รับบิตเรตเป็นบิต ตัวอื่นเป็นกิโลบิต
    let unit = if id == "vvenc" {
        Unit::Bits
    } else {
        Unit::Kilobits
    };
    let before = std::mem::replace(&mut fill.unit, unit);
    let mut rest = words.iter().peekable();
    while let Some(word) = rest.next() {
        let Some(body) = word.strip_prefix('-').filter(|b| !b.is_empty()) else {
            fill.leave(word, FILE_WHY);
            continue;
        };
        let body = body.strip_prefix('-').map_or_else(
            || long(id, body).map_or_else(|| word.clone(), String::from),
            String::from,
        );
        let (name, given) = match body.split_once('=') {
            Some((name, value)) => (name.to_string(), Some(value.to_string())),
            None => (body, None),
        };
        let inline = given.is_some();
        let value = given.or_else(|| {
            let next = rest.peek()?;
            takes(fill, &name, next).then(|| (*next).clone())
        });
        let shown = if inline || value.is_none() {
            word.clone()
        } else {
            rest.next();
            format!("{word} {}", value.as_deref().unwrap_or_default())
        };
        one(&name, value.as_deref(), &shown, fill);
    }
    fill.unit = before;
}

/// คำถัดไปเป็นค่าของตัวเลือกนี้ไหม
fn takes(fill: &Fill, name: &str, next: &str) -> bool {
    let hit = fill
        .fields
        .and_then(|f| names::resolve(fill.codec, f, name, None));
    match hit {
        Some(_) if name.starts_with("no-") => false,
        // SVT-AV1 กับ VVenC ทุกตัวเลือกมีค่าตามหลัง
        Some(h)
            if h.field.kind == Kind::Switch && !matches!(fill.codec.id, "svt-av1" | "vvenc") =>
        {
            matches!(next, "0" | "1")
        }
        // เลขติดลบเป็นค่า · ขีดเดียวคือท่อ
        Some(h) if h.field.usable == Usable::Yes => {
            !next.starts_with('-') || next.contains(|c: char| c.is_ascii_digit())
        }
        _ => next == "-" || !next.starts_with('-'),
    }
}

fn one(name: &str, value: Option<&str>, shown: &str, fill: &mut Fill) {
    match (fill.codec.id, name, value) {
        ("x264", "qp", Some("0")) => fill.rates.exact = Some(shown.into()),
        // วิธีคุมบิตเรตบอกตรง ๆ ว่าเลขคุณภาพมีผลไหม
        ("aom", "end-usage", Some("vbr" | "cbr" | "0" | "1"))
        | ("svt-av1", "rc", Some("1" | "2")) => fill.rates.by_bitrate = true,
        ("aom", "end-usage", Some(_)) | ("svt-av1", "rc", Some("0")) => {}
        ("aom", "i420" | "i422" | "i444", None) => {
            fill.chroma(name.trim_start_matches('i'), shown);
        }
        _ => fill.set(name, value, shown),
    }
}
