//! เทสของจริงของตัวเฝ้าโฟลเดอร์ (BUGS ข้อ 1235)
use super::*;
use crate::app::testkit::TempDir;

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
