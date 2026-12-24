//! ให้คะแนนภาพคู่หนึ่งด้วย SSIMULACRA2 หรือ Butteraugli (แผน encode ชั้น 4.2 · เครต fast-ssim2 กับ butteraugli)
//! ภาพเข้ามาเป็น RGB ช่วงเต็มจาก level.rs · ภาพ HDR ส่งค่า PQ หรือ HLG ตรง ๆ ให้ SSIMULACRA2 ซึ่งอ่านแสงเองได้
//! Butteraugli รับแต่แสงเชิงเส้นของแม่สีจอธรรมดา จึงแปลงให้ก่อน และบอกว่า 1.0 คือกี่ nit
use std::sync::OnceLock;

use butteraugli::{ButteraugliParams, ButteraugliReference};
use fast_ssim2::{PixelFormat, PixelView, compute_ssimulacra2};

use super::super::Size;
use super::ScoreKind;
use super::side::Light;

/// จอธรรมดาสว่างสุดเท่านี้ ค่าตั้งต้นของ Butteraugli
const SCREEN_NITS: f32 = 80.0;
/// PQ เขียนความสว่างได้ถึงเท่านี้
const PQ_NITS: f32 = 10_000.0;
/// HLG คิดที่จอสว่างสุดเท่านี้ ตาม BT.2100
const HLG_NITS: f32 = 1_000.0;

/// ภาพที่จะให้คะแนนเก็บแบบไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Sight {
    pub size: Size,
    pub light: Light,
    /// สีละ 16 บิต ไม่งั้น 8
    pub deep: bool,
}

impl Sight {
    fn wide(&self) -> usize {
        self.size.width as usize
    }

    fn high(&self) -> usize {
        self.size.height as usize
    }

    fn row(&self) -> usize {
        self.wide() * if self.deep { 6 } else { 3 }
    }

    /// ไบต์ของหนึ่งเฟรม
    pub fn bytes(&self) -> usize {
        self.row() * self.high()
    }

    pub fn score(&self, kind: ScoreKind, base: &[u8], film: &[u8]) -> Result<f64, String> {
        match kind {
            ScoreKind::Butteraugli => self.butteraugli(base, film),
            _ => self.ssimulacra2(base, film),
        }
    }

    fn ssimulacra2(&self, base: &[u8], film: &[u8]) -> Result<f64, String> {
        let format = match (self.light, self.deep) {
            (Light::Sdr, false) => PixelFormat::RGB8_SRGB,
            (Light::Sdr, true) => PixelFormat::RGB16_SRGB,
            (Light::Pq, _) => PixelFormat::RGB16_BT2100_PQ,
            (Light::Hlg, _) => PixelFormat::RGB16_BT2100_HLG_SCENE,
        };
        let Size { width, height } = self.size;
        let seen = |dots| {
            PixelView::new(dots, width, height, self.row(), &format)
                .map_err(|e| format!("SSIMULACRA2 รับภาพนี้ไม่ได้ {e}"))
        };
        compute_ssimulacra2(&seen(base)?, &seen(film)?)
            .map_err(|e| format!("SSIMULACRA2 วัดภาพนี้ไม่ได้ {e}"))
    }

    fn butteraugli(&self, base: &[u8], film: &[u8]) -> Result<f64, String> {
        let bad = |e| format!("Butteraugli วัดภาพนี้ไม่ได้ {e}");
        let nits = match self.light {
            Light::Sdr => SCREEN_NITS,
            Light::Pq => PQ_NITS,
            Light::Hlg => HLG_NITS,
        };
        let how = ButteraugliParams::new().with_intensity_target(nits);
        let (wide, high) = (self.wide(), self.high());
        let seen = if self.deep {
            let base = ButteraugliReference::new_linear(&self.linear(base), wide, high, how);
            base.and_then(|base| base.compare_linear(&self.linear(film)))
        } else {
            let base = ButteraugliReference::new(base, wide, high, how);
            base.and_then(|base| base.compare(film))
        };
        Ok(seen.map_err(bad)?.score)
    }

    /// แสงเชิงเส้นของภาพ 16 บิต 1.0 คือสว่างสุดของแสงแบบนั้น
    fn linear(&self, dots: &[u8]) -> Vec<f32> {
        let curve = curve(self.light);
        let (values, _) = dots.as_chunks::<2>();
        let mut all: Vec<f32> = values
            .iter()
            .map(|v| curve[usize::from(u16::from_le_bytes(*v))])
            .collect();
        if self.light.is_hdr() {
            let (pixels, _) = all.as_chunks_mut::<3>();
            for pixel in pixels {
                if self.light == Light::Hlg {
                    *pixel = on_display(*pixel);
                }
                *pixel = narrow(*pixel);
            }
        }
        all
    }
}

/// แสงของค่า 16 บิตทุกค่า คิดครั้งเดียว
fn curve(light: Light) -> &'static [f32] {
    static CURVES: [OnceLock<Vec<f32>>; 3] = [const { OnceLock::new() }; 3];
    let (kept, light): (_, fn(f64) -> f64) = match light {
        Light::Sdr => (&CURVES[0], srgb),
        Light::Pq => (&CURVES[1], pq),
        Light::Hlg => (&CURVES[2], hlg),
    };
    let made = || (0..=u16::MAX).map(|v| light(f64::from(v) / 65535.0) as f32);
    kept.get_or_init(|| made().collect())
}

fn srgb(v: f64) -> f64 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

/// SMPTE ST 2084 ส่วนของหนึ่งหมื่น nit
fn pq(v: f64) -> f64 {
    let (m1, m2, c1, c2, c3) = (
        0.159_301_757_812_5,
        78.84375,
        0.8359375,
        18.8515625,
        18.6875,
    );
    let e = v.powf(1.0 / m2);
    ((e - c1).max(0.0) / (c2 - c3 * e)).powf(1.0 / m1)
}

/// BT.2100 HLG แสงของฉาก ยังไม่ใช่แสงบนจอ
fn hlg(v: f64) -> f64 {
    let (a, b, c) = (0.178_832_77, 0.284_668_92, 0.559_910_73);
    if v <= 0.5 {
        v * v / 3.0
    } else {
        (((v - c) / a).exp() + b) / 12.0
    }
}

/// แสงของฉากเป็นแสงบนจอ 1000 nit ส่วนที่สว่างถูกดันขึ้น
fn on_display([r, g, b]: [f32; 3]) -> [f32; 3] {
    let light = 0.2627 * r + 0.6780 * g + 0.0593 * b;
    let push = light.max(0.0).powf(0.2);
    [r, g, b].map(|v| v * push)
}

/// แม่สี BT.2020 เป็น BT.709 (BT.2087) · สีที่จอธรรมดาทำไม่ได้ติดลบ ไม่ตัดทิ้ง
fn narrow([r, g, b]: [f32; 3]) -> [f32; 3] {
    [
        1.6605 * r - 0.5876 * g - 0.0728 * b,
        -0.1246 * r + 1.1329 * g - 0.0083 * b,
        -0.0182 * r - 0.1006 * g + 1.1187 * b,
    ]
}

#[cfg(test)]
#[path = "eyes_tests.rs"]
mod tests;
