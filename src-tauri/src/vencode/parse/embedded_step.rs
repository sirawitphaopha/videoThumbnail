//! ค่าที่ x264 กับ x265 ฝังในไฟล์แต่ละตัวคือช่องไหนบนจอ (BUGS ข้อ 1075) · แยกจาก embedded.rs ที่หา preset กับเติมช่อง
//! ตัวเข้ารหัสฝังค่าหลังปรับแล้ว และเขียนบางค่าเป็นเลขหรือชื่ออื่น ที่นี่แปลงกลับเป็นแบบที่คนทำตั้ง
use std::collections::BTreeMap;

pub type Values = BTreeMap<String, String>;

/// 🔴 ช่องที่บอกเรื่องของหนังไฟล์นั้น ไม่ใช่วิธีเข้ารหัส เอามาใช้กับหนังเรื่องอื่นแล้วสีเพี้ยน ภาพยืด หรือจอสลับเส้นผิด (AUDIT encode ข้อ 4)
pub const OF_FILM: [&str; 26] = [
    "mastering-display",
    "cll",
    "master-display",
    "max-cll",
    "hdr10",
    "hdr10-opt",
    "dhdr10-opt",
    "dolby-vision-profile",
    "atc-sei",
    "alternative-transfer",
    "min-luma",
    "max-luma",
    "chromaloc",
    "video-signal-type-preset",
    "videoformat",
    "overscan",
    "sar",
    "display-window",
    "crop-rect",
    "frame-packing",
    "pic-struct",
    "interlace",
    "field",
    "tff",
    "bff",
    "pulldown",
];

