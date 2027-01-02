//! คะแนนว่าภาพเหมือนต้นฉบับแค่ไหน สี่แบบวัด (แผน encode ชั้น 4.2 · รายงานข้อ 10.14.14 10.14.17 10.14.19)
//! 🔴 คะแนนคือความเหมือนต้นฉบับ ไม่ใช่ความสวย · คนละแบบวัดเทียบเลขกันไม่ได้ จึงมี kind ติดไปทุกก้อน
//! 🔴 สองข้างต้องเป็นเฟรมเดียวกัน ขนาด สี และแสงเดียวกันก่อนวัด ปรับอะไรบอกใน notes ทุกครั้ง · ทำให้เท่ากันไม่ได้ไม่วัด บอกเหตุผลใน why
//!
//! side.rs ภาพข้างหนึ่งกับป้ายสีของมัน level.rs ปรับสองข้างให้เท่ากัน place.rs หาว่าขอบที่ถูกตัดอยู่ตรงไหน
//! feed.rs ถอดภาพทีละเฟรม pairs.rs จับคู่ด้วยเวลา crew.rs แบ่งให้หลายเธรดวัด eyes.rs SSIMULACRA2 กับ Butteraugli meters.rs VMAF กับ XPSNR ของ ffmpeg
//! tally.rs สรุปเป็นคะแนน · whole.rs วัดทั้งไฟล์ cmds.rs คำสั่งของหน้าจอ · ห้องลองค่า (vencode/lab) เรียก measure เอง
use std::path::Path;

use serde::{Deserialize, Serialize};

pub mod cmds;
mod crew;
mod eyes;
mod feed;
mod level;
mod meters;
mod pairs;
mod place;
mod side;
mod tally;
mod whole;

pub(crate) use super::desk::Desk;
pub(crate) use super::film::Film;
pub(crate) use super::link::moved;
pub(crate) use super::shots::ROOM;
pub(crate) use super::small::{Part, Small, WIDE, read as small_frames};
pub(crate) use super::tool::{Miss, Tool, many};
pub(crate) use level::{Level, trim};
pub(crate) use side::{Paint, Side};

use super::Size;
use crate::vencode::Ctx;
use crate::vencode::dynamic::plan::odd_colors;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScoreKind {
    Ssimulacra2,
    Vmaf,
    Xpsnr,
    Butteraugli,
}

impl ScoreKind {
    pub fn title(self) -> &'static str {
        match self {
            Self::Ssimulacra2 => "SSIMULACRA2",
            Self::Vmaf => "VMAF",
            Self::Xpsnr => "XPSNR",
            Self::Butteraugli => "Butteraugli",
        }
    }

    /// ชื่อที่จดลงไฟล์ ตัวเดียวกับที่ส่งให้หน้าจอ
    pub fn id(self) -> &'static str {
        match self {
            Self::Ssimulacra2 => "ssimulacra2",
            Self::Vmaf => "vmaf",
            Self::Xpsnr => "xpsnr",
            Self::Butteraugli => "butteraugli",
        }
    }

    /// เลขน้อยคือเหมือนต้นฉบับกว่า กลับด้านกับแบบอื่น
    pub fn low_is_good(self) -> bool {
        self == Self::Butteraugli
    }
}

/// คะแนนของเฟรมหนึ่ง
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Spot {
    /// วินาทีของต้นฉบับ
    pub at: f64,
    pub value: f64,
}

/// ผลของการวัดหนึ่งรอบ
#[derive(Debug, Default)]
pub(crate) struct Measured {
    /// คะแนนทีละเฟรม เวลานับจากเฟรมแรกที่เทียบ เรียงตามเวลา
    pub spots: Vec<Spot>,
    /// ในเฟรมของต้นฉบับระหว่างคู่แรกกับคู่สุดท้าย มีส่วนเท่านี้ (0 ถึง 1) ที่อีกไฟล์ไม่มีเฟรมเดียวกัน
    /// ตัววัดบางตัวไม่ให้คะแนนทุกคู่ จึงนับจากคู่ ไม่ใช่จากจำนวนคะแนน
    pub missing: f64,
}

