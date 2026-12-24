//! เวลาที่บอกต้องเป็นของภาพนั้นจริง เลขเฟรมอ่านจากความสว่างของภาพที่ได้
use super::*;
use crate::app::testkit::TempDir;
use crate::compare::testkit::{film, with_tool};
use crate::scene::testkit::{X264, ffmpeg, numbered};

fn number(frame: &Small) -> u32 {
    let sum: f64 = frame.light.iter().map(|v| f64::from(*v)).sum();
    (sum / frame.light.len() as f64 * 219.0 / 255.0 / 3.0).round() as u32
}

/// เลขบนภาพกับเวลาตรงกันทุกเฟรม และเรียงตามเวลา · คืนเลขทั้งหมด
fn checked(film: &Film, part: Part, name: &str) -> Vec<u32> {
    let frames = with_tool(|tool| read(tool, film, part, 0)).unwrap();
    for f in &frames {
        let from_time = ((f.at - film.first()) * 24.0).round() as u32;
        assert_eq!(number(f), from_time, "{name} {part:?} เวลา {}", f.at);
    }
    let numbers: Vec<u32> = frames.iter().map(number).collect();
    assert!(numbers.is_sorted(), "{name} {part:?} {numbers:?}");
    numbers
}

#[test]
fn time_belongs_to_the_picture_in_every_kind_of_film() {
    let dir = TempDir::new("cmp-small");
    let late = format!("{X264} -output_ts_offset 5");
    let x265 = "-c:v libx265 -preset ultrafast -x265-params log-level=error:lossless=1:keyint=24:min-keyint=24:open-gop=1:bframes=3";
    for (name, how) in [
        ("ปกติ.mkv", X264),
        ("ปกติ.mp4", X264),
        ("สาย.ts", &late),
        ("แผ่น.mpg", "-c:v mpeg2video -q:v 1 -g 24 -bf 2"),
        ("เปิด.mkv", x265),
    ] {
        let film = film(&numbered(dir.path(), name, "", how));
        let zero = film.first();
        let all: Vec<u32> = (0..72).collect();
        assert_eq!(checked(&film, Part::Every(0.0, 10.0), name), all);
        let some = checked(&film, Part::Every(zero + 30.0 / 24.0 - 0.01, 0.5), name);
        assert_eq!((some[0], some.len()), (30, 12), "{name}");
        // เฟรมหลักท้ายช่วงต้องไม่หาย แม้ตัวถอดให้ออกมาสลับลำดับ
        let keys = checked(&film, Part::Keys(0.0, zero + 2.5), name);
        assert!(keys.contains(&0) && keys.contains(&48), "{name} {keys:?}");
        let near = checked(&film, Part::Near(zero + 1.6, 6), name);
        assert_eq!(near.len(), 6, "{name} {near:?}");
    }
}

/// เฟรมหลักห่างกันสองวินาทีทั้งเรื่อง อ่านช่วงยาวต้องได้ครบทุกเฟรมหลักในช่วง
#[test]
fn no_key_frame_is_lost() {
    let dir = TempDir::new("cmp-keys");
    let path = dir.path().join("long.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=128x72:r=24:d=60 -c:v libx265 -preset ultrafast -x265-params log-level=error:keyint=48:min-keyint=48:scenecut=0:open-gop=1:bframes=4",
        &path,
    );
    let film = film(&path);
    let keys = with_tool(|tool| read(tool, &film, Part::Keys(10.0, 20.0), 0)).unwrap();
    let times: Vec<f64> = keys.iter().map(|k| k.at.round()).collect();
    let want: Vec<f64> = (5..=15).map(|n| f64::from(n) * 2.0).collect();
    assert_eq!(times, want);
}

#[test]
fn tall_and_wide_films_keep_their_shape() {
    let dir = TempDir::new("cmp-tall");
    for (size, want) in [("128x72", 54), ("72x128", 171), ("128x54", 41)] {
        let path = dir.path().join(format!("{size}.mkv"));
        ffmpeg(
            &format!("-f lavfi -i testsrc2=s={size}:r=24:d=0.5 {X264}"),
            &path,
        );
        let film = film(&path);
        assert_eq!(high(&film), want, "{size}");
        let frames = with_tool(|tool| read(tool, &film, Part::Every(0.0, 1.0), 0)).unwrap();
        assert!(frames.iter().all(|f| f.light.len() == WIDE * want));
        assert_eq!(frames.len(), 12);
    }
}

#[test]
fn fields_of_showinfo() {
    let line = "[Parsed_showinfo_0 @ 0001] n:   0 pts:  42976 pts_time:42.976  duration:     33 fmt:yuv420p i:P iskey:1 type:I ";
    assert_eq!(field(line, "pts_time:"), Some("42.976"));
    assert_eq!(field(line, "type:"), Some("I"));
    assert_eq!(field(line, "ไม่มี:"), None);
    assert_eq!(field("", "type:"), None);
}
