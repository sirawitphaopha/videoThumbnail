//! ค่าละเอียดของตัวเข้ารหัสเป็นอาร์กิวเมนต์ของ ffmpeg (BUGS ข้อ 1068 · รายงานข้อ 9.4 10.3)
//! ทุกค่าส่งทางไหนอ่านจาก src/lib/encode/data/params ชุดเดียวกับแผงตั้งค่าและคู่มือ ไม่มีรายชื่อซ้ำในโค้ด
//! ok ส่งทาง -x265-params · own ใช้ตัวเลือกของ ffmpeg ใน ffmpegNote · no กับ warn ห้ามใช้ พร้อมเหตุผลในไฟล์เดียวกัน
use std::collections::{BTreeMap, HashMap};
use std::sync::LazyLock;

use serde::Deserialize;

use super::codecs::Codec;
use super::grain;
use super::pieces::{Line, Piece};

#[derive(Deserialize)]
struct Sheet {
    items: Vec<Item>,
}

#[derive(Deserialize)]
struct Item {
    name: String,
    /// ค่าย่อย เช่น alpha ของ deblock ไม่ใช่ชื่อที่ส่งได้
    #[serde(default)]
    sub: Option<String>,
    #[serde(default)]
    ffmpeg: String,
    #[serde(default, rename = "ffmpegNote")]
    note: String,
    /// ชื่อที่ ffmpeg รับจริงเมื่อไม่ตรงกับชื่อค่า ส่งชื่อผิดแล้วค่าไม่มีผลโดยไม่มีอะไรล้ม (BUGS ข้อ 1076)
    #[serde(default, rename = "ffmpegKey")]
    key: Option<String>,
}

#[derive(Clone, Debug, PartialEq)]
enum Route {
    /// ส่งในช่องรวมของตัวเข้ารหัสด้วยชื่อนี้
    Joined(String),
    /// ตัวเลือกของ ffmpeg ที่รับค่าเดียวกัน
    Option(String),
    /// ตัวเลือกของ ffmpeg ที่ค่าตายตัว ใส่เมื่อเปิด เช่น -fastfirstpass 0
    Switch(String, String),
    /// ใช้ไม่ได้ พร้อมเหตุผล
    Never(String),
}

macro_rules! sheet {
    ($name:literal) => {
        (
            $name,
            include_str!(concat!(
                "../../../src/lib/encode/data/params/",
                $name,
                ".json"
            )),
        )
    };
}

static ROUTES: LazyLock<HashMap<&'static str, HashMap<String, Route>>> = LazyLock::new(|| {
    [
        sheet!("x264"),
        sheet!("x265"),
        sheet!("svt-av1"),
        sheet!("aom"),
        sheet!("rav1e"),
        sheet!("vvenc"),
    ]
    .into_iter()
    .map(|(id, text)| {
        // ไฟล์ฝังมากับโปรแกรมและมีเทสคุม อ่านไม่ได้จึงเหลือตารางว่าง ทุกค่าจะขึ้นว่าไม่รู้จักแทนที่จะล้ม
        let items = serde_json::from_str::<Sheet>(text).map_or_else(|_| vec![], |s| s.items);
        let routes = items
            .into_iter()
            .filter(|i| i.sub.is_none())
            .map(|i| (i.name.clone(), route_of(&i)))
            .collect();
        (id, routes)
    })
    .collect()
});

/// ตัวเลือกที่โปรแกรมใส่เองจากช่องอื่น ตั้งซ้ำแล้วคำสั่งขัดกันเอง · ชื่อไม่มีป้ายสตรีม เทียบด้วย base
const MANAGED: [&str; 23] = [
    "-i",
    "-map",
    "-y",
    "-n",
    "-f",
    "-t",
    "-to",
    "-ss",
    "-vf",
    "-filter",
    "-filter_complex",
    "-c",
    "-codec",
    "-vcodec",
    "-pass",
    "-passlogfile",
    "-pix_fmt",
    "-crf",
    "-b",
    "-r",
    "-fps_mode",
    "-enc_time_base",
    "-loglevel",
];

/// ห้ามเฉพาะในช่องพิมพ์ค่าเพิ่ม พร้อมที่ที่ต้องไปตั้งแทน · พิมพ์แล้วทับช่องบนจอ ได้หนังไม่เต็มเรื่อง หรือถูกลบตอนตรวจท้ายงาน
/// (AUDIT encode ข้อ 34)
const ELSEWHERE: [(&[&str], &str); 6] = [
    (&["-s", "-aspect"], "ตั้งที่ ย่อขนาด ในหน้าต่างปรับภาพ"),
    (
        &["-frames", "-vframes", "-fs"],
        "ทำให้ได้หนังไม่เต็มเรื่อง ใช้ช่วงเวลาหรือจำกัดขนาดไฟล์แทน",
    ),
    (
        &[
            "-cq",
            "-qp",
            "-qp_i",
            "-q",
            "-qscale",
            "-global_quality",
            "-rc",
        ],
        "ตั้งที่ คุณภาพ",
    ),
    (&["-maxrate", "-bufsize"], "ตั้งที่ เพดานบิตเรต"),
    (&["-vsync"], "ตั้งที่ เฟรมเรต ในหน้าต่างปรับภาพ"),
    (
        &["-force_key_frames"],
        "ทับเฟรมหลักตรงต้นบทกับรอยต่อท่อนที่โปรแกรมใส่",
    ),
];

