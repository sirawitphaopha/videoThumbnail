//! เทสของ diskfile.rs ไฟล์ชั่วคราวข้างหนังเมื่อเขียนไม่จบ (BUGS ข้อ 1534)
use super::*;
use crate::app::testkit::TempDir;

/// ดิสก์เต็มกลางทาง ไฟล์ครึ่งเดียวข้างหนังต้องหายไป และบอกว่าไดรฟ์เต็ม
#[test]
fn a_cover_cut_by_a_full_disk_leaves_nothing_behind() {
    let t = TempDir::new("cover-full");
    let temp = t.path().join("หนัง-poster.1.partial");
    let why = fill(&temp, |f| {
        fs::write(f, b"half")?;
        Err(std::io::Error::from_raw_os_error(112))
    })
    .unwrap_err();
    assert!(why.contains("เต็ม"), "{why}");
    assert!(!temp.exists());
    fill(&temp, |f| fs::write(f, b"whole")).unwrap();
    assert_eq!(fs::read(&temp).unwrap(), b"whole");
}
