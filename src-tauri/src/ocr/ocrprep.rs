//! แต่งภาพซับก่อนอ่าน และแบ่งภาพเป็นบรรทัด (แผน OCR ขั้น 2 · BUGS ข้อ 143)
//! ① แต่งภาพตามหน้าต่างแต่งภาพของ Subtitle Edit ครอปส่วนใส ลบขอบ กลับสี สีเดียวตามระดับความมืด ขาวดำแบบ Otsu
//!    ของชั้นหนังเพิ่ม ขยายภาพเล็ก (ซับ VobSub 480p ตัวหนังสือสูงไม่กี่จุด ตัวอ่านแยกตัวอักษรไม่ออก)
//! ② แบ่งบรรทัดจากแถวที่ใสทั้งแถว แบบที่ลองกับซับ ACCA แล้ว PP-OCRv6 small อ่านถูก 436 จาก 439 ภาพ (docs/research/ocr-ซับรูป.md)
//!    ของชั้นหนังเพิ่ม สระบน สระล่าง วรรณยุกต์ไทย จุดของ i และเครื่องหมายบนตัวอักษรที่แยกเป็นแถบบางเหนือหรือใต้บรรทัด ต่อกลับเข้าบรรทัดของมัน
//!    เดิมตอนลอง แถบที่เตี้ยกว่า 6 จุดถูกทิ้ง ภาษาไทยจะเสียวรรณยุกต์ไปทั้งแถว
//! ③ ตัวแบ่งบรรทัดของ Subtitle Edit (ใช้กับ nOCR ในขั้น 5 และหาก้อนบรรทัดที่วางห่างกันเพื่อใส่ตำแหน่งทีละก้อน)
//!    กรอบหมึก (BitmapInkBounds) และเกณฑ์ขาวดำก่อนจับคู่ (OcrTwoColorThreshold)
//!
//! แปลจากซอร์ส Subtitle Edit (src/ui/Features/Ocr/PreProcessingSettings.cs · src/libuilogic/Ocr/OcrTwoColorThreshold.cs
//! BitmapInkBounds.cs NikseBitmap2.cs NikseBitmapImageSplitter2.cs) สัญญา MIT
//!   Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//! ตัวหาเส้นฐาน (ImageBaselineFinder.cs) ใช้ตัวแยกตัวอักษรของ nOCR จึงทำในขั้น 5 พร้อมตัวแยกตัวอักษร
// ตัวอ่านทุกตัว (ขั้น 3 ถึง 7) กับตัวคุมงาน (ขั้น 10) เป็นคนเรียก ระหว่างนี้ยังไม่มีผู้ใช้นอกเทส
#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use image::{Rgba, RgbaImage};

/// ค่าตั้งของการแต่งภาพ ตาม PreProcessingSettings ของ Subtitle Edit บวกการขยายภาพของชั้นหนัง
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Prep {
    pub crop_transparent: bool,
    pub invert: bool,
    pub binarize: bool,
    pub remove_borders: bool,
    pub border_size: u32,
    pub to_one_color: bool,
    /// 0–255 จุดที่สว่างไม่เกินค่านี้กลายเป็นใส ที่สว่างกว่ากลายเป็นสีขาว
    pub one_color_threshold: u8,
    /// ขยายภาพจนบรรทัดสูงอย่างน้อยเท่านี้ (จุด) · 0 คือไม่ขยาย
    pub upscale_to: u32,
}

impl Default for Prep {
    fn default() -> Self {
        Prep {
            crop_transparent: false,
            invert: false,
            binarize: false,
            remove_borders: false,
            border_size: 2,
            to_one_color: false,
            one_color_threshold: 128,
            upscale_to: 0,
        }
    }
}

/// แต่งภาพตามลำดับของ PreProcess ใน Subtitle Edit · ครอปส่วนใส ลบขอบ (แล้วครอปซ้ำ) กลับสี สีเดียว ขาวดำ แล้วขยายภาพเล็กเป็นขั้นสุดท้าย
pub fn preprocess(img: &RgbaImage, p: &Prep) -> RgbaImage {
    let mut b = img.clone();
    if p.crop_transparent {
        b = crop_transparent(&b).0;
    }
    if p.remove_borders {
        b = remove_border(&b, p.border_size);
        if p.crop_transparent {
            b = crop_transparent(&b).0;
        }
    }
    if p.invert {
        invert(&mut b);
    }
    if p.to_one_color {
        b = one_color(&b, p.one_color_threshold);
    }
    if p.binarize {
        b = binarize_otsu(&b);
    }
    if p.upscale_to > 0 {
        let f = upscale_factor(&split_lines(&b), p.upscale_to);
        if f > 1 {
            b = upscale(&b, f);
        }
    }
    b
}

