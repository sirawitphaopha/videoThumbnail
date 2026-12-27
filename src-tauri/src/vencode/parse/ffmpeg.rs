//! อ่านบรรทัดคำสั่งของ ffmpeg เอาเฉพาะค่าของตัวเข้ารหัสภาพ (BUGS ข้อ 1075)
//! 🔴 รายชื่อที่เติมให้ได้เป็นแบบอนุญาต ตัวเลือกที่ไม่อยู่ในรายชื่อไปอยู่ left ทุกตัว เพราะ ffmpeg มีตัวเลือกที่อ่านหรือเขียนไฟล์อีกมาก
use super::super::codecs::Quality;
use super::super::params;
use super::by_lib;
use super::colors::{self, Tag};
use super::fill::{FILE_WHY, FILTER_WHY, Fill, unknown_encoder};
use super::pairs;
use super::rates::Unit;

/// ตัวเลือกที่ไม่มีค่าตามหลัง
const ALONE: &[&str] = &[
    "an",
    "vn",
    "sn",
    "dn",
    "y",
    "n",
    "hide_banner",
    "nostdin",
    "stdin",
    "stats",
    "nostats",
    "shortest",
    "re",
    "copyts",
    "start_at_zero",
    "autorotate",
    "noautorotate",
    "ignore_unknown",
    "copy_unknown",
    "accurate_seek",
    "noaccurate_seek",
    "bitexact",
    "benchmark",
    "report",
    "xerror",
    "psnr",
    "vstats",
    "dump",
    "hex",
];
const FILTERS: &[&str] = &[
    "vf",
    "filter",
    "filter_complex",
    "lavfi",
    "filter_script",
    "filter_complex_script",
    "s",
    "aspect",
    "sws_flags",
    "sws_dither",
];
/// ค่าของตัวเข้ารหัสที่ ffmpeg มีให้ทุกตัว แตะแค่การเข้ารหัสภาพ ไม่มีตัวไหนรับที่อยู่ไฟล์
const SAFE: &[&str] = &[
    "g",
    "bf",
    "refs",
    "keyint_min",
    "sc_threshold",
    "qmin",
    "qmax",
    "qdiff",
    "qcomp",
    "qblur",
    "i_qfactor",
    "b_qfactor",
    "b_strategy",
    "slices",
    "threads",
    "flags",
    "flags2",
    "trellis",
    "subq",
    "me_range",
    "cmp",
    "subcmp",
    "mbd",
    "strict",
    "coder",
    "context",
    "level",
    "slicecrc",
    "vendor",
    "bits_per_mb",
    "mbs_per_slice",
    "quant_mat",
    "alpha_bits",
    "quality",
    "deadline",
    "cpu-used",
    "speed",
    "row-mt",
    "tile-columns",
    "tile-rows",
    "frame-parallel",
    "auto-alt-ref",
    "lag-in-frames",
    "arnr-maxframes",
    "arnr-strength",
    "arnr-type",
    "aq-mode",
    "tune",
    "tune-content",
    "static-thresh",
    "sharpness",
    "noise-sensitivity",
    "undershoot-pct",
    "overshoot-pct",
    "error-resilient",
    "enable-tpl",
    "dc",
    "intra_vlc",
    "non_linear_quant",
];

/// ค่าเรียบ ๆ ที่ไม่มีทางเป็นที่อยู่ไฟล์หรือตัวเลือกตัวถัดไป
fn plain_value(v: &str) -> bool {
    !v.is_empty()
        && (!v.starts_with('-') || v.parse::<f64>().is_ok())
        && v.chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '_' | '.' | ','))
        && !v.contains("..")
}

/// ตัวเลือกหนึ่งตัว ชื่อไม่มีขีดกับป้ายบอกสตรีม
struct Opt<'a> {
    name: &'a str,
    value: Option<&'a str>,
    shown: String,
    /// ของเสียง ซับ หรือไฟล์แนบ
    elsewhere: bool,
}