/// ชื่อตัวเลือกไม่รวมป้ายสตรีม เช่น -crf:v กับ -b:v:0
fn base(option: &str) -> &str {
    option.split(':').next().unwrap_or(option)
}

fn managed(option: &str) -> bool {
    MANAGED.contains(&base(option))
}

fn route_of(item: &Item) -> Route {
    match item.ffmpeg.as_str() {
        "ok" => Route::Joined(item.key.as_ref().unwrap_or(&item.name).clone()),
        "own" => {
            let mut words = item.note.split_whitespace();
            match (words.next(), words.next(), words.next()) {
                (Some(option), _, _) if managed(option) => {
                    Route::Never("โปรแกรมตั้งให้เองจากช่องอื่น".into())
                }
                (Some(option), None, _) => Route::Option(option.into()),
                (Some(option), Some(value), None) => Route::Switch(option.into(), value.into()),
                _ => Route::Never("โปรแกรมตั้งให้เองจากช่องอื่น".into()),
            }
        }
        "cli" => Route::Never("เป็นเรื่องของไฟล์เข้าออก โปรแกรมจัดการให้เอง".into()),
        _ if item.note.is_empty() => Route::Never("ffmpeg ที่แนบส่งค่านี้ให้ตัวเข้ารหัสไม่ได้".into()),
        _ => Route::Never(item.note.clone()),
    }
}

/// ชื่อตัวเลือกของ ffmpeg ที่ปลอดภัย · กันค่าที่แอบเป็นตัวเลือกอื่น
fn plain_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | ':'))
}

fn route(codec: &Codec, name: &str) -> Route {
    if codec.params_flag.is_none() {
        // ตัวเข้ารหัสที่ไม่มีช่องรวม ชื่อค่าคือชื่อตัวเลือกของ ffmpeg ตรง ๆ
        let option = format!("-{name}");
        return if !plain_name(name) {
            Route::Never("ชื่อค่าใช้ได้แค่ตัวอักษรอังกฤษ ตัวเลข ขีด และขีดล่าง".into())
        } else if managed(&option) {
            Route::Never("โปรแกรมตั้งให้เองจากช่องอื่น".into())
        } else if name == "profile" {
            Route::Option("-profile:v".into())
        } else {
            Route::Option(option)
        };
    }
    // ความเร็วต้องไปทางตัวเลือกของ ffmpeg · ส่งในช่องรวมแล้วตัวเข้ารหัสตั้งค่าอื่นใหม่ทั้งชุดทับคุณภาพที่เลือก
    if name == codec.speed_param {
        return Route::Option(format!("-{name}"));
    }
    // x264 รับ level เป็นชื่อแบบ 4.1 ทั้งสองทาง ใช้ของ ffmpeg ให้ระดับในกล่องไฟล์ตรงกับในภาพ
    if codec.id == "x264" && name == "level" {
        return Route::Option("-level:v".into());
    }
    ROUTES
        .get(codec.id)
        .and_then(|r| r.get(name))
        .cloned()
        .unwrap_or_else(|| Route::Never(format!("{} ไม่มีค่าชื่อนี้", codec.label)))
}

/// ชื่อค่าที่ ffmpeg เรียกด้วยอีกชื่อในช่องรวม เช่น key_frame_interval ของ rav1e คือ keyint
pub fn name_of_key(codec: &Codec, key: &str) -> Option<&'static str> {
    let routes = ROUTES.get(codec.id)?;
    routes
        .iter()
        .find(|(name, r)| *name != key && matches!(r, Route::Joined(k) if k == key))
        .map(|(name, _)| name.as_str())
}

/// ชื่อค่าที่ส่งทางตัวเลือกนี้ของ ffmpeg กับค่าที่แปลแล้ว เช่น -fastfirstpass 0 คือ slow-firstpass 1
pub fn by_option(codec: &Codec, option: &str, value: &str) -> Option<(&'static str, String)> {
    let routes = ROUTES.get(codec.id)?;
    let same = |full: &str| full.split(':').next() == Some(option);
    let direct = routes
        .iter()
        .filter(|(_, r)| matches!(r, Route::Option(o) if same(o)))
        .map(|(name, _)| name.as_str())
        .min();
    if let Some(name) = direct {
        return Some((name, value.into()));
    }
    let (name, fixed) = routes
        .iter()
        .filter_map(|(name, r)| match r {
            Route::Switch(o, fixed) if same(o) => Some((name.as_str(), fixed)),
            _ => None,
        })
        .min()?;
    Some((name, u8::from(value == fixed).to_string()))
}

