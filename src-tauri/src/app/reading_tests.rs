//! เทสรายชื่อไฟล์ที่โปรแกรมเปิดอ่านอยู่เอง (BUGS ข้อ 1241)
use super::*;
use crate::app::testkit::TempDir;
use std::fs::File;

const LOOKING: &str = "กำลังหาขอบดำให้คิว encode";

fn film(d: &TempDir) -> std::path::PathBuf {
    let f = d.path().join("หนัง.mkv");
    std::fs::write(&f, b"x").unwrap();
    f
}

#[test]
fn another_program_is_blamed_only_when_we_are_not_reading() {
    let d = TempDir::new("reading");
    let f = film(&d);
    let _open = File::open(&f).unwrap();
    assert_eq!(held(&f).0, "ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น");
    assert!(held(&f).1.contains("ปิดโปรแกรมเล่นหนัง"));
    // ที่อยู่เดียวกันเขียนคนละแบบก็ไฟล์เดียวกัน
    let other_way = f.to_string_lossy().replace('\\', "/").to_uppercase();
    let first = reading(&other_way, LOOKING);
    let second = reading(&f.to_string_lossy(), "กำลังทำภาพเล็ก");
    let (title, advice) = held(&f);
    assert_eq!(title, "โปรแกรมกำลังใช้ไฟล์นี้อยู่เอง");
    assert_eq!(advice, "กำลังหาขอบดำให้คิว encode รอให้เสร็จแล้วกดลองใหม่");
    drop(first);
    assert_eq!(by_us(&f), Some("กำลังทำภาพเล็ก"), "อีกงานยังถืออยู่");
    drop(second);
    assert_eq!(by_us(&f), None);
}

#[test]
fn a_short_job_of_ours_is_waited_for() {
    let d = TempDir::new("reading");
    let f = film(&d);
    let (work, open) = (
        reading(&f.to_string_lossy(), LOOKING),
        File::open(&f).unwrap(),
    );
    let job = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(400));
        drop(open);
        drop(work);
    });
    assert!(is_free(&f));
    job.join().unwrap();
}

#[test]
fn other_programs_are_not_waited_for() {
    let d = TempDir::new("reading");
    let f = film(&d);
    let _open = File::open(&f).unwrap();
    let from = Instant::now();
    assert!(!is_free(&f));
    assert!(from.elapsed() < Duration::from_secs(1));
}

/// งานเสริมที่อ่านทั้งเรื่องต้องหลีกทางให้คนที่จะแก้ไฟล์ งานหลักไม่ถูกสั่งหยุด (BUGS ข้อ 1526)
#[test]
fn a_side_job_gives_way() {
    let d = TempDir::new("reading-side");
    let (f, other) = (film(&d), d.path().join("เรื่องอื่น.mkv"));
    let open = File::open(&f).unwrap();
    let (work, stop) = side_job(&f.to_string_lossy(), "กำลังหาฟอนต์ของซับ");
    let (_elsewhere, untouched) = side_job(&other.to_string_lossy(), "กำลังหาฟอนต์ของซับ");
    assert_eq!(by_us(&f), Some("กำลังหาฟอนต์ของซับ"));
    let job = std::thread::spawn(move || {
        while !stop.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(5));
        }
        drop(open);
        drop(work);
    });
    assert!(is_free(&f));
    job.join().unwrap();
    assert!(!untouched.load(Ordering::SeqCst), "ไฟล์อื่นไม่เกี่ยว");
}