/// ส่วนของเฟรมที่ไม่มีคู่ ในเฟรมทั้งหมด
fn share(alone: usize, paired: usize) -> f64 {
    alone as f64 / (alone + paired).max(1) as f64
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Score {
    pub kind: ScoreKind,
    /// None คือวัดไม่ได้ เหตุผลอยู่ why
    pub mean: Option<f64>,
    /// ค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง อย่างน้อยหนึ่งเฟรม
    pub low1: Option<f64>,
    /// ค่าของเฟรมที่แย่สุด
    pub min: Option<f64>,
    /// แย่สุดขึ้นก่อน
    pub worst: Vec<Spot>,
    /// วัดจริงกี่เฟรม
    pub frames: usize,
    /// ปรับอะไรก่อนวัด
    pub notes: Vec<String>,
    /// วัดไม่ได้เพราะอะไร ว่างคือวัดได้
    pub why: String,
}

/// คะแนนของทั้งไฟล์ กับเส้นกราฟ
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ScoreRun {
    #[serde(flatten)]
    pub score: Score,
    /// คู่ละ [วินาทีของต้นฉบับ คะแนน] เรียงตามเวลา
    pub points: Vec<[f64; 2]>,
    /// อ่านไฟล์ไม่จบ คะแนนเป็นของส่วนที่ได้ ห้ามจดเป็นของทั้งไฟล์
    #[serde(skip)]
    pub partial: bool,
    /// วัดตอนผู้ใช้เลื่อนเฟรมเอง ไม่ใช่คะแนนของไฟล์ ห้ามจด
    #[serde(skip)]
    pub moved: bool,
}

/// การวัดหนึ่งรอบ · เวลา 0 ของทั้งสองข้างคือเฟรมแรกที่จะเทียบ
#[derive(Clone, Copy)]
pub(crate) struct Bout<'a> {
    /// ต้นฉบับ
    pub base: &'a Side,
    pub film: &'a Side,
    pub level: &'a Level,
    /// วัดหนึ่งเฟรมทุกกี่เฟรม
    pub every: usize,
    /// โฟลเดอร์ทำงานของ ffmpeg กราฟของงานอ้างไฟล์ซับในนี้ด้วยชื่อสั้น
    pub cwd: &'a Path,
}

/// วัดหนึ่งในทุกกี่เฟรม ให้เหลือไม่เกิน most เฟรม · ภาพใหญ่กว่า 1080p วัดน้อยลงตามส่วน ใช้เวลาเท่ากัน
pub(crate) fn one_in(frames: f64, size: Size, most: f64) -> usize {
    let dots = f64::from(size.width) * f64::from(size.height);
    let big = (dots / (1920.0 * 1080.0)).max(1.0);
    (frames * big / most).ceil().max(1.0) as usize
}

/// on ได้เวลาของเฟรมที่ถึงแล้ว
pub(crate) fn measure(
    kind: ScoreKind,
    bout: &Bout,
    cx: &Ctx,
    on: &mut dyn FnMut(f64),
) -> Result<Measured, Miss> {
    match kind {
        ScoreKind::Ssimulacra2 | ScoreKind::Butteraugli => crew::measure(kind, bout, cx, on),
        ScoreKind::Vmaf | ScoreKind::Xpsnr => meters::measure(kind, bout, cx, on),
    }
}

/// สิ่งที่ต้องรู้ก่อนเอาเลขของแบบวัดนี้ไปเทียบกับที่อื่น
pub(crate) fn kind_note(kind: ScoreKind, level: &Level) -> Option<String> {
    meters::model_note(kind, level.size.width)
}

/// สีที่ถอดได้ไม่ใช่สีจริง วัดแล้วได้คะแนนความเหมือนของภาพที่เพี้ยนทั้งคู่ · dv คือโปรไฟล์ Dolby Vision ของไฟล์
/// หน้าเทียบ ห้องลองค่า และตัวหา crf ถามที่นี่ที่เดียว
pub(crate) fn unmeasurable(dv: &str) -> Option<String> {
    odd_colors(dv).map(|why| format!("{why} จึงยังวัดคะแนนไม่ได้"))
}

/// แบบวัดนี้ใช้กับภาพคู่นี้ไม่ได้เพราะอะไร
pub(crate) fn refusal(kind: ScoreKind, level: &Level) -> Option<String> {
    (kind == ScoreKind::Vmaf && level.light.is_hdr())
        .then(|| "VMAF รุ่นที่แนบมาฝึกกับภาพธรรมดา ยังวัดหนัง HDR ไม่ได้ ใช้ SSIMULACRA2 แทน".into())
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(crate) mod testkit;
#[cfg(test)]
mod tests;
