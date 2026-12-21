//! ลายนิ้วมือภาพกับตัวเทียบรูป (BUGS ข้อ 370.4 พี่กันสั่ง "งั้นเขียนเพิ่มเลย ให้ครอบคลุม" · ไม่ใช้ห้องสมุด image_hasher ROADMAP ข้อ 61.4)
//!
//! สองแบบคู่กัน กันตัดสินผิดจากแบบเดียว
//! - dHash 64 บิต ย่อเป็นภาพเทา 9 × 8 เทียบความสว่างกับจุดข้างขวา ทนการบีบอัด JPEG กับการย่อขยาย
//! - aHash 64 บิต ย่อเป็น 8 × 8 เทียบกับความสว่างเฉลี่ย
//!
//! เกณฑ์ (BUGS ข้อ 370.14) ต่างไม่เกิน 10 บิตทั้งคู่คือรูปเดียวกัน · ไม่เกิน 20 ใกล้กันให้คนดู · เกิน 20 คนละรูป
//! ปกไม่ตรงไม่ได้แปลว่าคนละเรื่องเสมอ ปกกล่องดีวีดีกับปกฉบับดาวน์โหลดของ FANZA อาร์ตต่างกันได้ (BUGS ข้อ 374.1)

use image::imageops::FilterType;
use image::{DynamicImage, GrayImage};
use serde::{Deserialize, Serialize};

pub const SAME_MAX: u32 = 10;
pub const NEAR_MAX: u32 = 20;

fn small_gray(img: &DynamicImage, w: u32, h: u32) -> GrayImage {
    image::imageops::resize(&img.to_luma8(), w, h, FilterType::Triangle)
}

pub fn dhash(img: &DynamicImage) -> u64 {
    let g = small_gray(img, 9, 8);
    let mut bits = 0u64;
    for y in 0..8 {
        for x in 0..8 {
            bits <<= 1;
            if g.get_pixel(x, y)[0] > g.get_pixel(x + 1, y)[0] {
                bits |= 1;
            }
        }
    }
    bits
}

