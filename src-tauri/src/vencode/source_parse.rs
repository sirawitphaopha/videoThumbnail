//! แปลผลของ ffprobe เป็นข้อมูลต้นทาง ไม่เรียกเครื่องมือเอง เทสป้อนข้อความได้ตรง ๆ (BUGS ข้อ 1068) · ชนิดอยู่ source.rs
use serde_json::Value;

use super::source::{AudioTrack, FLAGS, SourceInfo, SubTrack, TrackTag, VideoTrack};
use super::timing::Rational;
use super::view::View;
use crate::app::outfile::duration_of;

fn text(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or("").to_string()
}

/// ตัวเลขที่ ffprobe เขียนเป็นข้อความบ้าง ตัวเลขบ้าง
pub(super) fn number(v: &Value) -> Option<f64> {
    v.as_f64()
        .or_else(|| v.as_str().and_then(|s| s.trim().parse().ok()))
        .filter(|n: &f64| n.is_finite())
}

fn whole(v: &Value) -> Option<u64> {
    v.as_u64()
        .or_else(|| v.as_str().and_then(|s| s.trim().parse().ok()))
}

/// ค่าที่ mkvmerge จดเป็นแท็ก บางไฟล์ต่อท้ายชื่อด้วยภาษา เช่น BPS-eng
fn stat_tag(st: &Value, key: &str) -> Option<u64> {
    let tags = &st["tags"];
    whole(&tags[key]).or_else(|| whole(&tags[format!("{key}-eng")]))
}

pub(super) fn parse(j: &Value) -> Result<SourceInfo, String> {
    let none = vec![];
    let streams = j["streams"].as_array().unwrap_or(&none);
    let format = &j["format"];
    let mut info = SourceInfo {
        duration: duration_of(j).unwrap_or(0.0),
        start: number(&format["start_time"]).unwrap_or(0.0),
        container: text(format, "format_name")
            .split(',')
            .next()
            .unwrap_or("")
            .to_string(),
        chapter_starts: j["chapters"]
            .as_array()
            .unwrap_or(&none)
            .iter()
            .filter_map(|c| number(&c["start_time"]))
            .collect(),
        ..SourceInfo::default()
    };
    info.chapters = info.chapter_starts.len();
    for st in streams {
        let stream = st["index"].as_u64().unwrap_or(0);
        match st["codec_type"].as_str().unwrap_or("") {
            "video" if st["disposition"]["attached_pic"].as_i64() == Some(1) => {
                info.cover = true;
                // ไฟล์ที่มีทั้งปกนอนกับปกตั้ง ใช้ปกตั้งที่ชื่อ cover ตามแบบของ MKV
                let main = text(&st["tags"], "filename")
                    .to_lowercase()
                    .starts_with("cover.");
                if main || info.cover_stream.is_none() {
                    info.cover_stream = Some((stream, text(st, "codec_name")));
                }
            }
            "video" => {
                if info.videos == 0 {
                    info.video = video_of(st, info.duration);
                } else if info.video.dv.is_empty() && !video_of(st, info.duration).dv.is_empty() {
                    info.dv_apart = true;
                }
                info.videos += 1;
            }
            "audio" => info.audio.push(audio_of(st)),
            "subtitle" => info.subs.push(sub_of(st)),
            "attachment" => info.fonts += 1,
            _ => {}
        }
    }
    if info.videos == 0 {
        return Err("ไฟล์นี้ไม่มีภาพ".into());
    }
    for (stream, why) in super::forced::likely(&info.subs) {
        for s in info.subs.iter_mut().filter(|s| s.stream == stream) {
            s.likely.clone_from(&why);
        }
    }
    Ok(info)
}

fn tag_of(st: &Value) -> TrackTag {
    let d = &st["disposition"];
    let title = text(&st["tags"], "title");
    TrackTag {
        lang: text(&st["tags"], "language"),
        // MP4 เก็บชื่อแทร็กไว้ในแท็ก name
        title: if title.is_empty() {
            text(&st["tags"], "name")
        } else {
            title
        },
        default: d["default"].as_i64() == Some(1),
        flags: FLAGS
            .into_iter()
            .filter(|f| d[*f].as_i64() == Some(1))
            .collect(),
    }
}

