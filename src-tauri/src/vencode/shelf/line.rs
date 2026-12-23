//! ค่าที่ใช้แบบย่อบรรทัดเดียว ใต้ปกและในแผงรายละเอียดของชั้นวาง (BUGS ข้อ 1105 · รายงานข้อ 7.16.6) เช่น x265 crf 20 preset slow 10 บิต
use super::super::codecs::{self, Codec, Quality};
use super::super::spec::{EncodeSpec, Rate};

/// ชื่อเลขคุณภาพที่คนใช้ตัวเข้ารหัสนั้นเรียก
fn quality_name(codec: &Codec) -> &'static str {
    match codec.quality {
        Quality::None => "",
        Quality::Crf | Quality::CrfFree | Quality::CrfCapped => "crf",
        Quality::Qp | Quality::Amf => "qp",
        Quality::QScale => "qscale",
        Quality::Nvenc => "cq",
        Quality::Qsv => "global_quality",
    }
}

fn rate_text(rate: &Rate, codec: &Codec) -> String {
    match rate.mode.as_str() {
        "crf" => format!("{} {}", quality_name(codec), rate.crf),
        "bitrate" => format!("{} kbps", rate.kbps),
        "size" => format!("ไม่เกิน {} MB", rate.size_mb),
        "lossless" => "Lossless".into(),
        _ => String::new(),
    }
}

pub fn short(spec: &EncodeSpec) -> String {
    let video = &spec.video;
    let Some(codec) = codecs::find(&video.encoder) else {
        return video.encoder.clone();
    };
    if codec.is_copy() {
        return codec.label.into();
    }
    let param = |name: &str| {
        let value = video.params.get(name)?;
        Some(format!("{name} {value}"))
    };
    // ProRes กับ DNxHR ขนาดและคุณภาพมากับ profile ไม่บอกแล้วไม่รู้ว่าทำแบบไหน
    let profile = (video.rate.mode == "fixed").then(|| video.params.get("profile").cloned());
    let bits = (video.bits > 0).then(|| format!("{} บิต", video.bits));
    let words = [
        Some(codec.label.into()),
        Some(rate_text(&video.rate, codec)),
        profile.flatten(),
        param(codec.speed_param),
        param("tune"),
        bits,
    ];
    let words: Vec<String> = words
        .into_iter()
        .flatten()
        .filter(|w| !w.is_empty())
        .collect();
    words.join(" ")
}

#[cfg(test)]
#[path = "line_tests.rs"]
mod tests;
