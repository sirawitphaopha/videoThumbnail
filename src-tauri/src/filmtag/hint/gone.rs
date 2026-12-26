//! ที่ผู้ใช้กดทิ้งหรือกดรับไปแล้ว (แผนใหญ่ข้อ 1.78) · จำเป็นช่วงเวลา ไม่ใช่เลข ดูใหม่แล้วขอบขยับก็ยังรู้ว่าเป็นอันเดิม
use serde::{Deserialize, Serialize};

use super::kinds::{HintMark, HintSpan};
use super::words::CHUNK;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Gone {
    /// ชื่อท่า หรือชนิดของคำ
    name: String,
    from: f64,
    to: f64,
}

/// ช่วงใหม่อยู่ใต้ของเดิมเกินส่วนนี้ถือว่าเป็นอันเดิม
const MOST: f64 = 0.5;

/// ช่วงที่กำลังดูว่าเคยกดไปแล้วไหม
pub struct Spot {
    name: String,
    from: f64,
    to: f64,
}

impl From<&HintSpan> for Spot {
    fn from(span: &HintSpan) -> Self {
        Self {
            name: span.name.clone(),
            from: span.from,
            to: span.to,
        }
    }
}

impl From<&HintMark> for Spot {
    fn from(mark: &HintMark) -> Self {
        Self {
            name: format!("{:?}", mark.kind).to_lowercase(),
            from: mark.at,
            to: mark.at + CHUNK,
        }
    }
}

impl From<Spot> for Gone {
    fn from(spot: Spot) -> Self {
        let Spot { name, from, to } = spot;
        Self { name, from, to }
    }
}

impl Spot {
    /// ซ้อนกันกี่วินาที คนละชื่อไม่นับ
    fn shared(&self, gone: &Gone) -> f64 {
        if self.name == gone.name {
            (self.to.min(gone.to) - self.from.max(gone.from)).max(0.0)
        } else {
            0.0
        }
    }

    /// คิดจากความยาวของช่วงใหม่ · ทิ้งช่วงสั้นไว้ ช่วงยาวที่คลุมมันยังขึ้น · ทิ้งช่วงยาวไว้ ชิ้นย่อยของมันไม่ขึ้น
    pub fn settled(&self, gone: &[Gone]) -> bool {
        let shared: f64 = gone.iter().map(|gone| self.shared(gone)).sum();
        shared > (self.to - self.from) * MOST
    }

    /// ของเดิมที่ช่วงนี้มาแทน
    pub fn replaces(&self, gone: &Gone) -> bool {
        let shorter = (self.to - self.from).min(gone.to - gone.from);
        self.shared(gone) > shorter * MOST
    }
}
