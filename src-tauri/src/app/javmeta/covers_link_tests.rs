//! เทสปกตั้งที่เขียนไว้ข้างหนัง (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::TempDir;

/// ปกเดิมที่มีอยู่ไม่ถูกทับ และไม่เหลือไฟล์ชั่วคราว
#[test]
fn a_new_poster_takes_a_free_name() {
    let t = TempDir::new("poster-beside");
    let movie = t.path().join("หนัง.mkv");
    let img = image::DynamicImage::new_rgb8(4, 6);
    std::fs::write(t.path().join("หนัง-poster.png"), b"mine").unwrap();
    let made = save_beside(&movie, &img).unwrap();
    assert_eq!(made, t.path().join("หนัง-poster-2.png"));
    assert_eq!(
        std::fs::read(t.path().join("หนัง-poster.png")).unwrap(),
        b"mine"
    );
    assert_eq!(std::fs::read_dir(t.path()).unwrap().count(), 2);
}

/// ชื่อหนังยาวเต็มที่ Windows รับ ต่อท้ายตรง ๆ แล้วเขียนไม่ได้ ต้องตัดชื่อให้พอ
#[test]
fn a_very_long_name_still_gets_its_poster() {
    let t = TempDir::new("poster-long");
    let movie = t.path().join(format!("{}.mkv", "ย".repeat(250)));
    let made = save_beside(&movie, &image::DynamicImage::new_rgb8(4, 6)).unwrap();
    assert!(image::open(&made).is_ok());
    assert!(made.to_string_lossy().ends_with("-poster.png"));
    assert_eq!(std::fs::read_dir(t.path()).unwrap().count(), 1);
}
