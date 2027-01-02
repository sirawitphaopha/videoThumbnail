use std::cell::Cell;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{X264, ffmpeg, frame_in, numbered};
use crate::video::vidframes::{VidTable, scan};

fn camera<'a>(tools: &'a Path, film: &'a Path, stop: &'a dyn Fn() -> bool) -> Camera<'a> {
    Camera {
        tools,
        film,
        fit: Fit::High(64),
        quality: 3,
        hurry: true,
        stop,
        patience: Duration::from_secs(120),
    }
}

/// เวลาของเฟรมแบบที่หน้าจอคิดจากตารางเฟรม (fileSec ของ lib/watchJob.ts)
fn file_sec(t: &VidTable, frame: u32) -> f64 {
    (f64::from(t.times[frame as usize]) + t.base as f64) / 1000.0 - t.start
}

/// ขอเฟรมพวกนี้ แล้วอ่านเลขที่เผาในภาพ
fn frames(film: &Path, wanted: &[u32]) -> Vec<u32> {
    let tools = tools();
    let table = scan(&tools, film, &|| false, &mut |_, _| {})
        .unwrap()
        .unwrap();
    assert_eq!(table.times.len(), 72, "{}", film.display());
    let times: Vec<f64> = wanted.iter().map(|n| file_sec(&table, *n)).collect();
    let camera = camera(&tools, film, &|| false);
    let mut got = vec![];
    for batch in batches(&times) {
        let roll = camera.take(&batch).unwrap();
        got.extend(batch.iter().map(|at| {
            let shot = roll.at(*at).unwrap();
            assert!((shot.at - at).abs() < 0.0015, "{} {at}", shot.at);
            frame_in(&shot.jpg)
        }));
    }
    got
}

/// ต้นเรื่อง คีย์เฟรม ก่อนและหลังคีย์เฟรม เฟรมติดกัน เฟรมสุดท้าย
const WANTED: [u32; 10] = [0, 1, 23, 24, 25, 40, 41, 42, 60, 71];

#[test]
fn every_picture_is_the_very_frame_asked_for() {
    let dir = TempDir::new("shots-exact");
    let vary = ",settb=1/1000,setpts=40*N+25*floor(N/3)";
    let own_clock = format!("-enc_time_base 1:1000 {X264}");
    let late = format!("{X264} -output_ts_offset 5");
    for (name, timing, more) in [
        ("ปกติ.mkv", "", X264),
        ("เฟรมเรตแปรผัน.mkv", vary, own_clock.as_str()),
        ("เริ่มที่ห้าวินาที.mkv", "", late.as_str()),
        ("เริ่มที่ห้าวินาที.mp4", "", late.as_str()),
        ("สตรีม.ts", "", late.as_str()),
        ("แผ่น.m2ts", "", X264),
        ("เก่ากว่า.avi", "", "-c:v mpeg4 -q:v 1 -g 24"),
        (
            "เว็บ.webm",
            "",
            "-c:v libvpx-vp9 -lossless 1 -g 24 -cpu-used 8",
        ),
        ("เล็ก.flv", "", "-c:v flv1 -q:v 1 -g 24"),
    ] {
        let film = numbered(dir.path(), name, timing, more);
        assert_eq!(frames(&film, &WANTED), WANTED, "{name}");
    }
}

#[test]
fn an_old_disc_gives_the_frame_of_that_time() {
    // ไฟล์ .mpg ไม่บอกเวลาของทุกเฟรม ตารางเฟรมของโปรแกรมจึงเพี้ยนได้หนึ่งเฟรม เทียบกับเวลาจริงแทน
    let dir = TempDir::new("shots-disc");
    let film = numbered(
        dir.path(),
        "a.mpg",
        "",
        "-c:v mpeg2video -q:v 1 -g 12 -bf 2",
    );
    let tools = tools();
    let camera = camera(&tools, &film, &|| false);
    for n in WANTED {
        let at = f64::from(n) / 24.0;
        let roll = camera.take(&[at]).unwrap();
        assert_eq!(frame_in(&roll.at(at).unwrap().jpg), n);
    }
}

