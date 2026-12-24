//! ภาพขยายจุดต่างของสองภาพ (แผน encode ชั้น 4.1) · ต่างกันกี่ระดับสีคูณ gain ภาพดำสนิทคือเหมือนกันทุกจุด
//! ภาพขนาดไม่เท่ากันวางกลางตรงกันแบบเดียวกับหน้าจอ (src/lib/compare/place.ts) ส่วนที่มีภาพเดียวถือว่าอีกภาพเป็นสีดำ
use std::path::Path;

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder, RgbImage};

pub fn check(gain: f64) -> Result<f32, String> {
    if gain.is_finite() && (1.0..=32.0).contains(&gain) {
        Ok(gain as f32)
    } else {
        Err("ขยายจุดต่างได้ 1 ถึง 32 เท่า".into())
    }
}

pub fn between(a: &Path, b: &Path, gain: f32) -> Result<Vec<u8>, String> {
    let open = |path: &Path| {
        let picture = image::open(path).map_err(|e| format!("เปิดภาพที่จะหาจุดต่างไม่ได้ {e}"))?;
        Ok::<_, String>(picture.into_rgb8())
    };
    let made = difference(&open(a)?, &open(b)?, gain);
    let mut png = vec![];
    PngEncoder::new_with_quality(&mut png, CompressionType::Fast, FilterType::Sub)
        .write_image(
            made.as_raw(),
            made.width(),
            made.height(),
            ExtendedColorType::Rgb8,
        )
        .map_err(|e| format!("เขียนภาพจุดต่างไม่ได้ {e}"))?;
    Ok(png)
}

fn difference(a: &RgbImage, b: &RgbImage, gain: f32) -> RgbImage {
    let (width, height) = (a.width().max(b.width()), a.height().max(b.height()));
    // คูณแล้วเกินขาวได้แค่ขาว ทำตารางครั้งเดียวไม่ต้องคูณทีละจุด
    let grown: Vec<u8> = (0..=255u8)
        .map(|v| (f32::from(v) * gain).round() as u8)
        .collect();
    let mut out = RgbImage::new(width, height);
    let corner = |p: &RgbImage| ((width - p.width()) / 2, (height - p.height()) / 2);
    image::imageops::replace(&mut out, a, i64::from(corner(a).0), i64::from(corner(a).1));
    let (left, top) = corner(b);
    for (x, y, pixel) in b.enumerate_pixels() {
        let under = out.get_pixel_mut(x + left, y + top);
        for (u, p) in under.0.iter_mut().zip(pixel.0) {
            *u = u.abs_diff(p);
        }
    }
    for value in out.iter_mut() {
        *value = grown[usize::from(*value)];
    }
    out
}

#[cfg(test)]
#[path = "diff_tests.rs"]
mod tests;
