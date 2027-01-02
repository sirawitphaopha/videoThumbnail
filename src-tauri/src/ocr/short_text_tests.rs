//! เทสของ short_text ข้อความของตัวในฐาน OCR (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 63)
use super::short_text;

#[test]
fn long_thai_text_is_cut_between_letters() {
    let long = "ก".repeat(100);
    assert_eq!(short_text(&long), "ก".repeat(85));
    assert_eq!(short_text("กข"), "กข");
    let mut out = vec![];
    crate::ocr::nocr::NChar {
        text: long,
        ..Default::default()
    }
    .write(&mut out);
    assert!(String::from_utf8_lossy(&out).contains(&"ก".repeat(85)));
}
