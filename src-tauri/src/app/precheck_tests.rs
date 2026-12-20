//! เทสตัวเช็กก่อนทำไฟล์ใหม่ ที่รวมไฟล์กับใส่โปสเตอร์ใช้ร่วมกัน (BUGS ข้อ 840.5)
use super::*;
use crate::app::testkit::{TempDir, movie, tools};
use std::cell::RefCell;

#[test]
fn missing_movie_is_reported() {
    let d = TempDir::new("pre");
    assert_eq!(
        movie_size(&d.path().join("ไม่มี.mkv")).unwrap_err().title,
        "หาไฟล์หนังไม่เจอ"
    );
    let f = d.path().join("a.mkv");
    std::fs::write(&f, b"12345").unwrap();
    assert_eq!(movie_size(&f).unwrap(), 5);
}

#[test]
fn opened_movie_is_refused() {
    let d = TempDir::new("pre");
    let f = d.path().join("a.mkv");
    std::fs::write(&f, b"x").unwrap();
    assert!(must_be_free(&f, "").is_ok());
    let _held = std::fs::File::open(&f).unwrap();
    assert_eq!(must_be_free(&f, "").unwrap_err().kind, "inuse");
}

#[test]
fn space_is_compared_with_the_drive() {
    let d = TempDir::new("pre");
    assert!(must_have_space(d.path(), 0, "").is_ok());
    let p = must_have_space(d.path(), u64::MAX, "ไม่ถูกแตะ").unwrap_err();
    assert_eq!(p.kind, "space");
    assert_eq!(p.detail.last().map(String::as_str), Some("ไม่ถูกแตะ"));
}

fn check(src: &Path, stop: bool) -> (Result<(), ApplyProblem>, Vec<String>) {
    let seen = RefCell::new(vec![]);
    let t = tools();
    let c = SourceCheck {
        tools: &t,
        src,
        seconds: 2.0,
        next: "ขั้นถัดไป",
        skip_hint: "วิธีข้าม",
        untouched: "ไม่ถูกแตะ",
    };
    let r = must_read_to_end(&c, &|| stop, &|phase, _, _, next| {
        seen.borrow_mut()
            .push(format!("{phase} {}", next.unwrap_or_default()));
    });
    (r, seen.into_inner())
}

#[test]
fn good_movie_reads_to_the_end() {
    let d = TempDir::new("pre");
    let (r, seen) = check(&movie(d.path(), "ดี.mkv"), false);
    assert!(r.is_ok(), "{r:?}");
    assert_eq!(
        seen.first().map(String::as_str),
        Some("กำลังตรวจไฟล์ต้นทาง ขั้นถัดไป")
    );
}

#[test]
fn damaged_movie_is_refused_with_a_way_out() {
    let d = TempDir::new("pre");
    let f = movie(d.path(), "เสีย.mkv");
    let mut b = std::fs::read(&f).unwrap();
    let (a, z) = (b.len() / 2, b.len() / 2 + 900);
    b[a..z].fill(0xFF);
    std::fs::write(&f, &b).unwrap();
    let p = check(&f, false).0.unwrap_err();
    assert_eq!(p.kind, "badsource");
    assert_eq!(p.detail[1..], ["วิธีข้าม", "ไม่ถูกแตะ"]);
}

#[test]
fn stop_is_cancelled_not_damaged() {
    let d = TempDir::new("pre");
    assert_eq!(
        check(&movie(d.path(), "ดี.mkv"), true).0.unwrap_err().kind,
        "cancelled"
    );
}
