//! ข้อความที่ x264 กับ x265 ฝังในไฟล์ แบบที่ MediaInfo แสดงใน Encoding settings (BUGS ข้อ 1075 · รายงานข้อ 4.7 7.3.5)
//! ในนั้นมีครบทุกค่ารวมที่ไม่ได้ตั้ง ใส่ทั้งหมดแล้วอ่านไม่รู้เรื่องว่าคนทำตั้งอะไร จึงหา preset กับ tune ที่ใกล้ที่สุด แล้วใส่เฉพาะที่ต่าง
//! ฝั่งสคริปต์อ่านข้อความเดียวกันที่ scripts/make-encode-fields/embedded.mjs ตอนเก็บค่าตั้งต้น แก้กติกาที่นี่ดูที่นั่นด้วย
use std::ffi::OsStr;
use std::path::Path;

use serde::Serialize;
use serde_json::Value;

use super::super::codecs::{self, Codec};
use super::super::fields::Fields;
use super::super::source::PROBE_TIMEOUT;
use super::super::spec::{EncodeSpec, VideoSpec};
use super::embedded_step::{OF_FILM, Step, Values, x264, x265};
use super::fill::Fill;
use super::{Left, Parsed, Taken};
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};
use crate::media::encinfo::enc_info;

const DERIVED_WHY: &str = "ตัวเข้ารหัสคิดเองจากเครื่องหรือจากค่าอื่น ไม่ต้องตั้ง";
const FILM_WHY: &str = "เป็นเรื่องของหนังไฟล์นั้น ไม่ใช่วิธีเข้ารหัส ใช้ตามต้นฉบับของเรื่องที่จะแปลง";

/// ค่าที่อ่านจากไฟล์ คำตอบของ venc_embedded
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Embedded {
    pub encoder: String,
    pub version: String,
    pub text: String,
    pub spec: EncodeSpec,
    pub taken: Vec<Taken>,
    pub left: Vec<Left>,
}

/// open คือชุดที่เปิดอยู่
pub fn of_file(tools: &Path, path: &Path, open: EncodeSpec) -> Result<Embedded, String> {
    if !path.is_file() {
        return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into());
    }
    let args = [OsStr::new("--Output=JSON"), path.as_os_str()];
    let out = run_tool_timeout(tools, "MediaInfo", args, PROBE_TIMEOUT)?;
    if !tool_succeeded("MediaInfo", &out.status) {
        return Err(format!(
            "อ่านไฟล์นี้ไม่ได้ {}",
            output_fail("MediaInfo", &out, true)
        ));
    }
    let j: Value =
        serde_json::from_slice(&out.stdout).map_err(|_| "อ่านผลของ MediaInfo ไม่ได้".to_string())?;
    let track = |kind: &str| {
        let all = j["media"]["track"].as_array()?;
        all.iter().find(|t| t["@type"] == kind)
    };
    let video = track("Video").ok_or("ไฟล์นี้ไม่มีภาพ")?;
    let info = enc_info(track("General").unwrap_or(&Value::Null), video);
    let library = info.library.unwrap_or_default();
    let (Some(text), Some(codec)) = (info.settings, by_library(&library)) else {
        return Err(nothing_inside(&library));
    };
    let version = library
        .split_once(' ')
        .map_or("", |(_, v)| v.trim_start_matches("- "));
    let made = values_of(codec, &text, open);
    Ok(Embedded {
        encoder: codec.id.into(),
        version: version.into(),
        text,
        spec: made.spec,
        taken: made.taken,
        left: made.left,
    })
}

/// รู้จากไฟล์แล้วว่าเป็นค่าของตัวไหน อ่านตรง ๆ · ให้ตัวเดาว่าเป็นข้อความแบบไหนอ่านแล้วชื่อ x264 ถูกมองเป็นบรรทัดคำสั่ง ค่าหายทุกตัว
/// ในไฟล์มีครบแค่ค่าของตัวเข้ารหัส เรื่องอื่นของชุดที่เปิดอยู่ เช่นแปลง HDR เครื่องเล่น บิต และสี คงไว้ (BUGS ข้อ 1235)
pub(super) fn values_of(codec: &'static Codec, text: &str, mut open: EncodeSpec) -> Parsed {
    open.video.rate = VideoSpec::default().rate;
    open.video.extra.clear();
    let was = codecs::find(&open.video.encoder).unwrap_or(codec);
    let mut fill = Fill::new(open, was);
    fill.turn_to(codec, true);
    read(text, &mut fill);
    fill.done()
}

fn nothing_inside(library: &str) -> String {
    if library.is_empty() {
        "ไฟล์นี้ไม่มีค่าของตัวเข้ารหัสฝังไว้ มีเฉพาะไฟล์ที่ทำจาก x264 หรือ x265 และไม่ได้ถูกลบออก".into()
    } else {
        format!("ไฟล์นี้ทำจาก {library} ซึ่งไม่ได้ฝังค่าที่ใช้ไว้ในไฟล์ มีเฉพาะ x264 กับ x265 ที่ฝัง")
    }
}

fn by_library(text: &str) -> Option<&'static Codec> {
    let word = text.split_whitespace().next()?.to_lowercase();
    ["x264", "x265"]
        .into_iter()
        .find(|id| word.starts_with(id))
        .and_then(codecs::find)
}