/// ครอปให้เหลือกรอบของจุดที่ไม่ใสเลย (alpha > 0) · ไม่มีจุดเลยคืนภาพเดิม · คืนตำแหน่งที่ครอปด้วย
pub fn crop_transparent(img: &RgbaImage) -> (RgbaImage, (u32, u32)) {
    match ink_bounds(img, 0) {
        Some((x, y, w, h)) => (
            image::imageops::crop_imm(img, x, y, w, h).to_image(),
            (x, y),
        ),
        None => (img.clone(), (0, 0)),
    }
}

/// กรอบเล็กที่สุดที่คลุมทุกจุดที่ alpha มากกว่า min (x y กว้าง สูง) · ไม่มีคืน None · ตาม BitmapInkBounds.Get (min 0)
pub fn ink_bounds(img: &RgbaImage, min: u8) -> Option<(u32, u32, u32, u32)> {
    let (mut x0, mut y0, mut x1, mut y1) = (u32::MAX, u32::MAX, 0u32, 0u32);
    let mut any = false;
    for (x, y, p) in img.enumerate_pixels() {
        if p[3] > min {
            any = true;
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
        }
    }
    any.then(|| (x0, y0, x1 - x0 + 1, y1 - y0 + 1))
}

/// ตัดขอบรอบภาพออก n จุดทุกด้าน · ภาพเล็กเกินคืนภาพเดิม · ตาม RemoveBorder
pub fn remove_border(img: &RgbaImage, n: u32) -> RgbaImage {
    let (w, h) = img.dimensions();
    if n == 0 || n * 2 >= w || n * 2 >= h {
        return img.clone();
    }
    image::imageops::crop_imm(img, n, n, w - n * 2, h - n * 2).to_image()
}

/// กลับสี RGB คง alpha · ตาม InvertColors
pub fn invert(img: &mut RgbaImage) {
    for p in img.pixels_mut() {
        p[0] = 255 - p[0];
        p[1] = 255 - p[1];
        p[2] = 255 - p[2];
    }
}

/// ความสว่างแบบ 0.299 0.587 0.114 ตามที่ Subtitle Edit ใช้
fn luma(p: &Rgba<u8>) -> u8 {
    (0.299 * p[0] as f64 + 0.587 * p[1] as f64 + 0.114 * p[2] as f64) as u8
}

/// จุดที่สว่างกว่าเกณฑ์เป็นขาวทึบ ที่เหลือเป็นใส · ตาม ConvertToOneColor
pub fn one_color(img: &RgbaImage, threshold: u8) -> RgbaImage {
    let mut out = img.clone();
    for p in out.pixels_mut() {
        *p = if p[3] != 0 && luma(p) > threshold {
            Rgba([255, 255, 255, 255])
        } else {
            Rgba([0, 0, 0, 0])
        };
    }
    out
}

/// ขาวดำด้วยเกณฑ์ของ Otsu จากฮิสโตแกรมความสว่างทุกจุด (รวมจุดใส) คง alpha · ตาม BinarizeOtsu
pub fn binarize_otsu(img: &RgbaImage) -> RgbaImage {
    let total = (img.width() * img.height()) as f64;
    let mut hist = [0f64; 256];
    for p in img.pixels() {
        hist[luma(p) as usize] += 1.0;
    }
    let sum: f64 = (0..256).map(|i| i as f64 * hist[i]).sum();
    let (mut sum_b, mut w_b, mut best, mut thr) = (0f64, 0f64, 0f64, 0usize);
    for (i, &h) in hist.iter().enumerate().take(256) {
        w_b += h;
        if w_b == 0.0 {
            continue;
        }
        let w_f = total - w_b;
        if w_f == 0.0 {
            break;
        }
        sum_b += i as f64 * h;
        let (m_b, m_f) = (sum_b / w_b, (sum - sum_b) / w_f);
        let v = w_b * w_f * (m_b - m_f) * (m_b - m_f);
        if v > best {
            best = v;
            thr = i;
        }
    }
    let mut out = img.clone();
    for p in out.pixels_mut() {
        let v = if luma(p) as usize >= thr { 255 } else { 0 };
        *p = Rgba([v, v, v, p[3]]);
    }
    out
}

