//! เทสตัวบีบ PNG (BUGS ข้อ 309)

use super::*;

/// PNG จากตัวเข้ารหัสเร็วของ image แบบที่ภาพเฟรมได้จาก ffmpeg กับ image
fn sample_png() -> Vec<u8> {
    let img = image::RgbImage::from_fn(640, 360, |x, y| {
        image::Rgb([
            (x / 4) as u8,
            (y / 3) as u8,
            if (x / 32 + y / 32) % 2 == 0 { 200 } else { 40 },
        ])
    });
    let mut v = Vec::new();
    image::codecs::png::PngEncoder::new_with_quality(
        &mut v,
        image::codecs::png::CompressionType::Fast,
        image::codecs::png::FilterType::NoFilter,
    )
    .write_image(img.as_raw(), 640, 360, image::ExtendedColorType::Rgb8)
    .map(|_| v)
    .unwrap_or_default()
}

use image::ImageEncoder;

#[test]
fn smaller_and_pixels_identical() {
    let png = sample_png();
    assert!(!png.is_empty());
    let out = optimize(&png);
    assert!(
        out.len() < png.len(),
        "ต้องเล็กลง {} → {}",
        png.len(),
        out.len()
    );
    let a = image::load_from_memory(&png).map(|i| i.to_rgb8());
    let b = image::load_from_memory(&out).map(|i| i.to_rgb8());
    assert!(
        matches!((&a, &b), (Ok(x), Ok(y)) if x.as_raw() == y.as_raw()),
        "ภาพต้องเหมือนเดิมทุกจุด"
    );
    println!("บีบ PNG 640x360 {} → {} ไบต์", png.len(), out.len());
}

#[test]
fn broken_input_returns_original() {
    let junk = b"not a png".to_vec();
    assert_eq!(optimize(&junk), junk);
}
