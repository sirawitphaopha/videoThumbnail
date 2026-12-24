//! ภาพสุ่มหน้าแถวเมื่อเสียงหรือซับยาวกว่าภาพ (BUGS ข้อ 1161)
use super::random_frame;
use crate::app::testkit::{TempDir, movie, tools};

/// ภาพยาวสองวินาทีแต่ไฟล์ยาวสิบนาที ทุกเวลาที่สุ่มเลยภาพสุดท้าย ต้องได้ภาพต้นเรื่องแทน
#[test]
fn a_file_longer_than_its_picture_still_gets_a_frame() {
    let dir = TempDir::new("random-frame");
    let film = movie(dir.path(), "ภาพสั้น.mkv");
    for seed in [0, 7, 75] {
        let jpg = random_frame(&tools(), &film, 600.0, seed);
        assert!(
            jpg.is_some_and(|j| j.starts_with(&[0xff, 0xd8])),
            "seed {seed} ไม่ได้ภาพ"
        );
    }
}

/// ไฟล์ที่ไม่ใช่หนังไม่ได้ภาพ และไม่ล้ม
#[test]
fn a_file_without_a_picture_gets_none() {
    let dir = TempDir::new("random-none");
    let file = dir.path().join("ไม่ใช่หนัง.mkv");
    std::fs::write(&file, "ข้อความ").unwrap();
    assert!(random_frame(&tools(), &file, 60.0, 1).is_none());
}
