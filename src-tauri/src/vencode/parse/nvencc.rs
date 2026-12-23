//! อ่านบรรทัดของ NVEncC QSVEncC VCEEncC (BUGS ข้อ 1075)
//! ชื่อที่ตรงกับตัวเลือกของ ffmpeg อ่านจาก src/lib/encode/data/params/gpu.json ชุดเดียวกับคู่มือ ที่นี่มีเฉพาะค่าที่เขียนไม่เหมือนกัน
use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

use super::super::codecs::Quality;
use super::colors::{self, Tag};
use super::fill::{FILE_WHY, FILTER_WHY, Fill, on_card, unknown_encoder};
use super::rates::Unit;

#[derive(Deserialize)]
struct Sheet {
    items: Vec<Item>,
}

#[derive(Deserialize)]
struct Item {
    name: String,
    /// ชื่อโปรแกรมกับตัวเลือกของ ffmpeg ที่ตรงกัน
    #[serde(default)]
    ffmpeg: HashMap<String, String>,
}

/// ชื่อค่ากับตัวเลือกของ ffmpeg ของแต่ละโปรแกรม · ค่าที่ ffmpeg ไม่มีได้ว่าง
static PAIRS: LazyLock<HashMap<String, HashMap<String, String>>> = LazyLock::new(|| {
    let text = include_str!("../../../../src/lib/encode/data/params/gpu.json");
    // ไฟล์ฝังมากับโปรแกรมและมีเทสคุม
    let items = serde_json::from_str::<Sheet>(text).map_or_else(|_| vec![], |s| s.items);
    items.into_iter().map(|i| (i.name, i.ffmpeg)).collect()
});

fn tool_of(card: &str) -> &'static str {
    match card {
        "NVIDIA" => "NVEncC",
        "AMD" => "VCEEncC",
        _ => "QSVEncC",
    }
}

/// สวิตช์ที่ไม่มีค่าตามหลัง
const ALONE: &[&str] = &[
    "lossless",
    "no-i-adapt",
    "no-b-adapt",
    "strict-gop",
    "weightp",
    "nonrefp",
    "unidirectb",
    "aq",
    "aq-temporal",
    "cabac",
    "cavlc",
    "bluray",
    "aud",
    "pic-struct",
    "repeat-headers",
    "avhw",
    "avsw",
    "y4m",
    "raw",
    "ssim",
    "psnr",
    "chapter-copy",
];

fn long(short: &str) -> &str {
    match short {
        "c" => "codec",
        "i" => "input",
        "o" => "output",
        "u" => "preset",
        "d" => "device",
        "b" => "bframes",
        other => other,
    }
}

/// คำที่สองฝั่งเรียกไม่เหมือนกัน
fn word<'a>(name: &str, value: &'a str) -> &'a str {
    match (name, value) {
        ("tune", "lowlatency") => "ll",
        ("tune", "ultralowlatency") => "ull",
        ("multipass", "none") => "disabled",
        ("multipass", "2pass-quarter") => "qres",
        ("multipass", "2pass-full") => "fullres",
        ("bref-mode", "auto") => "-1",
        _ => value,
    }
}

pub fn read(card: &str, words: &[String], fill: &mut Fill) {
    fill.rates.whole = true;
    let mut found: Vec<(String, Option<&str>, String)> = vec![];
    let mut rest = words.iter().peekable();
    while let Some(w) = rest.next() {
        let Some(body) = w.strip_prefix('-').filter(|b| !b.is_empty()) else {
            found.push((String::new(), None, w.clone()));
            continue;
        };
        let name = body
            .strip_prefix('-')
            .unwrap_or_else(|| long(body))
            .to_string();
        let value = if ALONE.contains(&name.as_str()) {
            None
        } else {
            rest.next_if(|n| !n.starts_with('-') || n.parse::<f64>().is_ok())
        };
        let shown = value.map_or_else(|| w.clone(), |v| format!("{w} {v}"));
        found.push((name, value.map(String::as_str), shown));
    }
    let format = found
        .iter()
        .rev()
        .find(|f| f.0 == "codec")
        .and_then(|f| f.1);
    let format = format.unwrap_or("h264");
    let Some(codec) = on_card(card, format) else {
        fill.leave(
            &words.join(" "),
            &unknown_encoder(&format!("{card} {format}")),
        );
        return;
    };
    fill.turn_to(codec, true);
    for (name, value, shown) in &found {
        if name != "codec" {
            one(card, name, *value, shown, fill);
        }
    }
}

