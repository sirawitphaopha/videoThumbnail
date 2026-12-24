use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::testkit::ffmpeg;

#[test]
fn a_picture_is_made_once_and_nothing_half_done_is_left() {
    let dir = TempDir::new("lookalike-shot");
    let film = dir.path().join("หนัง.mkv");
    ffmpeg(
        "-f lavfi -i testsrc=s=320x180:r=10:d=4 -c:v libx264 -g 10",
        &[],
        &film,
    );
    let shot = shoot(&tools(), dir.path(), &film, 2.0).unwrap();
    let made = std::fs::metadata(&shot).unwrap().modified().unwrap();
    assert_eq!(shoot(&tools(), dir.path(), &film, 2.0).unwrap(), shot);
    assert_eq!(
        std::fs::metadata(&shot).unwrap().modified().unwrap(),
        made,
        "ไม่ทำซ้ำ"
    );
    // เลยท้ายเรื่อง ไฟล์ไม่มี เวลาเพี้ยน
    assert!(shoot(&tools(), dir.path(), &film, 90.0).is_err());
    assert!(shoot(&tools(), dir.path(), &dir.path().join("ไม่มี.mkv"), 1.0).is_err());
    assert!(shoot(&tools(), dir.path(), &film, f64::NAN).is_err());
    assert_eq!(
        std::fs::read_dir(shot.parent().unwrap()).unwrap().count(),
        1
    );
}