/// ข้อความนี้เป็นค่าที่ตัวไหนฝัง · ดูจากชื่อ ไม่มีชื่อดูจากค่าที่มีเฉพาะตัวนั้น
pub fn whose(text: &str) -> Option<&'static Codec> {
    if text.contains("cabac=") && text.contains("analyse=") {
        return codecs::find("x264");
    }
    (text.contains("cpuid=") || (text.contains("wpp") && text.contains("ctu=")))
        .then(|| codecs::find("x265"))?
}

/// แยกเป็นชื่อกับค่า · wpp คือเปิด no-pmode คือปิด
fn items(text: &str) -> Vec<(&str, &str)> {
    // ข้อความดิบในไฟล์มีคำนำหน้า options:
    let text = text.rsplit_once("options:").map_or(text, |(_, t)| t);
    text.split_whitespace()
        .filter(|w| *w != "/")
        .filter_map(|w| match w.split_once('=') {
            Some((name, value)) => Some((name, value)),
            None if w.contains(|c: char| !(c.is_ascii_alphanumeric() || "-_".contains(c))) => None,
            None => Some(w.strip_prefix("no-").map_or((w, "1"), |name| (name, "0"))),
        })
        .collect()
}

pub fn read(text: &str, fill: &mut Fill) {
    let all = items(text);
    if all.is_empty() {
        return fill.leave(text, "อ่านเป็นชื่อกับค่าไม่ได้");
    }
    let table = match fill.codec.id {
        "x264" => x264,
        "x265" => x265,
        _ => {
            for (name, value) in all {
                fill.set(name, Some(value), &format!("{name}={value}"));
            }
            return;
        }
    };
    let Some(fields) = fill.fields else { return };
    let given: Values = all
        .iter()
        .map(|(n, v)| ((*n).to_string(), (*v).to_string()))
        .collect();
    let mut set = Values::new();
    let mut asked = Values::new();
    for (name, value) in &all {
        let shown = format!("{name}={value}");
        match table(name, value, &given) {
            Step::Set(pairs) => {
                for (n, v) in pairs {
                    set.insert(own_name(fields, n), short(&v));
                }
            }
            Step::Asked => {
                asked.insert((*name).into(), short(value));
            }
            Step::Rate(name, value) => fill.set(name, Some(&value), &shown),
            Step::Lossless => fill.rates.exact = Some(shown),
            Step::Film => fill.leave(&shown, FILM_WHY),
            Step::Passes(n) => fill.passes(n, true, &shown),
            Step::Skip => {}
            Step::Derived => fill.leave(&shown, DERIVED_WHY),
        }
    }
    // ค่าภายในที่ไม่มีช่องให้ตั้ง
    set.retain(|name, value| {
        let has = fields.get(name).is_some();
        if !has {
            fill.leave(&format!("{name}={value}"), DERIVED_WHY);
        }
        has
    });
    // ข้อความนี้บอกครบทุกค่า ค่าที่ตั้งไว้เดิมจึงไม่เหลือ
    fill.spec.video.params.clear();
    let (speed, tune) = nearest(fill, &set);
    let usual = fields.values(&speed, &tune);
    fill.set("preset", Some(&speed), &speed);
    if !tune.is_empty() {
        fill.set("tune", Some(&tune), &tune);
    }
    for (name, value) in set.iter().filter(|(n, v)| usual.get(*n) != Some(*v)) {
        let shown = format!("{name}={value}");
        if OF_FILM.contains(&name.as_str()) {
            fill.leave(&shown, FILM_WHY);
        } else {
            fill.set(name, Some(value), &shown);
        }
    }
    for (name, value) in &asked {
        fill.set(name, Some(value), &format!("{name}={value}"));
    }
}

/// ชื่อช่องของค่าที่ฝัง · x264 เขียนขีดล่าง ค่าที่เขียนเฉพาะตอนตั้ง เช่น slice_max_size ไม่มีในตารางที่เก็บจากไฟล์ปกติ
fn own_name(fields: &Fields, name: String) -> String {
    if let Some(known) = fields.embedded.get(&name) {
        return known.clone();
    }
    let dashed = name.replace('_', "-");
    if fields.exact(&name).is_none() && fields.exact(&dashed).is_some() {
        dashed
    } else {
        name
    }
}

/// preset กับ tune ที่เหลือช่องให้ตั้งเองน้อยที่สุด · tune นับเป็นหนึ่งช่องด้วย ค่าเดียวที่บังเอิญตรงจึงไม่ได้ tune ที่คนไม่ได้ตั้ง
/// เท่ากันเอาแบบไม่มี tune และเร็วกว่า
fn nearest(fill: &Fill, set: &Values) -> (String, String) {
    let Some(fields) = fill.fields else {
        return Default::default();
    };
    let tunes = std::iter::once("").chain(fill.codec.tunes.iter().copied());
    let mut best = (usize::MAX, "medium", "");
    for tune in tunes {
        for speed in fill.codec.presets {
            let usual = fields.values(speed, tune);
            let off = set
                .iter()
                .filter(|(n, v)| usual.get(*n).is_some_and(|u| u != *v))
                .count()
                + usize::from(!tune.is_empty());
            if off < best.0 {
                best = (off, speed, tune);
            }
        }
    }
    (best.1.into(), best.2.into())
}

/// เลขไม่มีศูนย์ท้าย 1.40 เป็น 1.4 แบบเดียวกับค่าตั้งต้นที่เก็บไว้
fn short(value: &str) -> String {
    let one = |n: &str| match n.parse::<f64>() {
        Ok(v) if n.contains('.') && v.is_finite() => format!("{v}"),
        _ => n.to_string(),
    };
    value.split(':').map(one).collect::<Vec<_>>().join(":")
}
