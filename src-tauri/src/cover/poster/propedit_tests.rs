use super::*;
use crate::app::testkit::{TempDir, movie, tools};

/// ล้มก่อนเขียนต้องบอกว่ายังไม่ถูกแก้ และไฟล์เหมือนเดิมทุกไบต์
#[test]
fn a_refused_edit_says_the_film_is_untouched() {
    let dir = TempDir::new("propedit");
    let film = movie(dir.path(), "a.mkv");
    let was = std::fs::read(&film).unwrap();
    let ghost = dir.path().join("ไม่มีรูปนี้.jpg");
    let args = [film.clone().into(), "--add-attachment".into(), ghost.into()];
    let cut = edit(&tools(), &film, &args).unwrap_err();
    assert!(!cut.touched, "{cut:?}");
    assert!(cut.lines()[1].contains("ยังไม่ถูกแก้"));
    assert_eq!(std::fs::read(&film).unwrap(), was);
}

/// เขียนไปแล้วบางส่วนค่อยล้ม ต้องรู้ว่าไฟล์เปลี่ยน และชวนให้ตรวจไฟล์
#[test]
fn a_film_changed_before_the_failure_is_reported() {
    let dir = TempDir::new("propedit-cut");
    let film = dir.path().join("a.mkv");
    std::fs::write(&film, b"whole film").unwrap();
    let cut = watched(&film, || {
        std::fs::write(&film, b"whole film and half a cover").unwrap();
        Err("ดิสก์เต็ม".into())
    })
    .unwrap_err();
    assert!(cut.touched);
    let told = cut.lines();
    assert!(told[0].contains("ดิสก์เต็ม") && told[1].contains("ตรวจไฟล์นี้"));
}
