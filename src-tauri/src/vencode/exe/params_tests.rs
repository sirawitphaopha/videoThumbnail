use super::super::testkit::{engine, paper_exe};
use super::super::tongue::TONGUES;
use super::*;
use crate::app::testkit::TempDir;

/// แต่ละตัวเขียนสวิตช์กับค่าคนละแบบ เขียนผิดแล้วตัวเข้ารหัสไม่ยอมเริ่ม
#[test]
fn each_encoder_is_spoken_to_in_its_own_way() {
    let dir = TempDir::new("venc-exe-params");
    for (codec, name, value, want) in [
        ("x264", "cabac", "1", "--cabac"),
        ("x264", "cabac", "0", "--no-cabac"),
        ("x264", "deblock", "-1:-1", "--deblock -1:-1"),
        ("x264", "open-gop", "1", "--open-gop"),
        // ไม่มี --no-open-gop ปิดอยู่แล้วไม่ต้องบอก
        ("x264", "open-gop", "0", ""),
        ("x264", "chroma-me", "1", ""),
        ("x264", "chroma-me", "0", "--no-chroma-me"),
        ("x265", "sao", "0", "--no-sao"),
        (
            "x265",
            "refine-ctu-distortion",
            "1",
            "--refine-ctu-distortion 1",
        ),
        ("x265", "strict-cbr", "0", ""),
        ("svt-av1", "enable-tf", "0", "--enable-tf 0"),
        ("svt-av1", "level", "51", "--level 5.1"),
        ("svt-av1", "level", "0", "--level 0"),
        ("aom", "enable-cdef", "0", "--enable-cdef=0"),
        ("aom", "disable-kf", "1", "--disable-kf"),
        ("aom", "disable-kf", "0", ""),
        ("rav1e", "low-latency", "true", "--low-latency"),
        ("rav1e", "low-latency", "false", ""),
        ("rav1e", "speed", "5", "--speed 5"),
    ] {
        let e = engine(&paper_exe(&dir, codec));
        assert_eq!(words(&e, name, value).join(" "), want, "{codec} {name}");
    }
}

/// ค่าที่ mod เพิ่มไม่มีในข้อมูลช่อง รู้จาก help ว่าเป็นสวิตช์หรือต้องมีค่า
#[test]
fn values_a_mod_adds_are_passed_through() {
    let dir = TempDir::new("venc-exe-params");
    let mut e = engine(&paper_exe(&dir, "x265"));
    e.exe.switches = vec!["auto-aq".into()];
    assert_eq!(words(&e, "auto-aq", "1"), ["--auto-aq"]);
    assert_eq!(words(&e, "auto-aq", "0"), ["--no-auto-aq"]);
    assert_eq!(
        words(&e, "aq-bias-strength", "1"),
        ["--aq-bias-strength", "1"]
    );
    assert_eq!(why_not(&e, "auto-aq"), None);
    e.exe.adds.clear();
    assert!(why_not(&e, "auto-aq").unwrap().contains("ไม่มีใน x265"));
}

/// 59 ค่าที่ ffmpeg ส่งให้ไม่ได้ต้องใช้ได้ ค่าที่ทำให้ล้มยังห้าม ค่าที่โปรแกรมคุมยังตั้งซ้ำไม่ได้
#[test]
fn the_values_ffmpeg_cannot_pass_are_open_here() {
    let dir = TempDir::new("venc-exe-params");
    let mut opened = 0;
    for t in &TONGUES {
        let e = engine(&paper_exe(&dir, t.codec));
        for field in &fields::of(t.codec).unwrap().fields {
            let why = why_not(&e, &field.name);
            if field.needs_exe() {
                assert_eq!(why, None, "{} {}", t.codec, field.name);
                opened += 1;
            }
            if field.usable == Usable::Program || !field.bind.is_empty() {
                assert!(why.is_some(), "{} {}", t.codec, field.name);
            }
        }
    }
    assert!(opened >= 45, "เปิดได้ {opened} ค่า");
    let x265 = engine(&paper_exe(&dir, "x265"));
    for banned in ["cra-nal", "ctu-info", "eob", "crf", "output", "stats"] {
        assert!(why_not(&x265, banned).is_some(), "{banned}");
    }
    let aom = engine(&paper_exe(&dir, "aom"));
    assert!(why_not(&aom, "force-max-q").unwrap().contains("aom"));
}

/// ช่องพิมพ์เองต่อท้ายคำสั่งของ exe · ไฟล์ปลายทางกับค่าที่มีช่องอยู่แล้วต้องหลุดมาทางนี้ไม่ได้
#[test]
fn typed_words_cannot_take_over_the_command() {
    let dir = TempDir::new("venc-exe-params");
    let e = engine(&paper_exe(&dir, "x265"));
    let ok = |text: &str| extra(&e, text).unwrap().join("|");
    assert_eq!(ok("--no-sao --bframes 8"), "--no-sao|--bframes|8");
    assert_eq!(ok("--zones-x=1 --cbqpoffs -3"), "--zones-x=1|--cbqpoffs|-3");
    assert_eq!(
        ok("--lambda-file \"D:/ก ข.txt\""),
        "--lambda-file|D:/ก ข.txt"
    );
    for (bad, why) in [
        ("--output D:/a.hevc", "โปรแกรมตั้งให้เอง"),
        ("--no-sao --crf 10", "โปรแกรมตั้งให้เอง"),
        ("--stats=x", "โปรแกรมตั้งให้เอง"),
        ("-o D:/a.hevc", "ขีดคู่"),
        ("D:/หนัง.mkv", "ไม่ได้อยู่หลังตัวเลือก"),
        ("--bframes 8 D:/หนัง.mkv", "ไม่ได้อยู่หลังตัวเลือก"),
        ("--cra-nal", "ห้ามใช้"),
        ("--analysis-save D:/a.dat", "ตั้งในช่อง"),
        ("--recon=D:/หนัง.mkv", "ตั้งในช่อง"),
        ("--bframes \"8", "เครื่องหมายคำพูด"),
    ] {
        let got = extra(&e, bad).unwrap_err();
        assert!(got.contains(why), "{bad} ได้ {got}");
    }
}

/// ข้อมูลช่องของบางตัวไม่มีชื่อไฟล์เข้าออก ปล่อยผ่านแล้วพิมพ์ --recon ทับหนังได้
#[test]
fn no_encoder_takes_a_file_to_write_from_typed_words() {
    let dir = TempDir::new("venc-exe-params");
    for codec in TONGUES.iter().map(|t| t.codec) {
        let e = engine(&paper_exe(&dir, codec));
        for name in ["output", "recon", "input", "config"] {
            assert!(
                extra(&e, &format!("--{name} D:/a.bin")).is_err(),
                "{codec} --{name}"
            );
        }
    }
}
