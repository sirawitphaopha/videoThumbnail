use std::ffi::OsString;
use std::path::PathBuf;
use std::time::Duration;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool_timeout;
use crate::scene::testkit::{X264, ffmpeg, frame_in, numbered};

/// เฟรมแรกที่ได้เมื่อขอเฟรมนี้ของหนัง 24 เฟรมต่อวินาที
fn first(film: &Path, n: u32, back: impl Fn(&Path, f64) -> f64) -> u32 {
    let at = (f64::from(n) / 24.0 - 0.0005).max(0.0);
    shown(film, at, back(film, at))
}

/// เฟรมแรกที่ ffmpeg ให้เมื่อเปิดตรงเวลานี้
fn shown(film: &Path, at: f64, back: f64) -> u32 {
    let mut args: Vec<OsString> = ["-nostdin", "-v", "error"].map(OsString::from).into();
    args.extend(opening(at, back).into_iter().map(OsString::from));
    args.extend(["-i".into(), film.into()]);
    let rest = "-map 0:V:0 -frames:v 1 -fps_mode passthrough -f image2pipe -c:v mjpeg -q:v 2 -";
    args.extend(rest.split(' ').map(OsString::from));
    let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(120)).unwrap();
    frame_in(&made.stdout)
}

const MPEG2: &str = "-c:v mpeg2video -q:v 1 -g 12 -bf 2";

#[test]
fn every_kind_of_film_opens_on_the_frame_asked_for() {
    let dir = TempDir::new("seek-exact");
    let late = format!("{X264} -output_ts_offset 5");
    let films: [(&str, &str); 6] = [
        ("ปกติ.mkv", X264),
        ("ปกติ.mp4", X264),
        ("สตรีม.ts", &late),
        ("แผ่น.m2ts", X264),
        ("แผ่น.mpg", MPEG2),
        ("แผ่น.VOB", MPEG2),
    ];
    for (name, how) in films {
        let film = numbered(dir.path(), name, "", how);
        for n in [0, 1, 23, 24, 25, 41, 48, 60, 71] {
            let back = |film: &Path, at: f64| runway(&tools(), film, at);
            assert_eq!(first(&film, n, back), n, "{name}");
        }
    }
}

/// เสียงมาก่อนภาพ ขอเฟรมไหนต้องได้เฟรมนั้น ทั้งต้นเรื่องและกลางเรื่อง (BUGS ข้อ 1124)
#[test]
fn sound_before_the_picture_does_not_shift_it() {
    let dir = TempDir::new("seek-lead");
    for (name, how, sound) in [
        ("สาย.ts", X264, "aac"),
        ("แผ่น.m2ts", X264, "ac3"),
        ("แผ่น.mpg", MPEG2, "mp2"),
    ] {
        let picture = numbered(dir.path(), &format!("ภาพ-{name}"), "", how);
        for late in ["0", "0.3", "1.2"] {
            let film = dir.path().join(format!("{late}-{name}"));
            let mix = format!(
                "-f lavfi -i sine=d=5 -itsoffset {late} -i {} -map 1:v -map 0:a -c:v copy -c:a {sound}",
                picture.display()
            );
            ffmpeg(&mix, &film);
            let from = lead(&tools(), &film);
            for n in [0, 1, 12, 24, 25, 41, 60, 71] {
                let at = (from + f64::from(n) / 24.0 - 0.0005).max(0.0);
                let got = shown(&film, at, runway(&tools(), &film, at));
                assert_eq!(got, n, "{name} ภาพช้า {late}");
            }
        }
    }
}

/// ไม่รู้ว่าคีย์เฟรมอยู่ไหนจึงถอยเกินสิบวินาที ffmpeg ต้องไม่เลื่อนเวลาเอง · หนังยาวพอให้ถอยได้เต็ม เลขเฟรมบอกด้วยความสว่างที่วนทุก 72 เฟรม (BUGS ข้อ 1142)
#[test]
fn a_long_run_up_still_lands_on_the_frame() {
    let dir = TempDir::new("seek-long");
    for (name, how) in [
        ("สาย.ts", "-c:v libx264 -qp 0 -g 240 -bf 2"),
        ("แผ่น.mpg", MPEG2),
    ] {
        let film = dir.path().join(name);
        let source = "nullsrc=s=96x64:r=24:d=30,geq=lum=16+mod(N\\,72)*3:cb=128:cr=128";
        ffmpeg(
            &format!("-f lavfi -i {source} -fps_mode passthrough {how}"),
            &film,
        );
        for n in [239, 264, 300, 480, 700] {
            let back = |film: &Path, at: f64| runway(&tools(), film, at);
            assert_eq!(first(&film, n, back), n % 72, "{name} เฟรม {n}");
        }
    }
}