/// ค่าที่ฝังหนึ่งตัวแปลว่าอะไร
pub enum Step {
    Set(Vec<(String, String)>),
    /// คนทำตั้งเองแน่นอน ลงช่องแม้เท่ากับค่าตั้งต้น
    Asked,
    /// ค่าหลักของงาน ผ่านช่องที่ผูกไว้
    Rate(&'static str, String),
    Lossless,
    /// เรื่องของหนังไฟล์นั้น เช่นสี
    Film,
    Passes(&'static str),
    /// ไม่มีผลหรือซ้ำกับตัวอื่น
    Skip,
    /// ตัวเข้ารหัสคิดเอง
    Derived,
}

fn same(name: &str, value: &str) -> Step {
    Step::Set(vec![(name.into(), value.into())])
}
fn words(name: &str, value: &str, list: &[&str]) -> Step {
    let word = value.parse().ok().and_then(|i: usize| list.get(i).copied());
    same(name, word.unwrap_or(value))
}

/// เฟรมหลักถี่สุดที่ตัวเข้ารหัสคิดเองคือหนึ่งในสิบของ keyint แต่ไม่เกินเฟรมเรต
fn auto_min_key(value: &str, keyint: Option<&String>) -> bool {
    let Ok(min) = value.parse::<u32>() else {
        return true;
    };
    let Some(tenth) = keyint.and_then(|k| k.parse::<u32>().ok()).map(|k| k / 10) else {
        return true;
    };
    min == tenth.max(1)
        || (min < tenth && matches!(min, 23 | 24 | 25 | 29 | 30 | 47 | 48 | 50 | 59 | 60))
}

const PARTITIONS: [(u32, &str); 5] = [
    (0x10, "p8x8"),
    (0x20, "p4x4"),
    (0x100, "b8x8"),
    (0x2, "i8x8"),
    (0x1, "i4x4"),
];

/// all คือทุกค่าในข้อความเดียวกัน บางค่าต้องดูคู่กับค่าอื่นถึงรู้ความหมาย
pub fn x264(name: &str, value: &str, all: &Values) -> Step {
    let cqp = all.get("rc").is_some_and(|m| m == "cqp");
    match name {
        "crf" => Step::Rate("crf", value.into()),
        "bitrate" => Step::Rate("bitrate", value.into()),
        "vbv_maxrate" => Step::Rate("vbv-maxrate", value.into()),
        "vbv_bufsize" => Step::Rate("vbv-bufsize", value.into()),
        "qp" if cqp && value == "0" => Step::Lossless,
        "rc" if value == "2pass" => Step::Passes("2"),
        "rc" if value == "crf" || value == "cqp" => Step::Skip,
        "rc" => Step::Passes("1"),
        "threads" | "lookahead_threads" => Step::Derived,
        "chroma_qp_offset" => match value.parse::<i32>().map(|n| n + psy_shift(all)) {
            Ok(own) if own != 0 => same("chroma-qp-offset", &own.max(-12).to_string()),
            _ => Step::Derived,
        },
        "keyint_min" if auto_min_key(value, all.get("keyint")) => Step::Derived,
        "keyint_min" => same("min-keyint", value),
        "keyint" if value == "infinite" => same("keyint", value),
        // ตั้งเพดาน QP ไว้เท่าสุดช่วงของ 8 และ 10 บิต แปลว่าไม่ได้ตั้ง
        "qpmax" if matches!(value, "69" | "81") => Step::Derived,
        "slices" if all.get("sliced_threads").is_some_and(|s| s == "1") => Step::Derived,
        "crf_max" if value.starts_with("0.0") => Step::Skip,
        "interlaced" => match value {
            "tff" => same("tff", "1"),
            "bff" => same("bff", "1"),
            "fake" => same("fake-interlaced", "1"),
            _ => Step::Skip,
        },
        "deblock" => match value.split_once(':') {
            Some(("0", _)) => same("deblock", "false"),
            Some((_, strength)) => same("deblock", strength),
            None => same("deblock", if value == "0" { "false" } else { value }),
        },
        "analyse" => {
            let hex = value.rsplit(':').next().unwrap_or_default();
            let bits = u32::from_str_radix(hex.trim_start_matches("0x"), 16).unwrap_or(0);
            let on: Vec<&str> = PARTITIONS
                .iter()
                .filter(|(bit, _)| bits & bit != 0)
                .map(|(_, name)| *name)
                .collect();
            same(
                "partitions",
                &if on.is_empty() {
                    "none".into()
                } else {
                    on.join(",")
                },
            )
        }
        "deadzone" => {
            let (inter, intra) = value.split_once(',').unwrap_or((value, value));
            Step::Set(vec![
                ("deadzone-inter".into(), inter.into()),
                ("deadzone-intra".into(), intra.into()),
            ])
        }
        "aq" => match value.split_once(':') {
            Some((mode, strength)) => Step::Set(vec![
                ("aq-mode".into(), mode.into()),
                ("aq-strength".into(), strength.into()),
            ]),
            None => same("aq-mode", value),
        },
        "b_pyramid" => words(name, value, &["none", "strict", "normal"]),
        "direct" => words(name, value, &["none", "spatial", "temporal", "auto"]),
        "cqm" => words(name, value, &["flat", "jvt"]),
        _ => same(name, value),
    }
}

/// x264 ลด QP ของสีให้เองเมื่อเปิด psy แล้วฝังค่าหลังลด · กลับไปเป็นค่าที่คนทำตั้ง (validate_parameters ใน encoder.c)
fn psy_shift(all: &Values) -> i32 {
    let number = |name: &str| {
        all.get(name)
            .and_then(|v| v.parse::<f64>().ok())
            .unwrap_or(0.0)
    };
    let (rd, trellis) = all
        .get("psy_rd")
        .and_then(|v| v.split_once(':'))
        .unwrap_or_default();
    let shift = |strength: &str, works: bool| match strength.parse::<f64>() {
        Ok(s) if works && s > 0.0 => 1 + i32::from(s >= 0.25),
        _ => 0,
    };
    if number("psy") < 1.0 {
        return 0;
    }
    shift(rd, number("subme") >= 6.0) + shift(trellis, number("trellis") >= 1.0)
}

pub fn x265(name: &str, value: &str, all: &Values) -> Step {
    let cqp = all.get("rc").is_some_and(|m| m == "cqp");
    match name {
        "crf" => Step::Rate("crf", value.into()),
        "bitrate" => Step::Rate("bitrate", value.into()),
        "vbv-maxrate" => Step::Rate("vbv-maxrate", value.into()),
        "vbv-bufsize" => Step::Rate("vbv-bufsize", value.into()),
        "lossless" if value == "1" => Step::Lossless,
        "lossless" => Step::Skip,
        "qp" if !cqp => Step::Skip,
        "rc" if value == "crf" || value == "cqp" => Step::Skip,
        "rc" => {
            let again = all.get("stats-read").is_some_and(|n| n != "0");
            Step::Passes(if again { "2" } else { "1" })
        }
        "cpuid" | "frame-threads" | "log-level" => Step::Derived,
        // กล่องไฟล์เป็นตัวกำหนดว่าไม่ซ้ำหัว มีเมื่อไหร่คือสั่งเอง
        "repeat-headers" if value == "1" => Step::Asked,
        "repeat-headers" => Step::Skip,
        "cll" if value != "0,0" => same("max-cll", value),
        "splice" => same("hrd-concat", value),
        "min-keyint" if auto_min_key(value, all.get("keyint")) => Step::Derived,
        // ไม่ได้ตั้งป้ายสีคือเลข 2 ในตาราง H.273
        "colorprim" | "transfer" | "colormatrix" if value == "2" => Step::Skip,
        "range" if value == "0" => Step::Skip,
        "colorprim" | "transfer" | "colormatrix" | "range" => Step::Film,
        _ if resting(name, value) => Step::Skip,
        "interlace" => words(name, value, &["prog", "tff", "bff"]),
        "overscan" => words(name, value, &["undef", "show", "crop"]),
        "videoformat" => words(
            name,
            value,
            &["component", "pal", "ntsc", "secam", "mac", "undef"],
        ),
        "level-idc" => same(name, value),
        "deblock" if value == "0" => same(name, "false"),
        "me" => words(name, value, &["dia", "hex", "umh", "star", "sea", "full"]),
        "scenecut-bias" => {
            let share = value.parse::<f64>().unwrap_or(0.0) * 100.0;
            same(name, &format!("{}", (share * 1000.0).round() / 1000.0))
        }
        // x265 ลืมเว้นวรรคหลังค่านี้ ค่าถัดไปติดมาด้วย
        "scenecut-aware-qp" => {
            let end = value
                .find(|c: char| !c.is_ascii_digit())
                .unwrap_or(value.len());
            let (own, stuck) = value.split_at(end);
            let mut set = vec![(name.to_string(), own.to_string())];
            if let Some(next) = stuck.strip_prefix("no-") {
                set.push((next.into(), "0".into()));
            } else if !stuck.is_empty() {
                set.push((stuck.into(), "1".into()));
            }
            Step::Set(set)
        }
        _ => same(name, value),
    }
}

/// ค่าที่ x265 เขียนไว้ทั้งที่ไม่ได้ตั้ง และไม่มีในค่าตั้งต้นที่เก็บมา
fn resting(name: &str, value: &str) -> bool {
    match name {
        "sar" | "vui-hrd-info" => value == "1",
        "videoformat" => value == "5",
        "max-luma" => matches!(value, "255" | "1023" | "4095"),
        "cll" => value == "0,0",
        "chromaloc"
        | "display-window"
        | "vbv-end"
        | "level-idc"
        | "interlace"
        | "overscan"
        | "min-luma"
        | "analysis-save-reuse-level"
        | "analysis-load-reuse-level"
        | "pic-struct"
        | "atc-sei" => matches!(value, "0" | "0.0"),
        _ => false,
    }
}