fn video_of(st: &Value, duration: f64) -> VideoTrack {
    let pix_fmt = text(st, "pix_fmt");
    let rate = Rational::parse(&text(st, "r_frame_rate"));
    let known = |key: &str| Some(text(st, key)).filter(|v| v != "unknown");
    let transfer = known("color_transfer").unwrap_or_default();
    let frames = whole(&st["nb_frames"]).or_else(|| stat_tag(st, "NUMBER_OF_FRAMES"));
    let avg = Rational::parse(&text(st, "avg_frame_rate")).fps();
    let size = |key: &str| st[key].as_u64().map_or(0, |v| v as u32);
    let mut v = VideoTrack {
        stream: st["index"].as_u64().unwrap_or(0),
        codec: text(st, "codec_name"),
        profile: text(st, "profile"),
        width: size("width"),
        height: size("height"),
        sar: known("sample_aspect_ratio")
            .filter(|s| !matches!(s.as_str(), "" | "0:1"))
            .unwrap_or_else(|| "1:1".into()),
        fps: rate.fps(),
        avg_fps: match frames {
            Some(n) if avg <= 0.0 && duration > 0.0 => n as f64 / duration,
            _ => avg,
        },
        bits: whole(&st["bits_per_raw_sample"])
            .filter(|b| *b > 0)
            .map_or_else(|| crate::grab::hdr::bits_of_pix(&pix_fmt), |b| b as u32)
            .try_into()
            .unwrap_or(8),
        chroma: chroma_of(&pix_fmt).into(),
        frames,
        bitrate: whole(&st["bit_rate"]).or_else(|| stat_tag(st, "BPS")),
        field_order: known("field_order").unwrap_or_default(),
        primaries: known("color_primaries").unwrap_or_default(),
        matrix: known("color_space").unwrap_or_default(),
        range: known("color_range").unwrap_or_default(),
        hdr: match transfer.as_str() {
            "smpte2084" => "pq",
            "arib-std-b67" => "hlg",
            _ => "",
        }
        .into(),
        transfer,
        pix_fmt,
        rate,
        first: number(&st["start_time"]).unwrap_or(0.0),
        tag: tag_of(st),
        ..VideoTrack::default()
    };
    if let Some(side) = st["side_data_list"].as_array() {
        for s in side {
            if let Some(r) = s["rotation"].as_i64() {
                v.rotation = r as i32;
            }
            if let Some(p) = s["dv_profile"].as_u64() {
                let base = s["dv_bl_signal_compatibility_id"].as_u64().unwrap_or(0);
                v.dv = format!("{p}.{base}");
            }
        }
        v.view = View::read(side);
        add_frame_info(&mut v, side);
    }
    v
}

fn chroma_of(pix: &str) -> &'static str {
    if pix.starts_with("gbr") || pix.contains("rgb") || pix.contains("bgr") {
        return "rgb";
    }
    if pix.starts_with("gray") || pix.starts_with("ya") {
        return "gray";
    }
    for c in ["444", "440", "411", "410"] {
        if pix.contains(c) {
            return c;
        }
    }
    let wide = ["422", "nv16", "nv20", "p210", "y210"];
    if wide.iter().any(|w| pix.contains(w)) {
        "422"
    } else {
        "420"
    }
}

fn audio_of(st: &Value) -> AudioTrack {
    let bits = |key: &str| whole(&st[key]).filter(|b| *b > 0).map(|b| b as u32);
    AudioTrack {
        stream: st["index"].as_u64().unwrap_or(0),
        codec: text(st, "codec_name"),
        profile: text(st, "profile"),
        channels: st["channels"].as_u64().map_or(2, |c| c as u32),
        layout: text(st, "channel_layout"),
        rate: whole(&st["sample_rate"]).map_or(48_000, |r| r as u32),
        bits: bits("bits_per_raw_sample").or_else(|| bits("bits_per_sample")),
        bitrate: whole(&st["bit_rate"]).or_else(|| stat_tag(st, "BPS")),
        duration: number(&st["duration"]),
        start: number(&st["start_time"]).unwrap_or(0.0),
        tag: tag_of(st),
    }
}

