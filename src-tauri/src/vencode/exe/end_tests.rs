//! ตอนจบที่ไม่ใช่ความสำเร็จ ล้ม หยุด รุ่นไม่ตรง และโปรแกรมถูกปิดกลางทาง กับการลองคาดขนาด (BUGS ข้อ 1154)
use crate::app::finish::Trouble;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use super::super::Step;
use super::super::testkit::{clip, ffmpeg, job, listing, made, run, run_with};
use super::testkit::{ALL, enlist, real, with};
use super::tests::listed;
use super::*;
use crate::app::testkit::TempDir;

/// 🔴 ล้มหรือหยุดกลางทาง ไม่เหลือไฟล์ทำค้างและไม่เหลือโปรเซส · บอกด้วยคำของตัวเข้ารหัส
#[test]
fn failing_and_stopping_leave_nothing() {
    let dir = TempDir::new("venc-exe-end");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let out = dir.path().join("ผล");
    let Some(from) = real(ALL[3].1) else { return };
    let copy = dir.path().join("x265.exe");
    std::fs::copy(from, &copy).unwrap();
    let mut exe = enlist("x265", &copy, "x265 ของฉัน", &[]);
    KNOWN.lock_or_recover().retain(|e| e.id != exe.id);
    exe.version = "4.3+22+73-1e85ca6eb".into();
    KNOWN.lock_or_recover().push(exe.clone());
    let mut j = with(&job(&src, &out, "x265", "mkv"), &exe);
    j.spec.video.extra = "--ctu 48".into();
    let bad = run(&j).unwrap_err();
    assert_eq!(bad.title, "เข้ารหัสภาพไม่สำเร็จ");
    assert_eq!(
        bad.detail[0],
        "x265 ของฉัน บอกว่า max cu size must be 16, 32, or 64"
    );
    assert_eq!(listing(&out), Vec::<String>::new());

    j.spec.video.extra = String::new();
    j.spec
        .video
        .params
        .insert("preset".into(), "placebo".into());
    let halt = std::sync::atomic::AtomicBool::new(false);
    let stop = || halt.load(std::sync::atomic::Ordering::SeqCst);
    let end = run_with(&j, &stop, &|s: Step| {
        if s.phase == "กำลังเข้ารหัสภาพ" {
            halt.store(true, std::sync::atomic::Ordering::SeqCst);
        }
    });
    assert_eq!(end.unwrap_err().kind, Trouble::Cancelled);
    assert_eq!(listing(&out), Vec::<String>::new());
    assert!(std::fs::remove_file(&copy).is_ok(), "ตัวเข้ารหัสยังรันอยู่");
}

/// คำที่ ffmpeg กับ aomenc ใช้ตรงกันต้องไม่ถูกแปลผิดตัว · ตัวแปลของ ffmpeg เห็น Unrecognized option แล้วไม่บอกว่าตัวไหนพูด
#[test]
fn an_unknown_option_is_told_by_the_encoder_itself() {
    let dir = TempDir::new("venc-exe-unknown");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(exe) = listed(6) else { return };
    let mut j = with(&job(&src, dir.path(), "aom", "mkv"), &exe);
    j.spec.video.extra = "--nosuch=1".into();
    let bad = run(&j).unwrap_err();
    assert_eq!(bad.detail[0], "aomenc บอกว่า Unrecognized option --nosuch=1");
    let size = testkit::around(&|| false, |cx| super::super::size::estimate(&j, cx));
    assert_eq!(size.unwrap_err().detail[0], bad.detail[0]);
}

/// dll ข้างตัวเปลี่ยนได้โดยที่ไฟล์ exe เหมือนเดิม รุ่นไม่ตรงกับที่ลองไว้ต้องไม่เริ่ม
#[test]
fn another_version_is_not_used_silently() {
    let dir = TempDir::new("venc-exe-version");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(path) = real(ALL[2].1) else { return };
    // enlist ลงรุ่น 0 ไว้
    let exe = enlist("x265", &path, "x265", &[]);
    let bad = run(&with(&job(&src, dir.path(), "x265", "mkv"), &exe)).unwrap_err();
    assert!(
        bad.detail[0].starts_with("x265 เปลี่ยนเป็นรุ่น") && bad.detail[0].contains("จากที่ลองไว้ 0"),
        "{:?}",
        bad.detail
    );
}

/// ลองคาดขนาดต้องใช้ตัวที่เลือก ไม่ใช่ตัวที่แนบ
#[test]
fn estimates_use_the_chosen_encoder() {
    let dir = TempDir::new("venc-exe-estimate");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(exe) = listed(3) else { return };
    let j = with(&job(&src, dir.path(), "x265", "mkv"), &exe);
    let guess = testkit::around(&|| false, |cx| super::super::size::estimate(&j, cx)).unwrap();
    let real = made(&j).0.size;
    let near = guess.bytes as f64 / real as f64;
    assert!((0.8..1.25).contains(&near), "คาด {} ได้ {real}", guess.bytes);
}

