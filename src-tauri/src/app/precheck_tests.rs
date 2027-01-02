//! เทสตัวเช็กก่อนทำไฟล์ใหม่ ที่รวมไฟล์กับใส่โปสเตอร์ใช้ร่วมกัน (BUGS ข้อ 840.5)
use super::*;
use crate::app::finish::Trouble;
use crate::app::testkit::{TempDir, movie, tools};
use std::cell::RefCell;

#[test]
fn missing_movie_is_reported() {
    let d = TempDir::new("pre");
    assert_eq!(
        movie_seen(&d.path().join("ไม่มี.mkv")).err().unwrap().title,
        "หาไฟล์หนังไม่เจอ"
    );
    let f = d.path().join("a.mkv");
    std::fs::write(&f, b"12345").unwrap();
    assert_eq!(movie_seen(&f).ok().unwrap().size, 5);
}

#[test]
fn opened_movie_is_refused() {
    let d = TempDir::new("pre");
    let f = d.path().join("a.mkv");
    std::fs::write(&f, b"x").unwrap();
    assert!(must_be_free(&f, "").is_ok());
    let _held = std::fs::File::open(&f).unwrap();
    assert_eq!(must_be_free(&f, "").unwrap_err().kind, Trouble::InUse);
}

#[test]
fn space_is_compared_with_the_drive() {
    let d = TempDir::new("pre");
    assert!(must_have_space(d.path(), 0, "").is_ok());
    let p = must_have_space(d.path(), u64::MAX, "ไม่ถูกแตะ").unwrap_err();
    assert_eq!(p.kind, Trouble::Space);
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
    assert_eq!(p.kind, Trouble::BadSource);
    assert_eq!(p.detail[1..], ["วิธีข้าม", "ไม่ถูกแตะ"]);
}

#[test]
fn stop_is_cancelled_not_damaged() {
    let d = TempDir::new("pre");
    assert_eq!(
        check(&movie(d.path(), "ดี.mkv"), true).0.unwrap_err().kind,
        Trouble::Cancelled
    );
}

/// แก้ไฟล์หนังระหว่างทำ ไฟล์ใหม่ใช้ไม่ได้ ลบทิ้งแล้วบอก หนังไม่ถูกแตะ · ไม่มีใครแก้ไปต่อได้ (BUGS ข้อ 1532)
#[test]
fn a_movie_edited_meanwhile_is_not_replaced() {
    let d = TempDir::new("pre-edited");
    let (film, partial) = (d.path().join("a.mkv"), d.path().join("a.mkv.partial"));
    std::fs::write(&film, b"12345").unwrap();
    std::fs::write(&partial, b"new").unwrap();
    let seen = movie_seen(&film).ok().unwrap();
    // เปิดอ่านอย่างเดียวไม่ใช่การแก้
    let _ = std::fs::read(&film).unwrap();
    assert!(must_be_unchanged(&film, seen, &partial).is_ok() && partial.exists());
    // ปกใหม่ขนาดเท่าเดิม ต่างแค่เวลาแก้
    let later = std::time::SystemTime::now() + Duration::from_secs(5);
    let f = std::fs::File::options().write(true).open(&film).unwrap();
    f.set_modified(later).unwrap();
    drop(f);
    let told = must_be_unchanged(&film, seen, &partial).err().unwrap();
    assert!(told.title.contains("ถูกแก้ระหว่างทำ") && told.detail[0].contains("กดทำอีกครั้ง"));
    assert!(!partial.exists() && std::fs::read(&film).unwrap() == b"12345");
}
