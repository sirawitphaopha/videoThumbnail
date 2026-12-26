//! แปลงเสียงเป็นตารางความถี่แบบที่ AST ฝึกมา (log-mel ของ Kaldi 128 แถบ 1024 เฟรม) ยกจาก mel2.mjs ที่ลองทั้งเรื่องแล้ว
use std::sync::Arc;

use realfft::{RealFftPlanner, RealToComplex};

use super::sound::RATE;

/// เฟรมละ 25 มิลลิวินาที เลื่อนทีละ 10
const WINDOW: usize = 400;
const HOP: usize = 160;
const FFT: usize = 512;
pub const BANDS: usize = 128;
pub const FRAMES: usize = 1024;
/// ตัวอย่างเสียงที่ใช้หนึ่งท่อน ราวสิบวินาที
pub const LENGTH: usize = HOP * FRAMES + WINDOW;

const EMPHASIS: f64 = 0.97;
/// ค่ากลางกับส่วนเบี่ยงเบนจาก preprocessor_config.json ของโมเดล
const MEAN: f64 = -4.267_739_3;
const SPREAD: f64 = 4.568_997_4;
/// ต่ำสุดก่อนถอด log เท่ากับ epsilon ของ f32 แบบ Kaldi
const LEAST: f64 = 1.192_092_9e-7;

fn mel(hertz: f64) -> f64 {
    1127.0 * (1.0 + hertz / 700.0).ln()
}

pub struct Mel {
    fft: Arc<dyn RealToComplex<f64>>,
    window: Vec<f64>,
    /// ความถี่ไหนนับเข้าแถบไหนเท่าไหร่
    bands: Vec<Vec<(usize, f64)>>,
}

impl Mel {
    pub fn new() -> Self {
        let top = RATE as f64 / 2.0;
        let (low, wide) = (mel(20.0), (mel(top) - mel(20.0)) / (BANDS + 1) as f64);
        let band = |n: usize| {
            let left = low + n as f64 * wide;
            let weight = |k: usize| {
                let at = mel(k as f64 * RATE as f64 / FFT as f64);
                ((at - left) / wide).min((left + 2.0 * wide - at) / wide)
            };
            let all = (0..FFT / 2).map(|k| (k, weight(k)));
            all.filter(|(_, weight)| *weight > 0.0).collect()
        };
        let turn = 2.0 * std::f64::consts::PI / (WINDOW - 1) as f64;
        Self {
            fft: RealFftPlanner::new().plan_fft_forward(FFT),
            window: (0..WINDOW)
                .map(|i| 0.5 - 0.5 * (turn * i as f64).cos())
                .collect(),
            bands: (0..BANDS).map(band).collect(),
        }
    }

    /// sound ยาว LENGTH ค่า -1 ถึง 1 · ได้ FRAMES แถว แถวละ BANDS
    pub fn table(&self, sound: &[f32]) -> Result<Vec<f32>, String> {
        let count = sound.len().max(1) as f64;
        let mean = sound.iter().map(|v| f64::from(*v)).sum::<f64>() / count;
        let mut table = Vec::with_capacity(FRAMES * BANDS);
        let (mut frame, mut waves) = (self.fft.make_input_vec(), self.fft.make_output_vec());
        for piece in sound.windows(WINDOW).step_by(HOP).take(FRAMES) {
            let level = piece.iter().map(|v| f64::from(*v) - mean).sum::<f64>() / WINDOW as f64;
            let still = |v: &f32| f64::from(*v) - mean - level;
            frame.fill(0.0);
            let mut before = piece.first().map_or(0.0, still);
            for ((out, value), weight) in frame.iter_mut().zip(piece).zip(&self.window) {
                let now = still(value);
                *out = (now - EMPHASIS * before) * weight;
                before = now;
            }
            self.fft
                .process(&mut frame, &mut waves)
                .map_err(|e| format!("แปลงเสียงเป็นความถี่ไม่ได้ {e}"))?;
            let power: Vec<f64> = waves
                .iter()
                .map(realfft::num_complex::Complex::norm_sqr)
                .collect();
            table.extend(self.bands.iter().map(|band| {
                let parts = band.iter().filter_map(|(k, w)| Some(w * power.get(*k)?));
                let sum: f64 = parts.sum();
                ((sum.max(LEAST).ln() - MEAN) / (2.0 * SPREAD)) as f32
            }));
        }
        Ok(table)
    }
}

#[cfg(test)]
#[path = "mel_tests.rs"]
mod tests;