/// เข้ารหัสจบแล้วยังต้องห่อเป็นกล่องไฟล์ ต้องบอกบนจอ ไม่ใช่แถบค้าง (AUDIT encode ข้อ 82)
#[test]
fn boxing_the_picture_is_shown() {
    let dir = TempDir::new("venc-exe-boxing");
    let src = clip(dir.path(), "a.mkv", "yuv420p");
    let Some(exe) = listed(2) else { return };
    // MP4 ห่อสองขั้น mkvmerge แล้ว ffmpeg
    let j = with(&job(&src, dir.path(), "x265", "mp4"), &exe);
    let seen = std::cell::RefCell::new(vec![]);
    run_with(&j, &|| false, &|s: Step| {
        seen.borrow_mut().push((s.phase, s.pct))
    })
    .unwrap();
    let seen = seen.into_inner();
    let boxing: Vec<&str> = seen
        .iter()
        .filter_map(|(phase, _)| phase.strip_prefix("กำลังห่อไฟล์ภาพ "))
        .collect();
    assert_eq!(boxing.first(), Some(&"0%"), "{seen:?}");
    assert!(boxing.contains(&"50%"), "ขึ้นขั้นที่สองแล้วต้องบอก {boxing:?}");
    assert!(seen.is_sorted_by(|a, b| a.1 <= b.1), "แถบห้ามถอย {seen:?}");
}

const CLOSING: &str = "MEDIKAMMER_TEST_CLOSING";

/// ไม่ใช่เทส เป็นตัวแทนของโปรแกรมที่กำลังแปลงอยู่ ให้เทสถัดไปเปิดแล้วฆ่าทิ้ง
#[test]
#[ignore = "ถูกเรียกจาก closing_the_app_ends_the_encoder"]
fn an_app_that_is_encoding() {
    let Ok(place) = std::env::var(CLOSING) else {
        return;
    };
    let dir = PathBuf::from(place);
    let mut exe = enlist("x265", &dir.join("x265.exe"), "x265", &[]);
    let who = testkit::around(&|| false, |cx| probe::identify(exe.path.as_ref(), cx)).unwrap();
    KNOWN.lock_or_recover().clear();
    exe.version = who.version;
    KNOWN.lock_or_recover().push(exe.clone());
    let mut j = with(&job(&dir.join("a.mkv"), &dir, "x265", "mkv"), &exe);
    j.spec
        .video
        .params
        .insert("preset".into(), "placebo".into());
    let _ = run(&j);
}

/// 🔴 โปรแกรมพังหรือถูกปิดกลางทาง ตัวเข้ารหัสต้องตายตาม ไม่งั้นมันกินซีพียูและถือไฟล์ไว้จนปิดเครื่อง
#[test]
fn closing_the_app_ends_the_encoder() {
    let dir = TempDir::new("venc-exe-close");
    let Some(from) = real(ALL[3].1) else { return };
    let copy = dir.path().join("x265.exe");
    std::fs::copy(from, &copy).unwrap();
    ffmpeg(
        "-f lavfi -i testsrc2=s=1280x720:r=24:d=5 -c:v libx264 -preset ultrafast",
        &[],
        &dir.path().join("a.mkv"),
    );
    let mut app = std::process::Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "vencode::exe::end_tests::an_app_that_is_encoding",
            "--ignored",
        ])
        .env(CLOSING, dir.path())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .unwrap();
    // ไฟล์ดิบโผล่แปลว่าตัวเข้ารหัสกำลังทำงาน
    let raw = || {
        let inside = std::fs::read_dir(dir.path()).unwrap().flatten();
        inside
            .filter(|e| e.path().is_dir())
            .any(|d| d.path().join("partial-video0.hevc").is_file())
    };
    let started = Instant::now();
    while !raw() {
        assert!(started.elapsed() < Duration::from_secs(60), "ตัวเข้ารหัสไม่เริ่ม");
        assert!(app.try_wait().unwrap().is_none(), "โปรแกรมจบก่อน");
        std::thread::sleep(Duration::from_millis(50));
    }
    assert!(std::fs::remove_file(&copy).is_err(), "ต้องกำลังรันอยู่");
    app.kill().unwrap();
    app.wait().unwrap();
    let killed = Instant::now();
    while std::fs::remove_file(&copy).is_err() {
        assert!(
            killed.elapsed() < Duration::from_secs(5),
            "ปิดโปรแกรมแล้วตัวเข้ารหัสยังรันอยู่"
        );
        std::thread::sleep(Duration::from_millis(50));
    }
}
