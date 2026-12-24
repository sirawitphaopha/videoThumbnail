use super::super::keep::Piece;
use super::super::testkit::numbered;
use super::*;
use crate::app::testkit::{TempDir, tools};

/// เฟรมขาดกลางท่อนแรกครึ่งวินาที ท่อนถัดไปต้องเริ่มตามเวลาจริง ไม่ใช่ตามจำนวนเฟรม · เวลาที่ปัดเป็นมิลลิวินาทีกลับลงช่องของเฟรมเรต
#[test]
fn each_piece_starts_on_its_own_frame_slot() {
    let rate = Rational {
        num: 24_000,
        den: 1001,
    };
    let at = |slot: f64| ((slot * 1001.0 / 24.0) as i64) as f64 / 1000.0;
    let pieces = vec![
        Piece::new(at(0.0), 48),
        Piece::new(at(60.0), 48),
        Piece::new(at(108.0), 10),
    ];
    let parts = Parts::on_paper("D:\\ของ 'กัน'", pieces);
    let text = list(&parts, rate);
    let lines: Vec<&str> = text.lines().collect();
    assert_eq!(lines[0], "ffconcat version 1.0");
    assert!(
        lines[1].starts_with(r"file 'D:\ของ '\''กัน'\''\.encode.partial-"),
        "{}",
        lines[1]
    );
    assert_eq!(lines[2], "duration 2.502500", "หกสิบช่อง");
    assert_eq!(lines[4], "duration 2.002000", "สี่สิบแปดช่อง");
}

#[test]
fn frames_are_counted_from_the_file() {
    let dir = TempDir::new("venc-seg-count");
    let film = numbered(dir.path(), "ก.mkv", 37, "384x64");
    assert_eq!(count_packets(&tools(), &film).unwrap(), 37);
    let fake = dir.path().join("ปลอม.mkv");
    std::fs::write(&fake, "ไม่ใช่หนัง").unwrap();
    assert!(count_packets(&tools(), &fake).is_err());
}
