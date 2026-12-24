//! สรุปคะแนนรายเฟรมเป็นคะแนนเดียว จุดที่แย่สุด และเส้นกราฟ (แผน encode ชั้น 4.2)
//! low1 คือค่าเฉลี่ยของเฟรมที่แย่สุดร้อยละหนึ่ง ปัดจำนวนขึ้น อย่างน้อยหนึ่งเฟรม · ค่าเฉลี่ยทั้งเรื่องกลบฉากที่พังสั้น ๆ ตัวนี้ไม่กลบ
//! 🔴 Butteraugli เลขมากคือแย่ ทุกที่ในไฟล์นี้ถาม worse() ห้ามใช้ min กับ max ตรง ๆ
use std::cmp::Ordering;

use super::{Score, ScoreKind, Spot};

/// จุดที่แย่สุดที่บอกหน้าจอ
const WORST: usize = 5;
/// ห่างกันอย่างน้อยกี่วินาที เฟรมติดกันแย่พร้อมกันทั้งฉาก กดดูแล้วได้ภาพเดิมห้าครั้ง
const APART: f64 = 1.0;

/// แย่กว่าอยู่ก่อน
fn worse(kind: ScoreKind, a: f64, b: f64) -> Ordering {
    if kind.low_is_good() {
        b.total_cmp(&a)
    } else {
        a.total_cmp(&b)
    }
}

/// ทศนิยมสี่ตำแหน่งพอสำหรับทุกแบบ คำตอบไม่ยาวเกิน
fn short(value: f64) -> f64 {
    (value * 1e4).round() / 1e4
}

fn mean(spots: &[Spot]) -> f64 {
    spots.iter().map(|s| s.value).sum::<f64>() / spots.len() as f64
}

impl Score {
    pub(crate) fn of(kind: ScoreKind, spots: &[Spot], notes: Vec<String>) -> Self {
        let mut sorted: Vec<Spot> = spots.to_vec();
        sorted.retain(|s| s.value.is_finite());
        sorted.sort_by(|a, b| worse(kind, a.value, b.value).then(a.at.total_cmp(&b.at)));
        let Some(first) = sorted.first() else {
            return Self::refused(kind, "ไม่มีเฟรมที่เวลาตรงกันให้วัด");
        };
        let hundredth = sorted.len().div_ceil(100);
        let mut worst: Vec<Spot> = vec![];
        for spot in &sorted {
            if worst.len() == WORST {
                break;
            }
            if worst.iter().all(|w| (w.at - spot.at).abs() >= APART) {
                worst.push(Spot {
                    at: spot.at,
                    value: short(spot.value),
                });
            }
        }
        Self {
            kind,
            mean: Some(short(mean(&sorted))),
            low1: Some(short(mean(&sorted[..hundredth]))),
            min: Some(short(first.value)),
            worst,
            frames: sorted.len(),
            notes,
            why: String::new(),
        }
    }

    /// วัดไม่ได้
    pub(crate) fn refused(kind: ScoreKind, why: impl Into<String>) -> Self {
        Self {
            kind,
            mean: None,
            low1: None,
            min: None,
            worst: vec![],
            frames: 0,
            notes: vec![],
            why: why.into(),
        }
    }
}

/// เส้นกราฟไม่เกิน most จุด · จุดหนึ่งแทนหลายเฟรมเก็บเฟรมที่แย่สุดของช่วงนั้น เฉลี่ยแล้วฉากที่พังหายไปจากกราฟ
pub fn points(kind: ScoreKind, spots: &[Spot], most: usize) -> Vec<[f64; 2]> {
    let each = spots.len().div_ceil(most.max(1)).max(1);
    let worst = |part: &[Spot]| {
        let finite = part.iter().filter(|s| s.value.is_finite());
        finite.min_by(|a, b| worse(kind, a.value, b.value)).copied()
    };
    let kept = spots.chunks(each).filter_map(worst);
    kept.map(|s| [short(s.at), short(s.value)]).collect()
}

#[cfg(test)]
#[path = "tally_tests.rs"]
mod tests;
