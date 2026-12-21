//! ย่อขยายภาพด้วย fast_image_resize ใช้ชุดคำสั่ง SIMD ของซีพียู เร็วกว่า imageops::resize ของ image หลายเท่า คุณภาพตัวกรองเดียวกัน
//! พี่กันเคาะ "วัดก็ได้ แต่ก็ใช้ห้องสมุดตัวนี้แหละ" (ROADMAP 64.5.1) สั่งทำ 7 ธ.ค. 2569 (BUGS ข้อ 309)
//! ใช้กับปก (cover) และซับที่วางบนภาพเฟรม (grab) · ระบบ OCR ยังใช้ imageops เดิม ผลอ่านตัวหนังสือจะได้ไม่เปลี่ยน
//! ย่อไม่สำเร็จ (ขนาดผิด หรือชนิดพิกเซลไม่รองรับ) ถอยไปใช้ imageops เดิม ไม่มีทางได้ภาพว่าง

use fast_image_resize::{FilterType, ResizeAlg, ResizeOptions, Resizer};
use image::{RgbImage, RgbaImage, imageops};

/// ตัวกรอง · Smooth = Triangle ของ imageops (Bilinear) ใช้กับภาพเล็ก · Sharp = Lanczos3 ใช้กับปกที่ใส่ลงไฟล์หนัง
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Q {
    Smooth,
    Sharp,
}

fn alg(q: Q) -> ResizeAlg {
    ResizeAlg::Convolution(match q {
        Q::Smooth => FilterType::Bilinear,
        Q::Sharp => FilterType::Lanczos3,
    })
}

fn old(q: Q) -> imageops::FilterType {
    match q {
        Q::Smooth => imageops::FilterType::Triangle,
        Q::Sharp => imageops::FilterType::Lanczos3,
    }
}

/// ภาพสี RGB 8 บิต
pub fn rgb(img: &RgbImage, w: u32, h: u32, q: Q) -> RgbImage {
    let (w, h) = (w.max(1), h.max(1));
    let mut dst = RgbImage::new(w, h);
    match Resizer::new().resize(img, &mut dst, &ResizeOptions::new().resize_alg(alg(q))) {
        Ok(()) => dst,
        Err(_) => imageops::resize(img, w, h, old(q)),
    }
}

/// ภาพสีมีช่องโปร่งใส (ซับรูป) · คิดช่องโปร่งใสถูกต้อง (คูณหารอัลฟา) ขอบตัวหนังสือไม่เป็นเงาดำแบบ imageops
pub fn rgba(img: &RgbaImage, w: u32, h: u32, q: Q) -> RgbaImage {
    let (w, h) = (w.max(1), h.max(1));
    let mut dst = RgbaImage::new(w, h);
    match Resizer::new().resize(img, &mut dst, &ResizeOptions::new().resize_alg(alg(q))) {
        Ok(()) => dst,
        Err(_) => imageops::resize(img, w, h, old(q)),
    }
}

#[cfg(test)]
#[path = "imgresize_tests.rs"]
mod tests;