pub fn ahash(img: &DynamicImage) -> u64 {
    let g = small_gray(img, 8, 8);
    let mean = g.pixels().map(|p| u32::from(p[0])).sum::<u32>() / 64;
    let mut bits = 0u64;
    for p in g.pixels() {
        bits <<= 1;
        if u32::from(p[0]) > mean {
            bits |= 1;
        }
    }
    bits
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Compare {
    /// บิตที่ต่างกันจาก 64
    pub dhash: u32,
    pub ahash: u32,
    /// same · near · different
    pub verdict: String,
}

pub fn compare(a: &DynamicImage, b: &DynamicImage) -> Compare {
    let d = (dhash(a) ^ dhash(b)).count_ones();
    let h = (ahash(a) ^ ahash(b)).count_ones();
    let worst = d.max(h);
    let verdict = if worst <= SAME_MAX {
        "same"
    } else if worst <= NEAR_MAX {
        "near"
    } else {
        "different"
    };
    Compare {
        dhash: d,
        ahash: h,
        verdict: verdict.to_string(),
    }
}

/// เปิดรูปโดยดูชนิดจากเนื้อไฟล์ ไม่เชื่อนามสกุล · เว็บส่ง PNG มาในลิงก์ .jpg ปกที่เก็บเป็น .jpg เปิดไม่ได้ (BUGS ข้อ 583.6 ปก FC2-PPV-4926693)
pub fn open(path: &str) -> Result<DynamicImage, String> {
    let fail = |e: &dyn std::fmt::Display| format!("อ่านรูป {path} ไม่ได้ {e}");
    image::ImageReader::open(path)
        .map_err(|e| fail(&e))?
        .with_guessed_format()
        .map_err(|e| fail(&e))?
        .decode()
        .map_err(|e| fail(&e))
}

/// หาตำแหน่งแนวนอนที่ภาพเล็ก (ปกหน้าอย่างเดียว) อยู่บนภาพใหญ่ (ปกเต็มกล่อง) · คืน (ขอบซ้ายเป็นสัดส่วนความกว้าง, ความกว้างเป็นสัดส่วน, ต่างเฉลี่ยต่อจุด 0 ถึง 255)
/// ย่อทั้งสองให้สูง 64 จุดเท่ากัน แล้วลองความกว้างของภาพเล็กหลายแบบ 80 ถึง 115 เปอร์เซ็นต์ของสัดส่วนเดิม เลื่อนทีละจุด
/// ลองหลายความกว้างเพราะปกเล็กของ FANZA (147 × 200 สัดส่วน 0.735) ถูกยืดกว้างกว่าปกหน้าจริง (สัดส่วนราว 0.705)
/// เดิมใช้สัดส่วนเดียว กรอบที่ได้เลื่อนเข้าไปกินสันกล่องราว 2 เปอร์เซ็นต์ (BUGS ข้อ 377 ลองกับ CAWB-040 ได้ขอบ 0.505 ที่ถูกคือราว 0.525)
pub fn find_horizontal(big: &DynamicImage, small: &DynamicImage) -> Option<(f32, f32, f32)> {
    const H: u32 = 64;
    if big.height() == 0 || small.height() == 0 {
        return None;
    }
    let bw = ((big.width() as f32) * H as f32 / big.height() as f32).round() as u32;
    let base = (small.width() as f32) * H as f32 / small.height() as f32;
    let bg = image::imageops::resize(&big.to_luma8(), bw, H, FilterType::Triangle);
    let mut best: Option<(u32, u32, f32)> = None;
    for pct in (80..=115).step_by(3) {
        let sw = (base * pct as f32 / 100.0).round() as u32;
        if sw == 0 || bw < sw {
            continue;
        }
        let sg = image::imageops::resize(&small.to_luma8(), sw, H, FilterType::Triangle);
        for x0 in 0..=(bw - sw) {
            let mut sum = 0u64;
            for y in 0..H {
                for x in 0..sw {
                    sum += u64::from(bg.get_pixel(x0 + x, y)[0].abs_diff(sg.get_pixel(x, y)[0]));
                }
            }
            let mean = sum as f32 / (sw * H) as f32;
            if best.is_none_or(|(_, _, m)| mean < m) {
                best = Some((x0, sw, mean));
            }
        }
    }
    let (cx, csw, cm) = best?;
    // รอบละเอียด ย่อเหลือสูงไม่เกิน 400 จุด หาใหม่รอบตำแหน่งที่ได้ บวกลบ 3 ขั้นของรอบหยาบ ความกว้างบวกลบ 3 เปอร์เซ็นต์ทีละครึ่ง
    // (BUGS ข้อ 382 รอบหยาบสูง 64 จุด ปกกว้าง 800 เหลือราว 95 จุด หนึ่งขั้นคือ 8 จุดภาพ ปก 20 กว่าใบได้คำตอบ 413 เหมือนกันหมด)
    let h2 = big.height().min(400);
    if h2 <= H {
        return Some((cx as f32 / bw as f32, csw as f32 / bw as f32, cm));
    }
    let bw2 = ((big.width() as f32) * h2 as f32 / big.height() as f32).round() as u32;
    let k = bw2 as f32 / bw as f32;
    let bg2 = image::imageops::resize(&big.to_luma8(), bw2, h2, FilterType::Triangle);
    let lo = ((cx as f32 - 3.0) * k).max(0.0) as u32;
    let hi = ((cx as f32 + 3.0) * k) as u32;
    let mut fine: Option<(u32, u32, f32)> = None;
    for half in -6i32..=6 {
        let sw2 = (csw as f32 * k * (1.0 + half as f32 * 0.005)).round() as u32;
        if sw2 == 0 || sw2 > bw2 {
            continue;
        }
        let sg2 = image::imageops::resize(&small.to_luma8(), sw2, h2, FilterType::Triangle);
        // เทียบทุกจุดที่สองในแนวตั้ง ลดเวลาลงครึ่งหนึ่ง ความละเอียดแนวนอนยังเต็ม
        for x0 in lo..=hi.min(bw2 - sw2) {
            let mut sum = 0u64;
            let mut n = 0u64;
            for y in (0..h2).step_by(2) {
                for x in 0..sw2 {
                    sum += u64::from(bg2.get_pixel(x0 + x, y)[0].abs_diff(sg2.get_pixel(x, y)[0]));
                    n += 1;
                }
            }
            let mean = sum as f32 / n.max(1) as f32;
            if fine.is_none_or(|(_, _, m)| mean < m) {
                fine = Some((x0, sw2, mean));
            }
        }
    }
    fine.map(|(x0, sw2, m)| (x0 as f32 / bw2 as f32, sw2 as f32 / bw2 as f32, m))
        .or(Some((cx as f32 / bw as f32, csw as f32 / bw as f32, cm)))
}

/// เทียบสองรูปจากไฟล์ ให้หน้าจอใช้ วางสองรูปข้างกันเมื่อไม่ใช่รูปเดียวกัน (BUGS ข้อ 370.5)
#[tauri::command]
pub async fn image_compare(a: String, b: String) -> Result<Compare, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(compare(&open(&a)?, &open(&b)?)))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    /// ภาพทดสอบ ลายแถบเฉียงกับวงกลม ไม่ต้องใช้ไฟล์
    fn pattern(w: u32, h: u32, seed: u32) -> DynamicImage {
        let img = RgbImage::from_fn(w, h, |x, y| {
            let cx = (x * 100 / w) as i32 - 50;
            let cy = (y * 100 / h) as i32 - 50;
            let ring = if cx * cx + cy * cy < (20 + seed as i32) * (20 + seed as i32) {
                200
            } else {
                30
            };
            let v = ((x * 7 + y * 3 + seed * 40) % 255) as u8 / 4 + ring as u8 / 2;
            Rgb([v, v.wrapping_add(seed as u8 * 30), 255 - v])
        });
        DynamicImage::ImageRgb8(img)
    }

    #[test]
    fn same_picture_resized_is_same_different_is_different() {
        let a = pattern(800, 538, 0);
        let a_small = a.resize_exact(400, 269, FilterType::Triangle);
        let c = compare(&a, &a_small);
        assert_eq!(c.verdict, "same", "{c:?}");
        let b = pattern(800, 538, 3);
        let d = compare(&a, &b);
        assert_ne!(d.verdict, "same", "{d:?}");
    }

    #[test]
    fn finds_front_cover_on_full_jacket() {
        // ปกเต็มกล่อง ซ้ายเป็นลายหนึ่ง ขวา (ปกหน้าที่ 52.5 เปอร์เซ็นต์) เป็นอีกลาย
        let back = pattern(420, 538, 1);
        let front = pattern(380, 538, 4);
        let mut full = RgbImage::new(800, 538);
        image::imageops::replace(&mut full, &back.to_rgb8(), 0, 0);
        image::imageops::replace(&mut full, &front.to_rgb8(), 420, 0);
        let full = DynamicImage::ImageRgb8(full);
        // ปกเล็กแบบ FANZA ถูกยืดกว้างกว่าปกหน้าจริง 147 × 200 (สัดส่วน 0.735 ของจริง 0.706)
        let ps = front.resize_exact(147, 200, FilterType::Triangle);
        let (x, w, err) = find_horizontal(&full, &ps).unwrap_or((0.0, 0.0, 999.0));
        assert!(
            (x - 0.525).abs() < 0.004,
            "ขอบซ้ายปกหน้า {x} ต้องคลาดไม่เกิน 3 จุดภาพ"
        );
        assert!((w - 0.475).abs() < 0.02, "ความกว้าง {w}");
        assert!(err < 10.0, "ต่างเฉลี่ย {err}");
    }
}
