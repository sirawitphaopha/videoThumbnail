//! ตั้งคะแนนที่อยากได้ โปรแกรมหาเลขคุณภาพให้ (BUGS ข้อ 1160 · แผน encode ชั้น 4.3 · รายงานข้อ 10.14.10 10.14.17 18.5.8)
//! ลองเข้ารหัสฉากสั้นทั่วเรื่องด้วยเลขหนึ่ง วัดคะแนน แล้วเลือกเลขถัดไป ไม่เกินหกรอบ · วิธีของ ab-av1 (Alex Butler · MIT · github.com/alexheretic/ab-av1) เขียนใหม่ ไม่ได้ยกโค้ด
//! 🔴 เลขที่เทียบกับที่ตั้งคือค่าเฉลี่ยของทุกเฟรมที่วัด ตรงกับความหมายที่เขียนข้างเลข · บอกร้อยละหนึ่งที่แย่สุดคู่ไปทุกครั้ง ฉากยากที่ภาพแตกจะได้เห็น
//! 🔴 ทำคะแนนที่ตั้งไม่ได้ต้องบอก ไม่เริ่มแปลงเงียบ ๆ ด้วยเลขที่ไม่เกี่ยวกับคะแนน · ไฟล์หนังอ่านอย่างเดียว
//!
//! search.rs เลือกว่าจะลองเลขไหนต่อ scenes.rs เลือกฉาก hunt.rs ลองกับวัดจนได้คำตอบ cmds.rs คำสั่งของหน้าจอ · ในคิวเป็นขั้นแรกของเรื่องนั้น (queue/aim.rs)
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::codecs::Codec;
use super::size::Estimate;
use super::spec::ScoreAim;
use crate::app::finish::{ApplyProblem, fail};
use crate::compare::score::ScoreKind;

pub mod cmds;
mod hunt;
mod scenes;
mod search;

pub(crate) use hunt::hunt;

/// ค่าที่ตั้งได้ทั้งสองแบบวัด · ต่ำกว่านี้ภาพแตกจนไม่มีใครตั้ง
const RANGE: std::ops::RangeInclusive<f64> = 30.0..=100.0;

/// เลขคุณภาพที่ได้กับคะแนนของมัน จดไว้กับไฟล์ที่แปลง
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct AimedCrf {
    pub kind: ScoreKind,
    /// คะแนนที่ตั้ง
    pub target: f64,
    pub crf: f64,
    /// เลขที่เอาไปเทียบกับ target
    pub got: f64,
    pub mean: f64,
    /// ค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง
    pub low1: f64,
}

/// หนึ่งรอบที่ลอง
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct CrfRound {
    /// นับจาก 1
    pub round: usize,
    pub crf: f64,
    pub got: f64,
    pub mean: f64,
    pub low1: f64,
}

/// วินาทีของต้นฉบับ to ไม่รวม
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Span {
    pub from: f64,
    pub to: f64,
}

/// ผลของการหา · คิวจำไว้กับเรื่อง
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CrfFound {
    pub kind: ScoreKind,
    pub target: f64,
    /// None คือทำคะแนนที่ตั้งไม่ได้ เหตุผลอยู่ why · คะแนนข้างล่างเป็นของรอบที่ได้สูงสุด
    pub crf: Option<f64>,
    pub got: f64,
    pub mean: f64,
    pub low1: f64,
    pub rounds: Vec<CrfRound>,
    pub scenes: Vec<Span>,
    /// ของทั้งเรื่องที่เลขนี้
    pub estimate: Option<Estimate>,
    pub notes: Vec<String>,
    pub why: String,
}

impl CrfFound {
    /// ที่จดไว้กับไฟล์ที่แปลง · ทำไม่ได้คือ None
    pub fn aimed(&self) -> Option<AimedCrf> {
        Some(AimedCrf {
            kind: self.kind,
            target: self.target,
            crf: self.crf?,
            got: self.got,
            mean: self.mean,
            low1: self.low1,
        })
    }

    /// ทำคะแนนไม่ได้ ก้อนเดียวกันทั้งในคิวและตอนคาดขนาด
    pub fn cannot(&self, src: &str) -> ApplyProblem {
        let name = Path::new(src).file_name().unwrap_or_default();
        let untouched = format!("ไฟล์ต้นฉบับ {} ไม่ถูกแตะ", name.to_string_lossy());
        fail(
            "score",
            "ทำคะแนนที่ตั้งไว้ไม่ได้",
            vec![self.why.clone(), untouched],
        )
    }
}

/// คะแนนที่ตั้งใช้ไม่ได้เพราะอะไร · hdr คือไฟล์ใหม่ยังเป็นภาพ HDR
pub(super) fn refuses(kind: ScoreKind, value: f64, hdr: bool) -> Option<String> {
    match kind {
        ScoreKind::Xpsnr | ScoreKind::Butteraugli => Some(format!(
            "ตั้งคะแนนได้เฉพาะ SSIMULACRA2 กับ VMAF {} ไม่มีเลขที่ตกลงกันว่าดีพอ ใช้วัดในห้องลองค่าได้",
            kind.title()
        )),
        _ if !RANGE.contains(&value) => Some(format!(
            "คะแนน {} ตั้งได้ {} ถึง {}",
            kind.title(),
            RANGE.start(),
            RANGE.end()
        )),
        ScoreKind::Vmaf if hdr => {
            Some("VMAF รุ่นที่แนบมาฝึกกับภาพธรรมดา ยังวัดหนัง HDR ไม่ได้ ใช้ SSIMULACRA2 แทน".into())
        }
        _ => None,
    }
}

/// ได้สูงสุดเท่าไหร่ ต่ำกว่าที่ตั้ง · 84.96 ปัดเป็น 85.0 แล้วอ่านว่าไม่ต่ำกว่า 85 จึงเพิ่มทศนิยมจนเห็นว่าต่ำกว่า
fn short_of(codec: &Codec, aim: ScoreAim, best: &CrfRound) -> String {
    let shown = |digits: usize| format!("{:.digits$}", best.got);
    let below = |text: &String| text.parse::<f64>().is_ok_and(|got| got < aim.value);
    let got = [1, 2, 4].into_iter().map(shown).find(below);
    format!(
        "{} ทำ {} ของเรื่องนี้ได้สูงสุด {} ที่ {} {} ต่ำกว่า {} ที่ตั้งไว้",
        codec.label,
        aim.kind.title(),
        got.unwrap_or_else(|| best.got.to_string()),
        codec.quality_name(),
        best.crf,
        aim.value
    )
}

#[cfg(test)]
mod same_tests;
#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(super) mod testkit;
#[cfg(test)]
mod tests;