fn sub_of(st: &Value) -> SubTrack {
    let codec = text(st, "codec_name");
    let tag = tag_of(st);
    SubTrack {
        stream: st["index"].as_u64().unwrap_or(0),
        text: !matches!(
            codec.as_str(),
            "hdmv_pgs_subtitle"
                | "dvd_subtitle"
                | "dvb_subtitle"
                | "dvb_teletext"
                | "xsub"
                // คำบรรยายแบบทีวีอเมริกาฝังในภาพ แยกเป็นข้อความด้วยการคัดลอกไม่ได้
                | "eia_608"
        ),
        forced: tag.flags.contains(&"forced"),
        likely: String::new(),
        lines: stat_tag(st, "NUMBER_OF_FRAMES"),
        codec,
        start: number(&st["start_time"]).unwrap_or(0.0),
        canvas: canvas_of(st),
        tag,
    }
}

/// ผืนที่ซับภาพวาดไว้ ซับตัวหนังสือไม่มี
pub(super) fn canvas_of(st: &Value) -> Option<(u32, u32)> {
    let side = |key: &str| st[key].as_u64().filter(|v| *v > 0).map(|v| v as u32);
    Some((side("width")?, side("height")?))
}

/// ข้อมูลจอ MaxCLL HDR10+ และ Dolby Vision ที่ติดมากับเฟรมหรือหัวไฟล์
pub(super) fn add_frame_info(v: &mut VideoTrack, side: &[Value]) {
    for s in side {
        match s["side_data_type"].as_str().unwrap_or("") {
            "Mastering display metadata" if v.mastering.is_empty() => {
                v.mastering = mastering_of(s).unwrap_or_default();
            }
            "Content light level metadata" if v.max_cll.is_empty() => {
                let n = |k: &str| s[k].as_u64().unwrap_or(0);
                v.max_cll = format!("{},{}", n("max_content"), n("max_average"));
            }
            t if t.contains("2094-40") => v.plus = true,
            _ => {}
        }
    }
    if !v.dv.is_empty() {
        v.hdr = "dv".into();
    } else if v.plus {
        v.hdr = "hdr10plus".into();
    } else if v.hdr == "pq" && !v.mastering.is_empty() {
        v.hdr = "hdr10".into();
    }
}

/// เศษส่วนแบบ 34000/50000 หรือเลขทศนิยม
fn fraction(v: &Value) -> Option<f64> {
    let s = v.as_str()?;
    let (a, b) = s.split_once('/').unwrap_or((s, "1"));
    let (a, b): (f64, f64) = (a.parse().ok()?, b.parse().ok()?);
    (b != 0.0).then_some(a / b)
}

/// แบบที่ x265 กับคนทำ encode เขียนกัน หน่วย 0.00002 กับ 0.0001 nit · ปัดเป็นหน่วยเดียวกันแล้วไฟล์ต่างกล่องเทียบกันได้
fn mastering_of(s: &Value) -> Option<String> {
    let xy = |k: &str| fraction(&s[k]).map(|v| (v * 50_000.0).round() as i64);
    let nit = |k: &str| fraction(&s[k]).map(|v| (v * 10_000.0).round() as i64);
    Some(format!(
        "G({},{})B({},{})R({},{})WP({},{})L({},{})",
        xy("green_x")?,
        xy("green_y")?,
        xy("blue_x")?,
        xy("blue_y")?,
        xy("red_x")?,
        xy("red_y")?,
        xy("white_point_x")?,
        xy("white_point_y")?,
        nit("max_luminance")?,
        nit("min_luminance")?
    ))
}