/// เหตุที่ส่งค่านี้ให้ตัวเข้ารหัสไม่ได้
pub fn why_not(codec: &Codec, name: &str) -> Option<String> {
    match route(codec, name) {
        Route::Never(why) => Some(why),
        _ => None,
    }
}

/// ค่าที่ใช้ไม่ได้ ชื่อกับเหตุผล
#[cfg(test)]
pub fn refused(codec: &Codec, params: &BTreeMap<String, String>) -> Vec<(String, String)> {
    params
        .keys()
        .filter_map(|name| Some((name.clone(), why_not(codec, name)?)))
        .collect()
}

/// ค่าตัวนี้ไปในช่องรวมของตัวเข้ารหัส เช่น -x265-params
pub fn is_joined(codec: &Codec, name: &str) -> bool {
    matches!(route(codec, name), Route::Joined(_))
}

/// เติมค่าทุกตัวลงคำสั่ง · more คือค่าที่โปรแกรมเติมเองในช่องรวม เช่น lossless=1 · field_of บอกช่องบนจอของค่าแต่ละชื่อ
pub fn add(
    line: &mut Line,
    codec: &Codec,
    params: &BTreeMap<String, String>,
    more: &[(&str, &str)],
    field_of: &dyn Fn(&str) -> String,
) {
    let mut joined = vec![];
    let pair = |key: &str, value: &str| format!("{key}={}", escape(value));
    for (name, value) in params {
        let value = grain::sent(value);
        match route(codec, name) {
            Route::Joined(key) => joined.push((name.as_str(), pair(&key, &value))),
            Route::Option(option) => line.from(&field_of(name), [option, value.into()]),
            Route::Switch(option, fixed) if is_on(&value) => {
                line.from(&field_of(name), [option, fixed]);
            }
            Route::Switch(..) | Route::Never(_) => {}
        }
    }
    joined.extend(more.iter().map(|(n, v)| (*n, pair(n, v))));
    let Some(flag) = codec.params_flag.filter(|_| !joined.is_empty()) else {
        return;
    };
    let mut spans = vec![];
    for (name, text) in joined {
        if !spans.is_empty() {
            spans.push(Piece::new(":", ""));
        }
        spans.push(Piece::new(text, field_of(name)));
    }
    line.own([flag.to_string()]);
    line.shared(spans);
}

fn is_on(value: &str) -> bool {
    !matches!(value.trim(), "" | "0" | "false" | "no" | "off")
}

/// ffmpeg แบ่งค่าด้วย : เลขอย่าง deblock=-1:-1 ต้องกันไว้ด้วยแบ็กสแลช (ลองแล้วทั้ง x264 และ x265 ได้ค่าครบสองตัว)
fn escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for c in value.chars() {
        if matches!(c, '\\' | '\'' | ':') {
            out.push('\\');
        }
        out.push(c);
    }
    out
}

/// แยกค่าที่พิมพ์เพิ่มเองของ ffmpeg
pub fn split_extra(text: &str) -> Result<Vec<String>, String> {
    let words = split_words(text)?;
    check_extra(&words)?;
    Ok(words)
}

/// แยกข้อความเป็นคำ เครื่องหมายคำพูดครอบค่าที่มีเว้นวรรคได้
pub fn split_words(text: &str) -> Result<Vec<String>, String> {
    let mut words = vec![];
    let mut word = String::new();
    let mut quote = None;
    let mut started = false;
    for c in text.chars() {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => word.push(c),
            None if matches!(c, '"' | '\'') => {
                quote = Some(c);
                started = true;
            }
            None if c.is_whitespace() => {
                if started || !word.is_empty() {
                    words.push(std::mem::take(&mut word));
                }
                started = false;
            }
            None => word.push(c),
        }
    }
    if quote.is_some() {
        return Err("เครื่องหมายคำพูดเปิดไว้แล้วไม่ได้ปิด".into());
    }
    if started || !word.is_empty() {
        words.push(word);
    }
    Ok(words)
}

/// คำที่ไม่ได้ตามหลังตัวเลือก ffmpeg จะถือว่าเป็นชื่อไฟล์ปลายทางอีกไฟล์
fn check_extra(words: &[String]) -> Result<(), String> {
    let mut after_option = false;
    for w in words {
        // เลขติดลบเป็นค่า ไม่ใช่ตัวเลือก
        if w.starts_with('-') && w.parse::<f64>().is_err() {
            if managed(w) {
                return Err(format!("{w} โปรแกรมตั้งให้เองจากช่องอื่น"));
            }
            if let Some((_, instead)) = ELSEWHERE.iter().find(|(all, _)| all.contains(&base(w))) {
                return Err(format!("{w} ใช้ในช่องนี้ไม่ได้ {instead}"));
            }
            after_option = true;
        } else if after_option {
            after_option = false;
        } else {
            return Err(format!("{w} ไม่ได้อยู่หลังตัวเลือก ค่าทุกตัวต้องขึ้นต้นด้วยขีด เช่น -g 240"));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "params_tests.rs"]
mod tests;
