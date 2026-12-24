//! ห่อไฟล์ดิบแบบขาดของทีละอย่าง แล้วดูว่าไฟล์เสียแบบที่เทสใน tests.rs จับได้จริง (BUGS ข้อ 1154) · คู่กับ broken_tests.rs ซึ่งถอดของจากคำสั่งเข้ารหัส
use std::path::Path;

use super::super::args::{Pass, VideoJob};
use super::super::source::SourceInfo;
use super::super::testkit::{clip, ffmpeg, frame_hashes, job, read};
use super::super::timing::Rational;
use super::pipe::{self, Pipe};
use super::testkit::{ALL, around, enlist, real, with};
use super::wrap::{GRID, Wrap};
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{tool_command, tool_succeeded};

/// เข้ารหัสปกติ แล้วห่อหลังแก้ไฟล์เวลากับคำสั่งห่อ · คืนข้อมูลกับจำนวนเฟรมที่ถอดได้
fn wrapped(
    i: usize,
    (film, container): (&Path, &str),
    times: impl Fn(&str) -> String,
    order: impl Fn(String) -> String,
) -> Option<(SourceInfo, usize)> {
    let (codec, path, name, _) = ALL[i];
    let exe = enlist(codec, &real(path)?, name, &[]);
    let dir = TempDir::new("venc-exe-rewrap");
    let cwd = dir.path();
    let src = read(&film.to_string_lossy());
    let job = with(&job(film, cwd, codec, container), &exe);
    let v = VideoJob::new(&job, &src).unwrap();
    let engine = v.engine.as_ref().unwrap();
    let pipe = Pipe {
        exe: &exe,
        feed: &v.feed_line(Pass::Single).words(),
        encode: &v.exe_line(engine, Pass::Single, 0, "a.raw").words(),
    };
    let (_, sent) = around(&|| false, |cx| {
        pipe::run(cx, cwd, &pipe, &mut |_| {}).unwrap()
    });
    let out = cwd.join(format!("out.{container}"));
    let wrap = Wrap {
        job: &v,
        engine,
        raw: "a.raw",
        out: &out,
    };
    let clock = wrap.clock(cwd, sent.frame).unwrap();
    let grid = cwd.join(GRID);
    let listed = std::fs::read_to_string(&grid).unwrap();
    std::fs::write(&grid, times(&listed)).unwrap();
    for step in wrap.steps(&clock) {
        let args = step.args.into_iter().map(&order).filter(|a| !a.is_empty());
        let made = tool_command(&tools(), step.tool, args)
            .current_dir(cwd)
            .output()
            .unwrap();
        assert!(tool_succeeded(step.tool, &made.status), "{made:?}");
    }
    let frames = frame_hashes(&out).len();
    Some((read(&out.to_string_lossy()), frames))
}

fn same(text: &str) -> String {
    text.into()
}

/// เวลาที่ปัดเป็นมิลลิวินาที mkvmerge จดเฟรมเรตเป็น 500/21 · จัดลงช่องแล้วได้ 23.976
#[test]
fn rounded_times_spoil_the_frame_rate() {
    let dir = TempDir::new("venc-exe-rewrap");
    let film = clip(dir.path(), "a.mkv", "yuv420p");
    let film = (film.as_path(), "mkv");
    let round = |text: &str| {
        let rounded = text.lines().map(|l| match l.parse::<f64>() {
            Ok(t) => format!("{t:.0}\n"),
            Err(_) => format!("{l}\n"),
        });
        rounded.collect()
    };
    let Some((good, _)) = wrapped(2, film, same, |a| a) else {
        return;
    };
    let rate = Rational {
        num: 24_000,
        den: 1001,
    };
    assert_eq!(good.video.rate, rate);
    let (bad, _) = wrapped(2, film, round, |a| a).unwrap();
    assert_ne!(bad.video.rate, rate);
}

/// setts ที่ไม่บอก pts กับ dts แยกกัน เวลาแสดงกลายเป็นเวลาถอด เฟรมหัวเรื่องหาย
#[test]
fn retiming_without_both_clocks_loses_frames() {
    let dir = TempDir::new("venc-exe-rewrap");
    let film = dir.path().join("b.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24000/1001:d=2 -pix_fmt yuv420p -c:v ffv1",
        &[],
        &film,
    );
    let film = (film.as_path(), "mp4");
    let Some((_, good)) = wrapped(2, film, same, |a| a) else {
        return;
    };
    assert_eq!(good, 48);
    let short = |a: String| a.replace("pts=PTS:dts=DTS:duration=DURATION:", "");
    let (_, bad) = wrapped(2, film, same, short).unwrap();
    assert!(bad < 48, "ได้ {bad} เฟรม");
}

/// ไม่บอกสัดส่วนที่กล่อง DVD จอกว้างกลายเป็นจุดสี่เหลี่ยมจัตุรัส
#[test]
fn a_box_without_the_ratio_squashes_the_picture() {
    let dir = TempDir::new("venc-exe-rewrap");
    let film = dir.path().join("dvd.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=720x480:r=30000/1001:d=0.5 -vf setsar=32/27 -c:v ffv1",
        &[],
        &film,
    );
    let film = (film.as_path(), "mkv");
    let Some((good, _)) = wrapped(4, film, same, |a| a) else {
        return;
    };
    assert_eq!(good.video.sar, "32:27");
    let silent = |a: String| match a.as_str() {
        "-aspect" | "1.777778" => String::new(),
        _ => a,
    };
    let (bad, _) = wrapped(4, film, same, silent).unwrap();
    assert_eq!(bad.video.sar, "1:1");
}
