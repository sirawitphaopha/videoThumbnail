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

/// บรรทัดสุดท้ายของภาพห้อยใต้เส้นฐานกี่จุด ไม่มีหางได้ 0 · ใช้วางซับแบบชิดล่างตามเส้นฐาน "abc" กับ "jabc" จะได้อยู่ระดับเดียวกัน
/// ไม่เจอตัวอักษร หรือคำไทยที่ทุกตัวมีสระล่าง ("ดูสู้รู้") บอกเส้นฐานไม่ได้ ได้ None
/// ใช้ตัวแยกตัวอักษรของ nOCR ไม่ต้องมีฐาน · ต้นแบบ ImageBaselineFinder.GetDescent ของ Subtitle Edit ซึ่งคิดจากอักษรอังกฤษ
/// ต้นแบบมองสระอูที่ลอยใต้บรรทัดไทยเป็นอีกบรรทัด วัดได้ 0 · ตรงนี้หาบรรทัดสุดท้ายด้วยตัวแบ่งบรรทัดที่รู้จักไทย แล้วใช้ระดับที่ตัวอักษรส่วนมากนั่งอยู่ (BUGS ข้อ 983.1)
pub fn baseline_descent(img: &Bmp) -> Option<i32> {
    let lines = crate::ocr::ocrprep::split_lines(img);
    let line = &lines.last()?.img;
    // เนื้อตัวหนังสือไม่รวมขอบดำก่อน · ซับสีเข้มไม่มีจุดสว่างพอ ใช้ทั้งภาพ
    let two = [200, 0]
        .into_iter()
        .map(|min_rgb| crate::ocr::ocrprep::make_two_color(line, min_rgb))
        .find(|t| t.pixels().any(|p| p[3] != 0))?;
    // ความสูงขั้นต่ำเท่าทั้งภาพ ไม่ให้แถบสระล่างแยกออกเป็นบรรทัดของตัวเอง
    let letters = split_letters(&two, 1, false, true, line.height() as i32, true, -1.0);
    let glyphs: Vec<(i32, i32)> = letters
        .iter()
        .filter_map(|p| {
            let h = p.bmp.as_ref()?.height() as i32;
            Some((p.top + h, h))
        })
        .collect();
    let bottom = glyphs.iter().map(|g| g.0).max()?;
    let mut heights: Vec<i32> = glyphs.iter().map(|g| g.1).collect();
    heights.sort_unstable();
    // เครื่องหมายเล็กอย่างจุลภาคกับฟันหนู ไม่ได้นั่งบนเส้นฐาน
    let small = heights[heights.len() / 2] / 2;
    let sits: Vec<i32> = glyphs.iter().filter(|g| g.1 > small).map(|g| g.0).collect();
    // ระดับที่มีขอบล่างของตัวอักษรอยู่ใกล้กันมากสุด · เท่ากันเลือกระดับที่สูงกว่า เพราะตัวที่ต่ำกว่าคือตัวที่มีหาง
    let near = |y: i32| sits.iter().filter(|b| (**b - y).abs() <= 1).count();
    let base = sits.iter().copied().max_by_key(|&y| (near(y), -y))?;
    if bottom - base > 1 {
        return Some(bottom - base);
    }
    // ไม่มีหาง หรือตัวส่วนมากมีหาง · หางยาวไม่เกิน 35% ของบรรทัด
    let tall = bottom - letters.iter().map(|p| p.top).min().unwrap_or(0);
    let tail = |y: i32| (bottom - y) * 100 / tall.max(1);
    if row_above_gap(&two, bottom).is_some_and(|y| tail(y) <= 35) {
        return None;
    }
    // คำอย่าง "gypsy" ใช้ตัวที่ไม่มีหาง ขอบล่างมีแค่สองระดับ · คานะขอบล่างกระจายหลายระดับ ไม่ใช่หาง
    let high = sits.iter().copied().min()?;
    let two_levels = sits.iter().all(|y| bottom - y <= 1 || y - high <= 1);
    Some(if two_levels && (15..=35).contains(&tail(high)) {
        bottom - high
    } else {
        0
    })
}

/// ขอบล่างของเนื้อตัวหนังสือที่อยู่เหนือแถวว่างแถวแรก นับขึ้นจาก bottom · ไม่มีแถวว่างได้ None
fn row_above_gap(two: &Bmp, bottom: i32) -> Option<i32> {
    let inked = |y: &i32| (0..two.width()).any(|x| two.get_pixel(x, *y as u32)[3] != 0);
    let gap = (0..bottom.min(two.height() as i32))
        .rev()
        .find(|y| !inked(y))?;
    (0..gap).rev().find(inked).map(|y| y + 1)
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