/// เกณฑ์ผลรวม R+G+B ก่อนทำภาพสองสีให้ตัวจับคู่ (nOCR Binary OCR) · ปกติ 200 เก็บตัวขาวหรือเหลือง ทิ้งขอบดำ
/// ซับที่มีเงาเทา (ตัวสามมิติ) ผลรวมของเงาอยู่ราว 190–290 จะติดกับตัวอักษร ถ้าส่วนที่ 200 เก็บไว้เป็นเทากลางที่ Otsu นับเป็นฝั่งมืดเกิน 20% ใช้เกณฑ์ของ Otsu แทน
/// ตาม OcrTwoColorThreshold.Get
pub fn two_color_threshold(img: &RgbaImage) -> u32 {
    const DEFAULT: usize = 200;
    let mut hist = vec![0f64; 766];
    for p in img.pixels() {
        if p[3] == 0 {
            continue;
        }
        hist[p[0] as usize + p[1] as usize + p[2] as usize] += p[3] as f64 / 255.0;
    }
    let total: f64 = hist.iter().sum();
    let sum_all: f64 = hist.iter().enumerate().map(|(i, v)| i as f64 * v).sum();
    let (mut w_b, mut s_b, mut best, mut otsu) = (0f64, 0f64, -1f64, DEFAULT);
    for (i, &h) in hist.iter().enumerate() {
        w_b += h;
        if w_b == 0.0 {
            continue;
        }
        let w_f = total - w_b;
        if w_f <= 0.0 {
            break;
        }
        s_b += i as f64 * h;
        let (m_b, m_f) = (s_b / w_b, (sum_all - s_b) / w_f);
        let v = w_b * w_f * (m_b - m_f) * (m_b - m_f);
        if v > best {
            best = v;
            otsu = i + 1;
        }
    }
    if otsu <= DEFAULT {
        return DEFAULT as u32;
    }
    let kept: f64 = hist[DEFAULT..].iter().sum();
    let shadow: f64 = hist[DEFAULT..otsu.min(hist.len())].iter().sum();
    if kept > 0.0 && shadow / kept > 0.2 {
        otsu as u32
    } else {
        DEFAULT as u32
    }
}

/// ภาพสองสี จุดใสหรือผลรวม R+G+B ต่ำกว่าเกณฑ์เป็นพื้นใส ที่เหลือเป็นขาวทึบ · ตาม NikseBitmap2.MakeTwoColor(minRgb)
pub fn make_two_color(img: &RgbaImage, min_rgb: u32) -> RgbaImage {
    let mut out = img.clone();
    for p in out.pixels_mut() {
        let s = p[0] as u32 + p[1] as u32 + p[2] as u32;
        *p = if p[3] < 1 || s < min_rgb {
            Rgba([0, 0, 0, 0])
        } else {
            Rgba([255, 255, 255, 255])
        };
    }
    out
}

/// ทุกจุดที่มีหมึก (ไม่ใสและสีช่องใดช่องหนึ่งเกิน 20) เป็นสีที่ให้ ที่เหลือใส · จาก NikseBitmap2.MakeOneColor (ใช้ก่อนแบ่งก้อนบรรทัดของตำแหน่ง ASS)
/// Subtitle Edit ดูแค่ช่องน้ำเงิน ซับตัวเหลือง (255 255 0) ว่างทั้งภาพ ป้ายบนจอเสียตำแหน่งและถูกรวมเข้าบทพูด (ผู้ช่วยตรวจทาน T7)
pub fn make_one_color(img: &RgbaImage, c: Rgba<u8>) -> RgbaImage {
    let mut out = img.clone();
    for p in out.pixels_mut() {
        *p = if p[3] > 20 && p[0].max(p[1]).max(p[2]) > 20 {
            c
        } else {
            Rgba([0, 0, 0, 0])
        };
    }
    out
}

// ---------------------------------------------------------------- ขยายภาพเล็ก

/// ตัวคูณที่ทำให้บรรทัดที่สูงที่สุดสูงอย่างน้อย target จุด ไม่เกิน 4 เท่า · ไม่มีบรรทัดหรือสูงพอแล้วคืน 1
pub fn upscale_factor(lines: &[Line], target: u32) -> u32 {
    let tall = lines.iter().map(|l| l.h).max().unwrap_or(0);
    if tall == 0 || tall >= target {
        return 1;
    }
    target.div_ceil(tall).clamp(1, 4)
}

/// ขยายภาพ f เท่าด้วย Lanczos3 ขอบตัวหนังสือเรียบกว่าขยายแบบจุดต่อจุด ตัวอ่านแยกเส้นได้ดีกว่า
pub fn upscale(img: &RgbaImage, f: u32) -> RgbaImage {
    if f <= 1 {
        return img.clone();
    }
    image::imageops::resize(
        img,
        img.width() * f,
        img.height() * f,
        image::imageops::FilterType::Lanczos3,
    )
}

/// ภาพบนพื้นดำเผื่อขอบ pad จุดทุกด้าน สีคูณด้วยความทึบ · สูตรที่ลองกับ PaddleOCR แล้วแม่นที่สุด (ขั้น 3 ใช้)
pub fn on_black(img: &RgbaImage, pad: u32) -> image::RgbImage {
    let (w, h) = img.dimensions();
    let mut out = image::RgbImage::new(w + pad * 2, h + pad * 2);
    for (x, y, p) in img.enumerate_pixels() {
        let a = p[3] as u32;
        out.put_pixel(
            x + pad,
            y + pad,
            image::Rgb([
                (p[0] as u32 * a / 255) as u8,
                (p[1] as u32 * a / 255) as u8,
                (p[2] as u32 * a / 255) as u8,
            ]),
        );
    }
    out
}

#[cfg(test)]
#[path = "ocrprep_tests.rs"]
mod tests;

/// แบ่งบรรทัด (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ocrprep_lines.rs"]
mod lines;
pub use lines::*;

/// แบ่งตามก้อนหมึก (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ocrprep_blobs.rs"]
mod blobs;
