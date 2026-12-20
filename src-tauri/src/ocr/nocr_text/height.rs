//! ความสูงบรรทัด เส้นฐาน และตัดแถวใสบนของภาพซับ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

/// จำความสูงเฉลี่ยของตัวอักษรตลอดงาน ให้ตัวแบ่งบรรทัดได้ความสูงขั้นต่ำที่ปรับตามซับ · ค่าตายตัวใหญ่ไปสำหรับ DVD (สองบรรทัดรวมเป็นหนึ่ง)
/// และเล็กไปสำหรับ 4K (แถบสระบนแยกเป็นบรรทัดปลอม) · ตาม OcrLineHeightTracker
pub struct LineHeightTracker {
    pub(super) sum: Mutex<(i64, i32)>,
    pub fallback_min: i32,
}

impl Default for LineHeightTracker {
    fn default() -> Self {
        LineHeightTracker {
            sum: Mutex::new((0, 0)),
            fallback_min: 12,
        }
    }
}

impl LineHeightTracker {
    const MAX_SAMPLES: i32 = 1000;
    pub fn update(&self, letters: &[Piece]) {
        let mut s = self.sum.lock_or_recover();
        if s.1 >= Self::MAX_SAMPLES {
            return;
        }
        for p in letters {
            if let Some(b) = &p.bmp {
                s.0 += b.height() as i64;
                s.1 += 1;
            }
        }
    }
    pub fn min_line_height(&self) -> i32 {
        let s = self.sum.lock_or_recover();
        if s.1 > 20 {
            (s.0 as f64 / s.1 as f64 * 0.9).round_ties_even() as i32
        } else {
            self.fallback_min
        }
    }
    /// ความสูงเฉลี่ย ยังเห็นไม่พอได้ −1
    pub fn average(&self) -> f64 {
        let s = self.sum.lock_or_recover();
        if s.1 > 20 {
            s.0 as f64 / s.1 as f64
        } else {
            -1.0
        }
    }
}

/// บรรทัดสุดท้ายของภาพห้อยใต้เส้นฐานกี่จุด ไม่มีหางหรือบอกไม่ได้ได้ 0 · ใช้วางซับแบบชิดล่างตามเส้นฐาน "abc" กับ "jabc" จะได้อยู่ระดับเดียวกัน
/// ใช้ตัวแยกตัวอักษรของ nOCR ไม่ต้องมีฐาน · min_h 25 สำหรับภาพขนาด Blu-ray ที่เหลือ 12 · ตาม ImageBaselineFinder.GetDescent
pub fn baseline_descent(img: &Bmp, min_h: i32) -> i32 {
    if img.width() == 0 || img.height() == 0 {
        return 0;
    }
    let mut d = descent_at(img, 200, min_h);
    if d < 0 {
        d = descent_at(img, 0, min_h);
    }
    d.max(0)
}

#[allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละจุด BUGS ข้อ 195.4"
)]
pub(super) fn descent_at(img: &Bmp, min_rgb: u32, min_h: i32) -> i32 {
    let two = crate::ocr::ocrprep::make_two_color(img, min_rgb);
    let letters = split_letters(&two, 1, false, true, min_h, true, -1.0);
    let Some(last) = letters.iter().rposition(|p| p.bmp.is_some()) else {
        return -1;
    };
    let start = letters[..=last]
        .iter()
        .rposition(|p| p.is_newline())
        .map_or(0, |k| k + 1);
    let glyphs: Vec<(i32, i32, i32)> = letters[start..]
        .iter()
        .filter_map(|p| {
            p.bmp
                .as_ref()
                .map(|b| (p.top, p.top + b.height() as i32, b.height() as i32))
        })
        .collect();
    let max_h = glyphs.iter().map(|g| g.2).max().unwrap_or(0);
    let bottoms: Vec<i32> = glyphs
        .iter()
        .filter(|g| g.2 * 100 >= max_h * 45)
        .map(|g| g.1)
        .collect();
    if bottoms.is_empty() {
        return 0;
    }
    // ตัวที่ไม่มีหางนั่งบนเส้นฐาน ขอบล่างที่สูงที่สุดของตัวอักษรจึงเป็นเส้นฐาน แม้บรรทัดที่ห้อยเกือบทั้งบรรทัด ("gypsy")
    let base = *bottoms.iter().min().unwrap();
    let bottom = glyphs.iter().map(|g| g.1).max().unwrap();
    let top = glyphs.iter().map(|g| g.0).min().unwrap();
    let d = bottom - base;
    if d as f64 > (bottom - top) as f64 * 0.35 {
        0
    } else {
        d
    }
}

/// ตัดแถวใสด้านบนออก คืนภาพกับจำนวนแถวที่ตัด · ตาม NikseBitmap2.CropTop(0, ใส)
pub fn crop_top(b: &Bmp) -> (Bmp, i32) {
    let top = (0..b.height())
        .find(|&y| (0..b.width()).any(|x| b.get_pixel(x, y)[3] != 0))
        .unwrap_or(0);
    if top == 0 {
        return (b.clone(), 0);
    }
    (
        image::imageops::crop_imm(b, 0, top, b.width(), b.height() - top).to_image(),
        top as i32,
    )
}
