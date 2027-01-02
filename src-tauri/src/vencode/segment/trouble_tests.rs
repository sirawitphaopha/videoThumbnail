//! ท่อนที่มีเรื่องผิดปกติ ต้นฉบับเสีย ท่อนเสีย ต่อไม่ผ่าน สมุดเปิดไม่ได้ (BUGS ข้อ 1164 1217) · แยกจาก tests.rs
use crate::app::finish::Trouble;
use std::path::Path;

use super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::testkit::ffmpeg;

/// ไฟดับแล้วท่อนที่จดว่าเสร็จเหลือครึ่งไฟล์ หรือมีท่อนเขียนค้าง ทำท่อนนั้นใหม่ · รวมแล้วตรวจไม่ผ่าน ครั้งหน้าถอดดูทุกท่อน
#[test]
fn a_broken_piece_is_made_again() {
    let dir = TempDir::new("venc-seg-broken");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let j = split_job(&src, dir.path(), "x264", "mkv");
    made(&j, &two_seconds());
    let piece = |n: u32| folder_of(dir.path()).join(format!("{n:04}.mkv"));
    let whole = std::fs::read(piece(2)).unwrap();
    std::fs::write(piece(2), &whole[..whole.len() / 2]).unwrap();
    std::fs::write(folder_of(dir.path()).join("0002.partial.mkv"), "ค้าง").unwrap();
    let (again, from) = went_on(&j);
    assert_eq!(from, Some(2));
    assert_every_number(Path::new(&again.path), 240, "ท่อนขาดครึ่ง");

    // ขนาดเท่าเดิมแต่เนื้อเสีย เห็นได้จากการถอดเท่านั้น
    let mut spoiled = std::fs::read(piece(3)).unwrap();
    let middle = spoiled.len() / 2;
    spoiled[middle..middle + 400].fill(0x55);
    std::fs::write(piece(3), &spoiled).unwrap();
    let p = run_split(&j, &two_seconds(), &|| false, &|_| {}).unwrap_err();
    assert_eq!(p.kind, Trouble::Verify, "ไฟล์เสียต้องไม่หลุดออกไป {p:?}");
    let (again, from) = went_on(&j);
    assert_eq!(from, Some(3));
    assert_every_number(Path::new(&again.path), 240, "ท่อนเนื้อเสีย");
    let (last, from) = went_on(&j);
    assert_eq!(
        (from, odd(&last).len()),
        (None, 0),
        "เสร็จครบแล้ว รอบนี้ทำแค่รวมไฟล์"
    );
}

/// ต้นฉบับมีจุดเสียแต่เฟรมครบ ท่อนที่ทำมาใช้ได้ทุกท่อน และบอกว่ามีจุดเสียเหมือนทำรวดเดียว
#[test]
fn a_damaged_film_keeps_its_pieces() {
    let dir = TempDir::new("venc-seg-damaged");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    spoil(&src);
    let j = split_job(&src, dir.path(), "x264", "mkv");
    let made = made(&j, &two_seconds());
    assert_eq!((piece_count(&made), made.frames), (5, 240));
    assert!(made.damaged, "{made:?}");
    let told = odd(&made);
    assert!(told[0].starts_with("ต้นฉบับมีจุดเสีย "), "{told:?}");
}

/// หนังจากแผ่นเข้ารหัสแบบ open GOP เปิดกลางเรื่องแล้ว ffmpeg บ่น แต่ภาพครบและไม่เสีย
#[test]
fn an_open_gop_film_is_not_damaged() {
    let dir = TempDir::new("venc-seg-gop");
    let plain = numbered(dir.path(), "ก.mkv", 240, "384x64");
    let gop = "-c:v libx264 -crf 8 -x264-params open-gop=1:keyint=24:min-keyint=1:scenecut=0:bframes=3:ref=4";
    for name in ["ต้น.mkv", "ต้น.m2ts"] {
        let src = dir.path().join(name);
        ffmpeg(&format!("-i @ -map 0:v {gop}"), &[&plain], &src);
        let out = TempDir::new("venc-seg-gop-out");
        let made = made(&split_job(&src, out.path(), "x264", "mkv"), &two_seconds());
        assert_eq!(piece_count(&made), 5, "{name} {:?}", made.notes);
        assert!(
            !made.damaged && odd(&made).is_empty(),
            "{name} {:?}",
            made.notes
        );
        assert_every_number(Path::new(&made.path), 240, name);
    }
}

