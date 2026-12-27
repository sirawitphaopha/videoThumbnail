//! ตัดสินก่อนเริ่มว่าข้อมูลความสว่างรายฉากไปกับไฟล์ใหม่ได้ไหม และบอกเหตุผล (BUGS ข้อ 1169)
//! ที่เดียวที่ตัดสิน ป้ายในคิว ข้อเตือน เครื่องเล่นปลายทาง และตอนทำจริงใช้ผลเดียวกัน
use crate::vencode::choice::Hdr;
use serde::Serialize;

use crate::vencode::args::VideoJob;
use crate::vencode::picture::ColorAdjust;

/// ข้อมูลชุดหนึ่งจะเป็นยังไงในไฟล์ใหม่
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Fate {
    Keep,
    /// โปรไฟล์ 7 จากแผ่น เป็น 8.1 ที่มีภาพชั้นเดียว
    Convert81,
    Drop,
}

/// แถวที่ขึ้นจอ
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct Row {
    /// dv หรือ plus
    pub kind: &'static str,
    pub name: String,
    pub fate: Fate,
    /// ว่างคือเก็บได้ครบ ไม่มีอะไรต้องบอก
    pub why: String,
}

/// Dolby Vision ของไฟล์ใหม่
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Dovi {
    /// 5 8 หรือ 10
    pub profile: u8,
    /// ภาพพื้นเปิดเป็นอะไรได้เมื่อจอไม่มี Dolby Vision 0 ไม่ได้เลย 1 HDR10 4 HLG
    pub compat: u8,
    pub convert: bool,
}

/// ของที่ต้องอ่านออกมาแล้วใส่กลับ
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Wanted {
    pub dv: Option<Dovi>,
    pub plus: bool,
}

impl Wanted {
    pub fn any(self) -> bool {
        self.dv.is_some() || self.plus
    }
}

/// ภาพของโปรไฟล์นี้เก็บสีแบบเฉพาะของ Dolby ถอดแบบธรรมดาแล้วเป็นม่วงเขียว
pub fn own_colors(dv: &str) -> bool {
    dv.starts_with("5.") || dv == "10.0"
}

/// ภาพที่ถอดได้สีเพี้ยน บอกเหตุให้คนอ่าน · ใช้ทุกที่ที่เทียบหรือวัดคะแนนภาพ (AUDIT encode ข้อ 45)
pub fn odd_colors(dv: &str) -> Option<String> {
    own_colors(dv).then(|| {
        let profile = if dv.starts_with("5.") { "5" } else { dv };
        format!("ไฟล์เป็น Dolby Vision Profile {profile} ตัวถอดแปลงสีให้ไม่ได้")
    })
}

/// ตัวเข้ารหัสที่ลองใส่แล้วอ่านกลับครบทุกเฟรม
const TRIED: [&str; 6] = ["x265", "svt-av1", "aom", "rav1e", "hevc_nvenc", "av1_nvenc"];

/// ปรับสีหรือความสว่างจนค่าที่จดไว้ไม่ตรงกับภาพ
fn recolored(v: &VideoJob) -> bool {
    let f = &v.spec.picture.filters;
    f.color != ColorAdjust::default() || !f.lut.trim().is_empty() || f.deflicker
}

/// ป้ายสีที่ตั้งเองต่างจากของต้นฉบับ
fn retagged(v: &VideoJob) -> bool {
    let (set, src) = (&v.spec.video.color, &v.src.video);
    [
        (&set.primaries, &src.primaries),
        (&set.transfer, &src.transfer),
        (&set.matrix, &src.matrix),
    ]
    .iter()
    .any(|(new, old)| !new.is_empty() && new != old)
}

/// เหตุที่ใช้กับทั้งสองแบบ
fn refused(v: &VideoJob) -> Option<String> {
    let f = &v.spec.picture.filters;
    let label = v.codec.label;
    Some(match &v.spec.video.hdr {
        Hdr::Sdr => "แปลงเป็นภาพธรรมดาแล้วไม่ต้องใช้ข้อมูลนี้".into(),
        Hdr::Hdr10 => "เลือกให้เหลือ HDR10 ไว้".into(),
        _ if !matches!(v.codec.codec, "hevc" | "av1") => {
            format!("{label} ไม่มีที่เก็บข้อมูลนี้ ใช้ H.265 หรือ AV1")
        }
        _ if !TRIED.contains(&v.codec.id) => format!("ยังไม่ได้ลองกับ {label}"),
        _ if v.container.id == "raw" => "วิดีโอล้วนยังใส่ข้อมูลนี้ไม่ได้".into(),
        _ if v.format.bits < 10 => format!("ภาพ {} บิตเก็บข้อมูลนี้ไม่ได้", v.format.bits),
        _ if recolored(v) => "ปรับสีหรือความสว่างแล้ว ค่าที่จดไว้ไม่ตรงกับภาพ".into(),
        _ if retagged(v) => "เปลี่ยนป้ายสีแล้ว ค่าที่จดไว้ไม่ตรงกับสีใหม่".into(),
        _ if f.rotate != 0 || !f.flip.is_empty() || !v.spec.picture.aspect.is_empty() => {
            "หมุนหรือเปลี่ยนสัดส่วนภาพแล้ว ตำแหน่งที่จดไว้ไม่ตรงกับภาพ".into()
        }
        _ => return None,
    })
}

