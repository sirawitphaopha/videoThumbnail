//! เทสการตัดสินกรอบปกตั้ง (autocrop.rs · BUGS ข้อ 785.1 787)
use super::super::jacket::see;
use super::*;
use image::imageops::FilterType;
use image::{Rgb, RgbImage};

fn jacket() -> DynamicImage {
    super::super::jacket::tests::jacket()
}

#[test]
fn spine_is_cropped_and_confident() {
    let g = guess(&see(&jacket(), None), &[], None);
    assert_eq!((g.method.as_str(), g.confident), ("spine", true), "{g:?}");
    assert!(
        (g.x - 421.0 / 800.0).abs() < 1e-6 && (g.x + g.w - 1.0).abs() < 1e-6,
        "{g:?}"
    );
}

/// ไม่มีสัน รูปปกติ จัตุรัส ปกตั้ง ใช้ทั้งรูป ไม่มั่นใจ จึงไม่จับคู่ให้เอง
#[test]
fn without_spine_is_left_whole() {
    let seen = |img: &DynamicImage, has| guess(&see(img, has), &[], None);
    let text = DynamicImage::ImageRgb8(RgbImage::from_fn(600, 900, |x, y| {
        if (x / 6 + y / 6) % 2 == 0 {
            Rgb([250, 250, 250])
        } else {
            Rgb([20, 20, 20])
        }
    }));
    for (g, method) in [
        (seen(&jacket(), Some(false)), "noSpine"),
        (seen(&DynamicImage::new_rgb8(1280, 960), None), "notCover"),
        (seen(&DynamicImage::new_rgb8(1280, 1280), None), "square"),
        (seen(&text, None), "portrait"),
    ] {
        assert_eq!(g.method, method);
        assert_eq!((g.x, g.w, g.confident), (0.0, 1.0, false), "{method}");
    }
}

/// มั่นใจปานกลาง ต้องมีที่จำของค่ายหรือปกเล็กของเว็บยืนยัน
#[test]
fn medium_needs_a_second_witness() {
    let mut seen = see(&jacket(), None);
    seen.set_level(jacket_split::Confidence::Medium);
    assert!(!guess(&seen, &[], None).confident);
    let mem = |x: f32, hits| LabelMemory {
        x,
        w: 0.47,
        hits,
        misses: 0,
    };
    assert!(guess(&seen, &[], Some(&mem(0.528, 3))).confident);
    assert!(
        !guess(&seen, &[], Some(&mem(0.56, 3))).confident,
        "ที่จำอยู่คนละที่"
    );
    assert!(
        !guess(&seen, &[], Some(&mem(0.528, 1))).confident,
        "จำได้ครั้งเดียว"
    );
    let ps = seen.front().resize_exact(147, 200, FilterType::Triangle);
    assert!(guess(&seen, &[ps], None).confident);
    seen.set_level(jacket_split::Confidence::Low);
    assert!(!guess(&seen, &[], Some(&mem(0.528, 3))).confident);
}