/// รู้ว่าคีย์เฟรมอยู่ไหน เริ่มใกล้กว่าตอนไม่รู้ และยังได้เฟรมเดิม
#[test]
fn a_known_keyframe_starts_close_and_still_lands() {
    let dir = TempDir::new("seek-known");
    let film = numbered(dir.path(), "สตรีม.ts", "", X264);
    // คีย์เฟรมทุก 24 เฟรม
    let near = |_: &Path, at: f64| (at - (at + 0.001).floor() + EARLY).min(at);
    for n in [24, 25, 47, 48, 60, 71] {
        assert_eq!(first(&film, n, near), n);
    }
    assert_ne!(
        first(&film, 36, |_, _| 0.0),
        36,
        "ffmpeg เลิกข้ามเองแล้ว เลิกถอยได้"
    );
}

#[test]
fn only_films_without_an_index_start_early() {
    for name in ["a.mkv", "a.mp4", "a.avi", "a.webm", "ไม่มีนามสกุล"] {
        assert_eq!(
            open_at(&tools(), Path::new(name), 60.0),
            ["-ss", "60.000000"],
            "{name}"
        );
    }
    for name in ["a.ts", "a.M2TS", "a.vob", "a.mpg"] {
        let film = PathBuf::from(name);
        let early = |at, jump, back| ["-ss", at, "-dts_delta_threshold", jump, "-itsoffset", back];
        let want = early("48.000000", "22", "-12.000000");
        assert_eq!(open_at(&tools(), &film, 60.0), want, "{name}");
        // ต้นเรื่องถอยได้แค่ถึงต้นไฟล์
        let want = early("0.000000", "13", "-3.000000");
        assert_eq!(open_at(&tools(), &film, 3.0), want, "{name}");
        assert_eq!(
            open_at(&tools(), &film, -1.0),
            ["-ss", "0.000000"],
            "{name}"
        );
    }
}

/// ตัวเล่นเริ่มอ่านก่อนเฉพาะไฟล์ที่ไม่มีดัชนี (BUGS ข้อ 1349)
#[test]
fn the_player_starts_early_only_without_an_index() {
    for name in ["a.mkv", "a.mp4", "ไม่มีนามสกุล", ""] {
        assert!(player_runway(Path::new(name), 60.0).abs() < 1e-9, "{name}");
    }
    for name in ["a.ts", "a.M2TS", "a.mpg", "a.vob"] {
        let back = player_runway(Path::new(name), 60.0);
        assert!((back - BLIND).abs() < 1e-9, "{name} {back}");
    }
}

/// ตารางเฟรมอยู่ในแรมหรือไม่ก็ได้ภาพเดียวกัน เวลาหรือค่าอื่นต่างไปจึงเป็นคนละงาน (BUGS ข้อ 1217)
#[test]
fn how_far_it_backs_up_is_not_a_different_job() {
    let line = |at: f64, back: f64, crf: u32| {
        format!(
            "ffmpeg {} -i a.m2ts -crf {crf} -n 0001.mkv",
            opening(at, back).join(" ")
        )
    };
    let blind = line(180.013_346, 12.0, 20);
    assert!(same_work(&blind, &line(180.013_346, 3.456_789, 20)));
    assert!(same_work(&blind, &line(180.013_346, 0.0, 20)));
    assert!(!same_work(&blind, &line(180.055_055, 12.0, 20)), "คนละเฟรม");
    assert!(!same_work(&blind, &line(180.013_346, 12.0, 21)), "คนละค่า");
    assert!(!same_work(&blind, "ffmpeg -i a.m2ts -crf 20 -n 0001.mkv"));
}
