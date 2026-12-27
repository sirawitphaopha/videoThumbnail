//! เทสของจริงของตัวเฝ้าโฟลเดอร์ (BUGS ข้อ 1235)
use std::io::Cursor;

use super::*;
use crate::app::testkit::TempDir;

/// ชิ้นที่ยังไม่โหลดอยู่ตรงไหนของไฟล์ก็ต้องเห็น ไฟล์ที่ครบและไฟล์เล็กไม่ถูกทัก (AUDIT encode ข้อ 88)
#[test]
fn a_piece_not_downloaded_yet_is_seen() {
    let whole: Vec<u8> = (0..32 << 20).map(|i: u32| (i % 251) as u8).collect();
    let gap = |data: &[u8]| has_gap(&mut Cursor::new(data)).unwrap();
    assert!(!gap(&whole));
    assert!(!gap(&[0; 1000]));
    for at in [0, 9 << 20, whole.len() - (256 << 10)] {
        let mut half = whole.clone();
        half[at..at + (256 << 10)].fill(0);
        assert!(gap(&half), "ว่างที่ {at}");
    }
}

/// ย้ายไฟล์ที่แปลงแล้วเข้าโฟลเดอร์ที่เฝ้า ต้องไม่ถูกแปลงซ้ำ · ไฟล์อื่นที่บังเอิญขนาดเท่ากันขณะที่ของเดิมยังอยู่ ไม่ใช่ของเรา
#[test]
fn a_made_file_is_known_after_it_moves() {
    let dir = TempDir::new("made");
    let made = dir.path().join("ใหม่.mkv");
    let is = |file: &str, size| is_made(file, size, (&made, 7));
    assert!(is(r"D:\เฝ้า\ชื่ออื่น.mkv", 7));
    assert!(!is(r"D:\เฝ้า\ชื่ออื่น.mkv", 8));
    std::fs::write(&made, "1234567").unwrap();
    assert!(!is(r"D:\เฝ้า\ชื่ออื่น.mkv", 7));
    assert!(is(&made.to_string_lossy().to_uppercase(), 9));
}