enum Part<'a> {
    Opt(Opt<'a>),
    /// คำลอย คือชื่อไฟล์ปลายทาง
    File(&'a str),
}

fn cut(words: &[String]) -> Vec<Part<'_>> {
    let mut all = vec![];
    let mut rest = words.iter();
    while let Some(w) = rest.next() {
        let Some(full) = w.strip_prefix('-').filter(|n| !n.is_empty()) else {
            all.push(Part::File(w));
            continue;
        };
        let (name, stream) = full.split_once(':').unwrap_or((full, "v"));
        let value = if ALONE.contains(&name) {
            None
        } else {
            rest.next().map(String::as_str)
        };
        all.push(Part::Opt(Opt {
            name,
            value,
            shown: value.map_or_else(|| w.clone(), |v| format!("{w} {v}")),
            elsewhere: matches!(
                stream.chars().next(),
                Some('a' | 's' | 'd' | 't' | 'g' | 'c')
            ),
        }));
    }
    all
}

fn names_encoder(o: &Opt) -> bool {
    !o.elsewhere && matches!(o.name, "c" | "codec" | "vcodec")
}

pub fn read(words: &[String], fill: &mut Fill) {
    fill.rates.whole = true;
    // ก่อน -i ตัวสุดท้ายเป็นเรื่องของไฟล์ต้นทาง รวม -c:v ที่แปลว่าตัวถอด
    let start = words.iter().rposition(|w| w == "-i").map_or(0, |at| at + 2);
    let (input, output) = words.split_at(start.min(words.len()));
    if !input.is_empty() {
        fill.leave(&input.join(" "), FILE_WHY);
    }
    let parts = cut(output);
    // เจาะจงภาพชนะแบบรวม ไม่ว่าเขียนก่อนหรือหลัง
    let picks = || {
        parts.iter().filter_map(|p| match p {
            Part::Opt(o) if names_encoder(o) => Some(o),
            _ => None,
        })
    };
    let exact = picks().rfind(|o| o.shown.contains(":v") || o.name == "vcodec");
    let mut stranger = None;
    if let Some(lib) = exact.or_else(|| picks().next_back()).and_then(|o| o.value) {
        match by_lib(lib) {
            Some(codec) => fill.turn_to(codec, true),
            None => stranger = Some(unknown_encoder(lib)),
        }
    }
    let mut ended = false;
    for part in &parts {
        match part {
            Part::File(name) => {
                fill.leave(name, FILE_WHY);
                ended = true;
            }
            Part::Opt(o) if ended => fill.leave(&o.shown, "อยู่หลังชื่อไฟล์ปลายทางตัวแรก ใช้กับไฟล์นั้นไม่ได้"),
            Part::Opt(o) if names_encoder(o) => {
                if let Some(why) = &stranger {
                    fill.leave(&o.shown, why);
                }
            }
            Part::Opt(o) if o.elsewhere => fill.leave(&o.shown, FILE_WHY),
            Part::Opt(o) => match (&stranger, o.value) {
                (Some(why), _) => fill.leave(&o.shown, why),
                (None, Some(value)) => option(o.name, value, &o.shown, fill),
                (None, None) => fill.leave(&o.shown, FILE_WHY),
            },
        }
    }
}

fn option(name: &str, value: &str, shown: &str, fill: &mut Fill) {
    let codec = fill.codec;
    if fill.codec.is_copy() {
        return fill.set(name, Some(value), shown);
    }
    match (name, codec.quality) {
        ("crf", Quality::Crf | Quality::CrfFree | Quality::CrfCapped)
        | ("qp", Quality::Qp)
        | ("cq", Quality::Nvenc)
        | ("qp_i", Quality::Amf)
        | ("global_quality", Quality::Qsv)
        | ("q" | "qscale", Quality::QScale) => fill.quality(value, shown),
        ("qp", Quality::Crf) if codec.id == "x264" && value == "0" => {
            fill.rates.exact = Some(shown.into());
        }
        ("tune", Quality::Nvenc) if value == "lossless" => {
            fill.rates.exact = Some(shown.into());
            fill.rates.by_tune = true;
        }
        ("lossless", _) if codec.id == "vp9" && value == "1" => {
            fill.rates.exact = Some(shown.into());
        }
        ("qp_p" | "qp_b", Quality::Amf) => fill.rates.amf.push((name.into(), value.into())),
        // แบบที่โปรแกรมส่งเองอยู่แล้ว
        ("rc", Quality::Nvenc) if value == "vbr" => {}
        ("rc", Quality::Amf) if matches!(value, "cqp" | "vbr_peak") => {}
        ("b" | "vb", _) => fill.bitrate(value, Unit::Bits, shown),
        ("maxrate", _) => fill.ceiling(value, Unit::Bits, shown),
        ("bufsize", _) => fill.buffer(value, Unit::Bits, shown),
        ("pass", _) => fill.passes(value, false, shown),
        ("pix_fmt", _) => match colors::pixels(value) {
            Some(p) => fill.pixels(p, shown),
            None => fill.leave(shown, &format!("ไม่รู้จักรูปแบบภาพ {value}")),
        },
        ("color_primaries", _) => fill.color(Tag::Primaries, value, shown),
        ("color_trc", _) => fill.color(Tag::Transfer, value, shown),
        ("colorspace", _) => fill.color(Tag::Matrix, value, shown),
        ("color_range", _) => fill.color(Tag::Range, value, shown),
        _ => other(name, value, shown, fill),
    }
}

