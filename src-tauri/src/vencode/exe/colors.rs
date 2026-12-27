//! ป้ายสีกับข้อมูลจอที่ต้องบอก exe เอง (BUGS ข้อ 1154) · ท่อส่งแต่จุดภาพ ไม่บอกแล้วไฟล์ใหม่ไม่มีป้าย ทีวีเดาสีเอง ภาพ HDR ออกมาซีด
//! ป้ายที่ใช้คือป้ายของภาพหลังกราฟตัวกรอง ที่ผู้ใช้ตั้งมาก่อน แล้วภาพธรรมดาที่แปลงมาจาก HDR แล้วค่อยตามต้นฉบับ
use std::fmt::Write;

use super::super::args::VideoJob;
use super::super::parse::colors::{Tag, code};
use super::super::pieces::Line;
use super::Engine;
use super::tongue::{ColorNames, Units, say};

/// ชื่อที่ rav1e เรียก เรียงตามเลขใน H.273
type Names = &'static [(u8, &'static str)];

const PRIMARIES: Names = &[
    (1, "BT709"),
    (4, "BT470M"),
    (5, "BT470BG"),
    (6, "BT601"),
    (7, "SMPTE240"),
    (8, "GenericFilm"),
    (9, "BT2020"),
    (10, "XYZ"),
    (11, "SMPTE431"),
    (12, "SMPTE432"),
];
const TRANSFER: Names = &[
    (1, "BT709"),
    (4, "BT470M"),
    (5, "BT470BG"),
    (6, "BT601"),
    (7, "SMPTE240"),
    (8, "Linear"),
    (9, "Log100"),
    (10, "Log100Sqrt10"),
    (11, "IEC61966"),
    (12, "BT1361"),
    (13, "SRGB"),
    (14, "BT2020_10Bit"),
    (15, "BT2020_12Bit"),
    (16, "SMPTE2084"),
    (17, "SMPTE428"),
    (18, "HLG"),
];
const MATRIX: Names = &[
    (1, "BT709"),
    (4, "FCC"),
    (5, "BT470BG"),
    (6, "BT601"),
    (7, "SMPTE240"),
    (8, "YCgCo"),
    (9, "BT2020NCL"),
    (10, "BT2020CL"),
    (11, "SMPTE2085"),
    (12, "ChromatNCL"),
    (13, "ChromatCL"),
    (14, "ICtCp"),
];

const TAGS: [Tag; 4] = [Tag::Primaries, Tag::Transfer, Tag::Matrix, Tag::Range];

impl VideoJob<'_> {
    /// ป้ายของภาพที่ส่งเข้าท่อ กับผู้ใช้เป็นคนตั้งเองไหม · ว่างคือไม่รู้
    fn label(&self, tag: Tag) -> (&str, bool) {
        let (set, src) = (&self.spec.video.color, &self.src.video);
        let (typed, own, sdr) = match tag {
            Tag::Primaries => (&set.primaries, &src.primaries, "bt709"),
            Tag::Transfer => (&set.transfer, &src.transfer, "bt709"),
            Tag::Matrix => (&set.matrix, &src.matrix, "bt709"),
            Tag::Range => (&set.range, &src.range, "tv"),
        };
        if !typed.is_empty() {
            (typed, true)
        } else if self.picture().makes_sdr() {
            (sdr, false)
        } else {
            // ภาพ RGB ถูกแปลงเป็น YUV ก่อนเข้ารหัส ตารางกับช่วงไม่ใช่ของต้นฉบับแล้ว
            let label = match tag {
                Tag::Matrix => self.picture().matrix_label(),
                Tag::Range => self.picture().range_label(),
                _ => own.as_str(),
            };
            (label, false)
        }
    }

    pub(super) fn color_words(&self, e: &Engine, a: &mut Line) {
        for (tag, option) in TAGS.into_iter().zip(e.tongue.color) {
            let (label, typed) = self.label(tag);
            if let Some(name) = spoken(e, tag, label) {
                let field = if typed { self.named(tag.bind()) } else { "" };
                a.from(field, say(option, &name));
            }
        }
        if !self.src.video.is_hdr() || self.picture().makes_sdr() {
            return;
        }
        let v = &self.src.video;
        let screen = match e.tongue.units {
            Units::Steps => v.mastering.clone(),
            Units::Real => real_units(&v.mastering).unwrap_or_default(),
        };
        for (option, value) in [
            (e.tongue.mastering, &screen),
            (e.tongue.max_cll, &v.max_cll),
        ] {
            let name = option.split_whitespace().next().unwrap_or_default();
            let typed = self
                .spec
                .video
                .params
                .contains_key(name.trim_start_matches('-'));
            if !value.is_empty() && !typed {
                a.own(say(option, value));
            }
        }
    }
}

/// ชื่อที่ตัวเข้ารหัสนี้เรียกป้าย · ไม่รู้หรือไม่มีชื่อได้ None
fn spoken(e: &Engine, tag: Tag, label: &str) -> Option<String> {
    if tag == Tag::Range {
        let [tv, pc] = e.tongue.ranges;
        return match label {
            "tv" => Some(tv.into()),
            "pc" => Some(pc.into()),
            _ => None,
        };
    }
    let n = code(tag, label)?;
    Some(match e.tongue.names {
        ColorNames::Words => label.into(),
        ColorNames::Codes => n.to_string(),
        ColorNames::Rav1e => {
            let table = match tag {
                Tag::Primaries => PRIMARIES,
                Tag::Transfer => TRANSFER,
                _ => MATRIX,
            };
            let (_, name) = table.iter().find(|(c, _)| *c == n)?;
            (*name).into()
        }
    })
}

/// G(13250,34500)…L(10000000,1) เป็น G(0.265,0.69)…L(1000,0.0001)
pub(super) fn real_units(text: &str) -> Option<String> {
    let mut out = String::new();
    for part in text.split_inclusive(')') {
        let (name, pair) = part.trim_end_matches(')').split_once('(')?;
        let (a, b) = pair.split_once(',')?;
        let scale = if name == "L" { 10_000.0 } else { 50_000.0 };
        let [a, b] = [a, b].map(|n| n.trim().parse::<f64>().ok().map(|n| n / scale));
        write!(out, "{name}({},{})", a?, b?).ok()?;
    }
    (!out.is_empty()).then_some(out)
}

#[cfg(test)]
#[path = "colors_tests.rs"]
mod tests;