fn dolby_refused(v: &VideoJob) -> Option<String> {
    if let Some(why) = refused(v) {
        return Some(why);
    }
    let dv = v.src.video.dv.as_str();
    let f = &v.spec.picture.filters;
    let drawn = v.burns || f.logo.is_some() || f.text.is_some() || f.pad.any();
    let faded = f.fade_in > 0.0 || f.fade_out > 0.0;
    if !matches!(v.container.id, "mkv" | "mp4" | "mov") {
        Some(format!(
            "{} ไม่มีที่จด Dolby Vision ใช้ MKV หรือ MP4",
            v.container.label
        ))
    } else if v.format.chroma != "420" {
        Some("Dolby Vision ใช้ได้กับสีแบบ 4:2:0 เท่านั้น".into())
    } else if own_colors(dv) && (drawn || faded) {
        Some("ภาพของโปรไฟล์นี้เก็บสีแบบเฉพาะของ Dolby ฝังซับ โลโก้ หรือขอบลงไปแล้วสีเพี้ยน".into())
    } else if dovi(v).is_none() {
        Some(format!("โปรไฟล์ {dv} ยังเก็บไม่ได้"))
    } else {
        None
    }
}

/// โปรไฟล์ของไฟล์ใหม่ ไม่รู้จักได้ None
fn dovi(v: &VideoJob) -> Option<Dovi> {
    let (profile, base) = v.src.video.dv.split_once('.')?;
    let (compat, convert) = match (profile, base) {
        ("5", _) | ("10", "0") => (0, false),
        ("7", _) => (1, true),
        ("8" | "10", "1") => (1, false),
        ("8" | "10", "4") => (4, false),
        _ => return None,
    };
    Some(Dovi {
        profile: match (v.codec.codec, compat) {
            ("av1", _) => 10,
            (_, 0) => 5,
            _ => 8,
        },
        compat,
        convert,
    })
}

/// ของที่งานนี้ต้องเก็บ · คัดลอกภาพไม่ต้องทำอะไร ข้อมูลอยู่ในภาพอยู่แล้ว
pub fn wanted(v: &VideoJob) -> Wanted {
    let src = &v.src.video;
    if v.codec.is_copy() || (src.dv.is_empty() && !src.plus) {
        return Wanted::default();
    }
    Wanted {
        dv: dovi(v).filter(|_| dolby_refused(v).is_none()),
        plus: src.plus && refused(v).is_none(),
    }
}

/// แถวของทุกแบบที่ต้นฉบับมี ไม่มีเลยได้ว่าง
pub fn rows(v: &VideoJob) -> Vec<Row> {
    let src = &v.src.video;
    let mut all = vec![];
    if !src.dv.is_empty() {
        all.push(dolby_row(v));
    }
    if src.plus {
        // libvpx กับ libaom รับข้อมูลนี้ผ่าน ffmpeg เอง
        let why = match refused(v) {
            Some(_) if v.codec.is_copy() || (v.codec.id == "vp9" && follows(v)) => String::new(),
            other => other.unwrap_or_default(),
        };
        all.push(Row {
            kind: "plus",
            name: "HDR10+".into(),
            fate: if why.is_empty() {
                Fate::Keep
            } else {
                Fate::Drop
            },
            why,
        });
    }
    all
}

/// VP9 ที่ไม่ได้แตะสี ffmpeg พาข้อมูลไปให้
fn follows(v: &VideoJob) -> bool {
    v.spec.video.hdr == Hdr::Keep && v.format.bits >= 10 && !recolored(v) && !retagged(v)
}

fn dolby_row(v: &VideoJob) -> Row {
    let src = &v.src.video;
    let profile = src.dv.split('.').next().unwrap_or_default();
    let layer = src.el.to_uppercase();
    let name = match profile {
        "7" => format!("Dolby Vision 7 {layer}").trim_end().to_string(),
        "5" => "Dolby Vision 5".into(),
        _ => format!("Dolby Vision {}", src.dv),
    };
    let blind = "เปิดบนจอที่ไม่มี Dolby Vision สีเพี้ยน ต้นฉบับก็เป็นแบบนี้";
    let (fate, why) = if v.codec.is_copy() {
        (Fate::Keep, String::new())
    } else if let Some(why) = dolby_refused(v) {
        (Fate::Drop, why)
    } else if profile == "7" {
        let lost = match src.el.as_str() {
            "fel" => "ชั้นเสริม FEL ที่เติมรายละเอียดเป็น 12 บิตถูกตัดออก",
            "mel" => "ชั้นเสริมแบบ MEL ไม่มีภาพข้างใน ตัดออกแล้วไม่เสียอะไร",
            _ => "ชั้นเสริมถูกตัดออก",
        };
        (Fate::Convert81, format!("แปลงเป็นโปรไฟล์ 8.1 {lost}"))
    } else if own_colors(&src.dv) {
        (Fate::Keep, blind.into())
    } else {
        (Fate::Keep, String::new())
    };
    Row {
        kind: "dv",
        name,
        fate,
        why,
    }
}

#[cfg(test)]
#[path = "plan_tests.rs"]
mod tests;