fn one(card: &str, name: &str, value: Option<&str>, shown: &str, fill: &mut Fill) {
    let given = value.unwrap_or_default();
    match name {
        "vbr" | "cbr" => return fill.bitrate(given, Unit::Kilobits, shown),
        "qvbr" | "vbr-quality" | "icq" => return fill.quality(given, shown),
        "cqp" => return cqp(given, shown, fill),
        "max-bitrate" => return fill.ceiling(given, Unit::Kilobits, shown),
        "vbv-bufsize" => return fill.buffer(given, Unit::Kilobits, shown),
        "output-depth" => {
            return match given.parse() {
                Ok(bits) => fill.bits(bits, shown),
                Err(_) => fill.leave(shown, "ใส่ได้เฉพาะตัวเลข"),
            };
        }
        "output-csp" => {
            return match colors::chroma(given) {
                Some(c) => fill.chroma(c, shown),
                None => fill.leave(shown, &format!("ไม่รู้จักสีแบบ {given}")),
            };
        }
        "colorprim" => return fill.color(Tag::Primaries, given, shown),
        "transfer" => return fill.color(Tag::Transfer, given, shown),
        "colormatrix" => return fill.color(Tag::Matrix, given, shown),
        "colorrange" => return fill.color(Tag::Range, given, shown),
        "lossless" => {
            fill.rates.exact = Some(shown.into());
            return;
        }
        "cabac" | "cavlc" => return fill.set("coder", Some(name), shown),
        "no-b-adapt" => return fill.set("b_adapt", Some("0"), shown),
        _ if name.starts_with("vpp-") => return fill.leave(shown, FILTER_WHY),
        _ => {}
    }
    let tool = tool_of(card);
    let Some(item) = PAIRS.get(name) else {
        let why = if name.is_empty() {
            FILE_WHY.to_string()
        } else {
            format!("โปรแกรมไม่รู้จักค่านี้ของ {tool}")
        };
        return fill.leave(shown, &why);
    };
    let options: Vec<&str> = item
        .get(tool)
        .map(|o| {
            o.split_whitespace()
                .map(|w| w.trim_start_matches('-'))
                .collect()
        })
        .unwrap_or_default();
    match options.as_slice() {
        [] if fill.fields.is_some_and(|f| f.get(name).is_some()) => fill.set(name, value, shown),
        [] => fill.leave(shown, FILE_WHY),
        [option] => fill.set(option, value.map(|v| word(name, v)), shown),
        // หนึ่งค่าแยกเป็นหลายตัว เช่น QP ของเฟรม I P B · ตัวหลังที่ไม่ได้เขียนใช้ตัวก่อนหน้า
        many => {
            let parts: Vec<&str> = given.split(':').collect();
            for (i, option) in many.iter().enumerate() {
                let v = parts.get(i).or(parts.last()).copied();
                fill.set(option, v, shown);
            }
        }
    }
}

/// QP คงที่ · โปรแกรมใช้แบบเดียวกันเฉพาะ AMD ยี่ห้ออื่นคุมด้วยเลขคุณภาพคนละมาตรา
fn cqp(value: &str, shown: &str, fill: &mut Fill) {
    if fill.codec.quality != Quality::Amf {
        return fill.leave(
            shown,
            "โปรแกรมคุมคุณภาพของการ์ดนี้ด้วยเลขคุณภาพ ไม่ใช่ QP คงที่ ตั้งเลขเอง",
        );
    }
    let mut frames = value.split(':');
    fill.quality(frames.next().unwrap_or_default(), shown);
    for name in ["qp_p", "qp_b"] {
        if let Some(v) = frames.next() {
            fill.rates.amf.push((name.into(), v.into()));
        }
    }
}