/// ต่อไม่ผ่านครั้งแรกบอกว่าลองใหม่ได้ · ครั้งที่สองทั้งที่ท่อนดี ทำรวดเดียวให้พร้อมบอกเหตุ ครั้งต่อไปไม่แบ่งอีก
#[test]
fn pieces_that_never_join_end_in_one_go() {
    let dir = TempDir::new("venc-seg-stuck");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let j = split_job(&src, dir.path(), "x264", "mkv");
    made(&j, &two_seconds());
    let book = folder_of(dir.path()).join("segments.json");
    // จดจำนวนเฟรมของท่อนแรกผิดไปหนึ่ง ต่อแล้วจำนวนจึงไม่มีวันตรง
    let text = std::fs::read_to_string(&book).unwrap();
    let wrong = text
        .replacen("\"frames\": 48", "\"frames\": 47", 1)
        .replacen("-frames:v 48", "-frames:v 47", 1);
    std::fs::write(&book, wrong).unwrap();
    let p = run_split(&j, &two_seconds(), &|| false, &|_| {}).unwrap_err();
    assert_eq!(p.kind, Trouble::Verify);
    assert!(p.detail[1].contains("จะทำรวดเดียวให้"), "{p:?}");
    let text = std::fs::read_to_string(&book).unwrap();
    assert!(text.contains("\"stumbled\": true") && text.contains("\"doubt\": true"));

    // ถอดดูแล้วว่าท่อนดี
    std::fs::write(&book, text.replace("\"doubt\": true", "\"doubt\": false")).unwrap();
    for round in 1..=2 {
        let made = made(&j, &two_seconds());
        assert_eq!((piece_count(&made), made.frames), (0, 240), "รอบ {round}");
        let told = "ต่อท่อนแล้วได้ 240 เฟรม ต้นฉบับมี 239 เฟรม จึงทำรวดเดียวโดยไม่แบ่งท่อน";
        assert_eq!(made.notes[0], told, "รอบ {round}");
        let left = kept(dir.path(), ID).unwrap();
        assert!(!left.goes_on() && left.done == 5, "{left:?}");
    }
}

/// เปิดสมุดไม่ได้ หยุดพร้อมบอกเหตุ ไม่เริ่มใหม่ทับท่อนเดิม
#[test]
fn a_locked_book_stops_the_work() {
    use std::os::windows::fs::OpenOptionsExt;
    let dir = TempDir::new("venc-seg-locked");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let j = split_job(&src, dir.path(), "x264", "mkv");
    made(&j, &two_seconds());
    let mut book = std::fs::File::options();
    let book = book
        .read(true)
        .share_mode(0)
        .open(folder_of(dir.path()).join("segments.json"))
        .unwrap();
    let p = run_split(&j, &two_seconds(), &|| false, &|_| {}).unwrap_err();
    assert_eq!(p.title, "เปิดท่อนที่ทำค้างไว้ไม่ได้");
    drop(book);
    assert_eq!(went_on(&j).1, None, "ท่อนยังครบ");
}

#[test]
fn finished_pieces_already_have_their_room() {
    assert_eq!(room_for(10, 0), 30);
    assert_eq!(room_for(10, 8), 22);
    assert_eq!(room_for(10, 40), 0);
}

/// 🔴 ทำต่อแล้วที่ไม่พอสำหรับตอนต่อท่อน ต้องบอกก่อนเข้ารหัส และท่อนที่ทำไว้อยู่ครบทุกไบต์ (AUDIT encode ข้อ 80)
#[test]
fn going_on_without_room_stops_before_the_work() {
    let dir = TempDir::new("venc-seg-room");
    let src = numbered(dir.path(), "ต้น.mkv", 240, "384x64");
    let j = split_job(&src, dir.path(), "x264", "mkv");
    made(&j, &two_seconds());
    let last = folder_of(dir.path()).join("0005.mkv");
    std::fs::remove_file(last).unwrap();
    let before = crate::vencode::testkit::listing(&folder_of(dir.path()));
    // ทำรวดเดียวพอ แต่ต่อท่อนไม่พอ
    let expect = free_space(dir.path()) / 100 * 45;
    let p = run_expecting(&j, &two_seconds(), Some(expect)).unwrap_err();
    assert_eq!(p.kind, Trouble::Space, "{p:?}");
    assert!(p.detail[1].contains("4 ท่อนยังอยู่"), "{p:?}");
    let after = crate::vencode::testkit::listing(&folder_of(dir.path()));
    assert_eq!(after, before);
    let (again, from) = went_on(&j);
    assert_eq!(from, Some(5));
    assert_every_number(Path::new(&again.path), 240, "ทำต่อหลังมีที่แล้ว");
}
