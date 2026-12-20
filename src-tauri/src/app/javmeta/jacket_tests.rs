//! เทสตัวต่อเครต jacket-split วาดปกจำลอง (BUGS ข้อ 787) · ความแม่นของเครตเองอยู่ crates/jacket-split/tests
use super::*;
use image::Rgb;

/// ปกกาง 800 × 538 แบบเดียวกับตัวอย่างของเครต ปกหลังลายตาราง สันมืด 380 ถึง 420 ปกหน้ามีกรอบ
pub(crate) fn jacket() -> DynamicImage {
    DynamicImage::ImageRgb8(RgbImage::from_fn(800, 538, |x, y| match x {
        0..=379 if (x / 60 + y / 80) % 2 == 0 => Rgb([200, 180, 170]),
        0..=379 => Rgb([120, 90, 80]),
        380..=420 => Rgb([20, 20, 30]),
        _ if x > 451 && x < 770 && y > 40 && y < 500 => Rgb([180, 120, 140]),
        _ => Rgb([240, 220, 230]),
    }))
}

#[test]
fn spine_jacket_gives_edges_and_front() {
    let seen = see(&jacket(), None);
    let l = seen.look();
    assert_eq!((l.kind, l.level), (Kind::Spine, Level::High), "{l:?}");
    assert!((l.spine_x - 380.0 / 800.0).abs() < 1e-6, "{l:?}");
    assert!((l.front_x - 421.0 / 800.0).abs() < 1e-6, "{l:?}");
    assert!((l.front_x + l.front_w - 1.0).abs() < 1e-6, "{l:?}");
    let f = seen.front();
    assert_eq!((f.width(), f.height()), (379, 538));
}

#[test]
fn plain_picture_is_not_cover() {
    let l = see(&DynamicImage::new_rgb8(1280, 960), None).look();
    assert_eq!((l.kind, l.sure), (Kind::NotCover, 0.0));
    assert!(l.density < 0.03);
}

/// คนบอกว่าไม่มีสัน ได้กรอบปกตั้งชิดขวาตามสัดส่วนปกดีวีดี · บอกว่ามี ต้องได้สันเสมอ
#[test]
fn told_by_person() {
    let no = see(&jacket(), Some(false)).look();
    assert_eq!(no.kind, Kind::NoSpine);
    assert!(
        (no.front_w - 538.0 * FRONT_ASPECT / 800.0).abs() < 0.002,
        "{no:?}"
    );
    let yes = see(&DynamicImage::new_rgb8(800, 538), Some(true)).look();
    assert_eq!(yes.kind, Kind::Spine);
}

#[test]
fn broken_file_is_none() {
    assert_eq!(look_at("ไม่มีไฟล์นี้.jpg"), None);
}