#[test]
fn a_picture_that_might_be_another_frame_is_not_given() {
    let shot = |at| Shot { at, jpg: vec![] };
    let roll = Roll {
        shots: vec![shot(5.0), shot(6.0)],
        begins: 5.0,
    };
    assert_eq!(roll.at(4.0), None);
    assert_eq!(roll.at(5.0), Some(&shot(5.0)));
    assert_eq!(roll.at(5.5), Some(&shot(6.0)));
}

#[test]
fn a_long_gap_between_keyframes_in_a_stream_is_found_by_stepping_back() {
    let dir = TempDir::new("shots-gop");
    let film = numbered(
        dir.path(),
        "a.ts",
        "",
        "-c:v libx264 -qp 0 -g 72 -keyint_min 72 -sc_threshold 0",
    );
    assert_eq!(frames(&film, &[50, 70]), [50, 70]);
}

#[test]
fn sound_that_starts_before_the_picture_does_not_shift_the_frames() {
    let dir = TempDir::new("shots-late");
    // .ts แยกจากกล่องอื่น ffmpeg นับเวลาจากแทร็กที่ถอดเท่านั้น
    for name in ["a.mkv", "a.ts", "a.mp4"] {
        let film = dir.path().join(name);
        ffmpeg(
            &format!(
                "-f lavfi -i sine=d=4 -itsoffset 0.5 -f lavfi -i nullsrc=s=96x64:r=24:d=3,geq=lum=16+N*3:cb=128:cr=128 -map 1:v -map 0:a {X264}"
            ),
            &film,
        );
        assert_eq!(frames(&film, &WANTED), WANTED, "{name}");
    }
}

#[test]
fn near_times_share_one_run() {
    assert_eq!(
        batches(&[9.0, 1.0, 1.0, 1.9, f64::NAN, 30.0]),
        [vec![1.0, 1.9], vec![9.0], vec![30.0]]
    );
    let many: Vec<f64> = (0..130).map(|n| f64::from(n) / 24.0).collect();
    let sizes: Vec<usize> = batches(&many).iter().map(Vec::len).collect();
    assert_eq!(sizes, [64, 64, 2]);
    assert!(batches(&[]).is_empty());
}

#[test]
fn past_the_end_there_is_no_picture() {
    let dir = TempDir::new("shots-end");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    let tools = tools();
    let roll = camera(&tools, &film, &|| false).take(&[2.9, 40.0]).unwrap();
    assert_eq!(roll.at(2.9).map(|s| frame_in(&s.jpg)), Some(70));
    assert_eq!(roll.at(40.0), None);
}

#[test]
fn a_stop_and_a_slow_machine_are_not_a_broken_file() {
    let dir = TempDir::new("shots-stop");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    let tools = tools();
    let asked = Cell::new(0);
    let stop = || {
        asked.set(asked.get() + 1);
        true
    };
    let stopped = camera(&tools, &film, &stop).take(&[1.0]);
    assert_eq!(stopped.err(), Some(Miss::Stopped));
    assert_eq!(asked.get(), 1);
    let hurried = Camera {
        patience: Duration::ZERO,
        ..camera(&tools, &film, &|| false)
    };
    assert_eq!(hurried.take(&[1.0]).err(), Some(Miss::Slow));
}

#[test]
fn the_film_is_only_read() {
    let dir = TempDir::new("shots-read");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    let look = || {
        (
            std::fs::read(&film).unwrap(),
            std::fs::metadata(&film).unwrap().modified().unwrap(),
        )
    };
    let before = look();
    frames(&film, &[3, 50]);
    assert!(look() == before);
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}

/// เฟรมที่ไม่มีเวลาต้องนับที่ไว้ ภาพหลังจากนั้นไม่เลื่อน (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 89)
#[test]
fn a_frame_without_a_time_keeps_its_place() {
    let line =
        |t: &str| format!("[Parsed_showinfo_2 @ 0x1] n:   0 pts:  10 pts_time:{t} duration:1");
    let log = [
        &line("1.5"),
        "อย่างอื่น",
        &line("NOPTS"),
        &line("nan"),
        &line("2"),
    ]
    .join("\n");
    let times: Vec<_> = times_of(&log).collect();
    assert_eq!(times, [Some(1.5), None, None, Some(2.0)]);
}
