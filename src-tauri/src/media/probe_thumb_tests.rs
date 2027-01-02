//! เทสรูปปกที่เขียนไม่จบ (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::TempDir;

#[test]
fn half_a_picture_is_not_a_picture() {
    let t = TempDir::new("thumb-half");
    let whole = t.path().join("a.jpg");
    image::DynamicImage::new_rgb8(40, 60).save(&whole).unwrap();
    assert!(is_whole_jpg(&whole));
    let bytes = std::fs::read(&whole).unwrap();
    let half = t.path().join("b.jpg");
    std::fs::write(&half, &bytes[..bytes.len() / 2]).unwrap();
    assert!(!is_whole_jpg(&half));
    std::fs::write(&half, b"").unwrap();
    assert!(!is_whole_jpg(&half) && !is_whole_jpg(&t.path().join("ไม่มี.jpg")));
}

/// สองเรื่องที่เลขเรื่องกลายเป็นตัวเดียวกัน ต้องได้ที่พักรูปคนละไฟล์ ปกจะได้ไม่สลับเรื่อง (BUGS ข้อ 1534)
#[test]
fn raw_covers_never_share_a_file() {
    let work = Path::new("D:\\งาน");
    let (a, b) = (raw_cover(work, "jpg"), raw_cover(work, "jpg"));
    assert_ne!(a, b);
    assert!(a.extension().is_some_and(|e| e == "jpg"));
}
