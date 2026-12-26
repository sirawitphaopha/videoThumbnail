use super::super::picture_kit::{FILM, ffv1, set, telecined};
use super::super::testkit::{job, listing, made, run};
use super::*;
use crate::app::testkit::TempDir;

fn lines(hashes: &[&str]) -> std::vec::IntoIter<String> {
    let mut all = vec!["#format: frame checksums".to_string()];
    all.extend(
        hashes
            .iter()
            .enumerate()
            .map(|(i, h)| format!("0, {i}, {i}, 1, 86400, {h}")),
    );
    all.into_iter()
}

/// ตัวเทียบที่บอกว่าตรงเสมอจะทำให้คำว่า lossless เชื่อไม่ได้
#[test]
fn the_first_different_frame_is_named() {
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "b", "c"])),
        None
    );
    assert_eq!(
        first_difference(lines(&["a", "b", "c"]), lines(&["a", "x", "c"])),
        Some(1)
    );
    assert_eq!(
        first_difference(lines(&["a", "b"]), lines(&["a", "b", "c"])),
        Some(2),
        "ไฟล์หนึ่งยาวกว่า"
    );
    assert_eq!(first_difference(lines(&["a"]), lines(&[])), Some(0));
}

/// ตัวกรองที่ไม่ได้ทำงานตามที่สั่งต้องถูกจับได้ ไม่ใช่ปล่อยไฟล์ที่จำนวนเฟรมผิดออกไปแล้วบอกว่าเสร็จ
/// จำลองด้วยตัวเลือกเพิ่มที่ทิ้งเฟรมเว้นเฟรมหลังเข้ารหัส ทุกเฟรมเป็นเฟรมหลักจึงถอดได้ ผิดแค่จำนวน
#[test]
fn a_filter_that_did_nothing_is_refused() {
    let dir = TempDir::new("venc-refuse");
    let film = ffv1(dir.path(), "film.mkv", FILM);
    let src = telecined(dir.path(), &film, "top", "tff");
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.spec.picture.filters = set(r#"{ "scan": "ivtc" }"#);
    assert_eq!(made(&j).0.frames, 96);
    j.spec.video.extra = r"-g 1 -bsf:v noise=drop=mod(n\,2)".into();
    let why = run(&j).unwrap_err();
    let said = why.detail.join(" ");
    assert!(
        said.contains("48 เฟรม") && said.contains("ทำงานไม่ถูก"),
        "{} {said}",
        why.title
    );
    assert_eq!(
        listing(dir.path())
            .iter()
            .filter(|f| f.contains("partial"))
            .count(),
        0
    );
}

/// เวลาในสองกล่องเขียนไม่เหมือนกันได้ ไม่ใช่ภาพต่าง
#[test]
fn times_are_not_part_of_the_comparison() {
    let a = ["0, 0, 0, 42, 100, ff"].map(String::from).into_iter();
    let b = ["0, 0, 0, 1001, 100, ff"].map(String::from).into_iter();
    assert_eq!(first_difference(a, b), None);
}
