//! ชนิดของเสียงในเรื่อง ฟังสิบวินาทีทุกยี่สิบวินาทีด้วย AST แล้วรวม 527 ชนิดเหลือแปดกลุ่ม (แผนใหญ่ข้อ 1.54 · รายงานข้อ 7.2.2)
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::Miss;
use super::brain::Brain;
use super::kinds::HintSound;
use super::mel::{BANDS, FRAMES, LENGTH, Mel};
use super::sound::{RATE, listen};
use super::spans::join;
use super::work::Pieces;

/// ฟังทุกกี่วินาที
pub const EVERY: f64 = 20.0;
/// คะแนนเท่านี้ขึ้นไปนับว่าได้ยิน หนึ่งในพัน
const HEARD: u16 = 100;
/// ช่วงเดียวกันที่ห่างไม่เกินนี้รวมกัน วินาที
const JOIN: f64 = 60.0;

const GROUPS: usize = 8;
/// ชื่อกลุ่มกับเลขชนิดเสียงของ AudioSet ที่อยู่ในกลุ่ม
/// กลุ่มครางรวมเสียงสัตว์ เสียงเด็ก และฮัมเพลง ซึ่งโมเดลเรียกเสียงครางผิดเป็นชื่อพวกนี้บ่อย
const KINDS: [(&str, &[usize]); GROUPS] = [
    ("คุยกัน", &[0, 1, 2, 4, 5]),
    (
        "คราง หอบ หายใจแรง",
        &[
            6, 14, 22, 23, 24, 26, 37, 38, 39, 41, 42, 44, 45, 46, 72, 73, 74, 80,
        ],
    ),
    ("น้ำ", &[288, 297, 370, 372, 445, 449, 450, 452]),
    ("หัวเราะ", &[16, 18, 19, 20, 21]),
    ("ดนตรี", &[137]),
    ("ตบ กระทบ", &[63, 125, 460, 467, 468, 471]),
    ("เสียงสั่น", &[130, 382, 496, 516, 523]),
    ("รถ", &[300, 306, 307, 308, 328, 329, 330, 331, 333]),
];

/// คะแนนสูงสุดของแต่ละกลุ่มในหนึ่งท่อน หนึ่งในพัน
pub type Mix = [u16; GROUPS];

/// คะแนนทุกท่อน ท่อนที่ n เริ่มวินาทีที่ n คูณ every
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Sounded {
    pub model: String,
    pub every: f64,
    pub mixes: Vec<Mix>,
}

impl Sounded {
    pub fn new(model: &str, mixes: Vec<Mix>) -> Self {
        Self {
            model: model.into(),
            every: EVERY,
            mixes,
        }
    }

    /// เฉพาะกลุ่มที่เจอในเรื่องนี้ · ได้ยินท่อนเดียวโดด ๆ ไม่นับ
    pub fn groups(&self) -> Vec<HintSound> {
        let one = |(group, (name, _)): (usize, &(&str, &[usize]))| {
            let on: Vec<bool> = self.mixes.iter().map(|mix| hears(mix, group)).collect();
            let near = |n: usize| {
                let around = on.iter().skip(n.saturating_sub(1));
                let around = around.take(if n == 0 { 2 } else { 3 });
                around.filter(|on| **on).count() >= 2
            };
            let spans = (0..on.len()).filter(|n| near(*n));
            let spans = spans.map(|n| (n as f64 * self.every, (n + 1) as f64 * self.every));
            let spans = join(spans, JOIN);
            (!spans.is_empty()).then(|| HintSound {
                name: (*name).into(),
                spans,
            })
        };
        KINDS.iter().enumerate().filter_map(one).collect()
    }
}

/// ป้ายคนพูดของโมเดลปนเสียงคราง จึงนับว่าคุยกันเฉพาะท่อนที่เสียงพูดชัดกว่าเสียงคราง
fn hears(mix: &Mix, group: usize) -> bool {
    let [talk, moan, ..] = *mix;
    let score = mix.get(group).copied().unwrap_or_default();
    score >= HEARD && (group != 0 || talk > moan)
}

/// คะแนนดิบ 527 ชนิดเหลือแปดกลุ่ม
fn mix_of(raw: &[f32]) -> Mix {
    KINDS.map(|(_, kinds)| {
        let scores = kinds.iter().filter_map(|kind| raw.get(*kind));
        let most = scores.copied().fold(f32::NEG_INFINITY, f32::max);
        (1000.0 / (1.0 + (-most).exp())).round() as u16
    })
}

pub struct Listener<'a> {
    pub tools: &'a Path,
    pub ocr: &'a Path,
    pub model: &'a Path,
    pub film: &'a Path,
    pub over: &'a dyn Fn() -> bool,
}

impl Listener<'_> {
    pub fn total(duration: f64) -> usize {
        ((duration - LENGTH as f64 / RATE as f64) / EVERY)
            .floor()
            .max(0.0) as usize
            + 1
    }

    /// ฟังต่อจากท่อนที่ค้างไว้จนจบเรื่อง
    pub fn run(&self, work: &mut Pieces<Mix>, heard: &dyn Fn(usize)) -> Result<(), Miss> {
        let mut brain = Brain::open(self.ocr, self.model).map_err(Miss::Broken)?;
        let mel = Mel::new();
        let from = work.done.len() as f64 * EVERY;
        // หนึ่งก้อนคือยี่สิบวินาที ใช้เฉพาะสิบวินาทีแรก
        let size = RATE * EVERY as usize * 2;
        let mut sound = listen(self.tools, self.film, from, move |_| size)?;
        while let Some(block) = sound.next(self.over)? {
            let (values, _) = block.as_chunks::<2>();
            let wave: Vec<f32> = values
                .iter()
                .take(LENGTH)
                .map(|v| f32::from(i16::from_le_bytes(*v)) / 32768.0)
                .collect();
            if wave.len() < LENGTH {
                break;
            }
            let table = mel.table(&wave).map_err(Miss::Broken)?;
            let raw = brain.ask([1, FRAMES, BANDS], table).map_err(Miss::Broken)?;
            work.push(mix_of(&raw)).map_err(Miss::Broken)?;
            heard(work.done.len());
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "sounds_tests.rs"]
mod tests;