fn other(name: &str, value: &str, shown: &str, fill: &mut Fill) {
    let codec = fill.codec;
    if FILTERS.contains(&name) {
        return filters(value, shown, fill);
    }
    if name.ends_with("-params") || name == "x264opts" {
        let own = codec.params_flag.and_then(|f| f.strip_prefix('-'));
        if own == Some(name) || (name == "x264opts" && codec.id == "x264") {
            return pairs::read(value, fill);
        }
        return fill.leave(shown, "เป็นค่าของตัวเข้ารหัสตัวอื่น");
    }
    if let Some((own, value)) = params::by_option(codec, &format!("-{name}"), value) {
        return fill.set(own, Some(&value), shown);
    }
    let known = fill
        .fields
        .and_then(|f| super::names::resolve(codec, f, name, Some(value)));
    if known.is_some() {
        return fill.set(name, Some(value), shown);
    }
    let base = name == codec.speed_param || (name == "profile" && fill.fields.is_none());
    if (base || SAFE.contains(&name)) && plain_value(value) {
        fill.take_option(name, value);
    } else if is_file_matter(name) {
        fill.leave(shown, FILE_WHY);
    } else {
        fill.leave(shown, "โปรแกรมไม่รู้จักตัวเลือกนี้ แน่ใจแล้วพิมพ์ในช่องพิมพ์ค่าเพิ่มเองได้");
    }
}

/// ตัวเลือกที่โปรแกรมจัดการเอง ไม่ใช่ค่าของตัวเข้ารหัส
fn is_file_matter(name: &str) -> bool {
    const FILES: &[&str] = &[
        "map",
        "map_metadata",
        "map_chapters",
        "metadata",
        "disposition",
        "f",
        "t",
        "to",
        "ss",
        "sseof",
        "fs",
        "r",
        "fps_mode",
        "vsync",
        "fpsmax",
        "enc_time_base",
        "video_track_timescale",
        "tag",
        "vtag",
        "movflags",
        "passlogfile",
        "x265-stats",
        "loglevel",
        "v",
        "progress",
        "frames",
        "vframes",
        "acodec",
        "scodec",
        "ab",
        "ac",
        "ar",
        "af",
        "attach",
        "dump_attachment",
        "max_muxing_queue_size",
        "muxdelay",
        "muxpreload",
        "avoid_negative_ts",
        "dolbyvision",
        "hwaccel",
        "init_hw_device",
    ];
    FILES.contains(&name)
}

/// ตัวกรองไม่ยกมา เว้นป้ายสีที่คำสั่งของโปรแกรมเองเขียนไว้ในนั้น
fn filters(graph: &str, shown: &str, fill: &mut Fill) {
    let last = graph.rsplit(',').next().unwrap_or_default();
    let last = last.trim_end_matches("[done]");
    // ป้ายช่วงทีวีของ FFV1 โปรแกรมใส่เองเพื่อไม่ให้ภาพช่วงเต็มถูกบีบ (args.rs hides_full_range)
    let tags = last.strip_prefix("setparams=");
    if let Some(tags) = tags.filter(|_| fill.codec.id != "ffv1") {
        for (key, value) in tags.split(':').filter_map(|t| t.split_once('=')) {
            let tag = match key {
                "color_primaries" => Tag::Primaries,
                "color_trc" => Tag::Transfer,
                "colorspace" => Tag::Matrix,
                "range" => Tag::Range,
                _ => continue,
            };
            fill.color(tag, value, &format!("{key}={value}"));
        }
    }
    fill.leave(shown, FILTER_WHY);
}
