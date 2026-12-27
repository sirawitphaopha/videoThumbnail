//! ใส่ค่าที่ลองลงงาน และเรียกระดับนั้นว่าอะไร (แผน encode ชั้น 4.2)
//! ชื่อช่องชุดเดียวกับหน้าตั้งค่าละเอียด เปลี่ยนเลขของวิธีคุมไหน งานเปลี่ยนไปคุมด้วยวิธีนั้นเอง แบบเดียวกับ src/lib/encode/advBinds.ts
use super::super::codecs;
use super::super::exe;
use super::super::fields;
use super::super::spec::{EncodeSpec, VideoSpec};
use super::LabVary;
use crate::vencode::choice::RateMode;

/// ระดับที่ลองได้มากสุด
const MOST: usize = 5;

/// ระดับหนึ่ง
#[derive(Clone, Debug, PartialEq)]
pub struct Rung {
    /// ตามที่หน้าจอส่งมา
    pub value: String,
    /// ชื่อที่คนอ่าน เช่น crf 18
    pub label: String,
    /// ค่าทั้งก้อน หรือเหตุที่ใส่ค่านี้ไม่ได้
    pub spec: Result<EncodeSpec, String>,
}

/// ทุกระดับตามลำดับที่ส่งมา · สั่งมาไม่ถูกคืนเหตุผล
pub fn rungs(spec: &EncodeSpec, vary: &LabVary) -> Result<Vec<Rung>, String> {
    let values: &[String] = match vary {
        LabVary::Field { values, .. } => values,
        LabVary::Exe { exe } => exe,
    };
    if values.is_empty() {
        return Err("ยังไม่ได้ใส่ค่าที่จะลอง".into());
    }
    if values.len() > MOST {
        return Err(format!("ลองได้ครั้งละไม่เกิน {MOST} ค่า"));
    }
    if (1..values.len()).any(|n| values[..n].contains(&values[n])) {
        return Err("มีค่าที่จะลองซ้ำกัน".into());
    }
    let rung = |value: &String| match vary {
        LabVary::Field { field, .. } => Rung {
            value: value.clone(),
            label: label(&spec.video, field, value),
            spec: with(spec, field, value),
        },
        LabVary::Exe { .. } => {
            let mut spec = spec.clone();
            spec.video.exe.clone_from(value);
            Rung {
                value: value.clone(),
                label: exe_label(&spec.video),
                spec: Ok(spec),
            }
        }
    };
    Ok(values.iter().map(rung).collect())
}

fn with(spec: &EncodeSpec, field: &str, value: &str) -> Result<EncodeSpec, String> {
    let mut spec = spec.clone();
    let video = &mut spec.video;
    if let Some(name) = field.strip_prefix("params.") {
        if value.is_empty() {
            video.params.remove(name);
        } else {
            video.params.insert(name.into(), value.into());
        }
        return Ok(spec);
    }
    let bad = || format!("ค่า {value} ใช้กับ {field} ไม่ได้");
    let number = || -> Result<f64, String> {
        let number = value.trim().parse::<f64>().ok();
        number.filter(|n| n.is_finite()).ok_or_else(bad)
    };
    // ไม่ตั้งคือศูนย์ ซึ่งทุกช่องแปลว่าให้ตัวเข้ารหัสหรือต้นฉบับกำหนด
    let count = || -> Result<u32, String> {
        if value.trim().is_empty() {
            return Ok(0);
        }
        value.trim().parse().map_err(|_| bad())
    };
    let small = || u8::try_from(count()?).map_err(|_| bad());
    let rate = &mut video.rate;
    match field {
        "rate.crf" => {
            rate.crf = number()?;
            rate.mode = RateMode::Crf;
        }
        "rate.kbps" => {
            rate.kbps = count()?;
            rate.mode = RateMode::Bitrate;
        }
        "rate.sizeMb" => {
            rate.size_mb = number()?;
            rate.mode = RateMode::Size;
        }
        "rate.mode" => rate.mode = value.into(),
        "rate.passes" => rate.passes = small()?,
        "rate.maxKbps" => rate.max_kbps = count()?,
        "rate.bufKbps" => rate.buf_kbps = count()?,
        "rate.lossless" if value == "1" => rate.mode = RateMode::Lossless,
        "rate.lossless" if rate.mode == RateMode::Lossless => rate.mode = RateMode::Crf,
        "rate.lossless" => {}
        "bits" => video.bits = small()?,
        "chroma" => video.chroma = value.into(),
        "color.primaries" => video.color.primaries = value.into(),
        "color.transfer" => video.color.transfer = value.into(),
        "color.matrix" => video.color.matrix = value.into(),
        "color.range" => video.color.range = value.into(),
        "hdr" => video.hdr = value.into(),
        "extra" => video.extra = value.into(),
        _ => return Err(format!("ยังลองช่อง {field} ในห้องลองค่าไม่ได้")),
    }
    Ok(spec)
}

fn label(video: &VideoSpec, field: &str, value: &str) -> String {
    // ชื่อช่องของตัวเข้ารหัสนั้นเอง การ์ดจอเรียก cq ไม่ใช่ crf
    let own = fields::of(&video.encoder).and_then(|f| f.bound(field));
    let name = match (own, field) {
        (_, "rate.kbps") => return format!("{value} kbps"),
        (_, "rate.sizeMb") => return format!("{value} MB"),
        (_, "bits") if !value.is_empty() => return format!("{value} บิต"),
        (Some(own), _) => own.name.as_str(),
        (None, "rate.crf") => "crf",
        (None, _) => field.trim_start_matches("params."),
    };
    if value.is_empty() {
        format!("{name} ไม่ตั้ง")
    } else {
        format!("{name} {value}")
    }
}

fn exe_label(video: &VideoSpec) -> String {
    let codec = codecs::find(&video.encoder);
    let engine = codec.and_then(|codec| exe::chosen(codec, video).ok().flatten());
    match (engine, codec) {
        (Some(engine), _) => engine.exe.title(),
        (None, Some(codec)) if video.exe.is_empty() => format!("{} ที่แนบมา", codec.label),
        _ => video.exe.clone(),
    }
}

#[cfg(test)]
#[path = "vary_tests.rs"]
mod tests;
