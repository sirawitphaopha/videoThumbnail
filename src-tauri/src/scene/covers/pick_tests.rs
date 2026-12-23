use std::time::Duration;

use image::Luma;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::shots::Fit;
use crate::scene::testkit::{X264, ffmpeg, frame_in, numbered, span};

/// ลายตารางช่องละ 8 จุด
fn checks(dark: u8, bright: u8) -> GrayImage {
    GrayImage::from_fn(160, 90, |x, y| {
        Luma([if (x / 8 + y / 8) % 2 == 0 {
            dark
        } else {
            bright
        }])
    })
}

#[test]
fn a_clear_picture_beats_dark_bright_blurred_and_flat_ones() {
    let good = score(&checks(80, 180));
    let blurred = image::imageops::blur(&checks(80, 180), 6.0);
    for (what, other) in [
        // ลายคมเท่ากัน ครึ่งหนึ่งของภาพจมดำหรือขาวโพลน
        ("มืด", checks(0, 100)),
        ("สว่าง", checks(155, 255)),
        ("เบลอ", blurred),
        ("สีเดียว", checks(120, 120)),
        ("เล็กเกิน", GrayImage::new(4, 4)),
    ] {
        assert!(
            score(&other) < good * 0.7,
            "{what} {} {good}",
            score(&other)
        );
    }
}

#[test]
fn grain_is_not_sharpness() {
    let mut noise = 7u32;
    let grain = GrayImage::from_fn(160, 90, |_, _| {
        noise = noise.wrapping_mul(1_103_515_245).wrapping_add(12_345);
        Luma([110 + (noise >> 16) as u8 % 40])
    });
    assert!(score(&grain) < score(&checks(80, 180)) / 2.0);
}

fn choose(film: &std::path::Path, from: f64, to: f64) -> Result<Shot, Miss> {
    let camera = Camera {
        tools: &tools(),
        film,
        fit: Fit::Long(640),
        quality: 3,
        hurry: false,
        stop: &|| false,
        patience: Duration::from_secs(120),
    };
    best(&camera, &span(from, to))
}

#[test]
fn a_short_scene_is_looked_at_frame_by_frame() {
    let looked = |from: f64, to: f64| points(&span(from, to)).len();
    assert_eq!(
        (
            looked(1.0, 1.0 + 1.0 / 24.0),
            looked(1.0, 1.125),
            looked(1.0, 60.0)
        ),
        (1, 3, 9)
    );
}

#[test]
fn the_cover_never_comes_from_outside_the_scene() {
    let dir = TempDir::new("cover-short");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    // หนึ่ง สอง และห้าเฟรม จำนวนจุดที่ดูมากกว่าจำนวนเฟรม
    for (first, count) in [(24u32, 1u32), (30, 2), (47, 5), (71, 1)] {
        let at = |n: u32| f64::from(n) / 24.0;
        // เวลาในตารางเฟรมตัดเศษเป็นมิลลิวินาที
        let cut = |s: f64| (s * 1000.0).floor() / 1000.0;
        let shot = choose(&film, cut(at(first)), cut(at(first + count))).unwrap();
        let frame = frame_in(&shot.jpg);
        assert!(
            (first..first + count).contains(&frame),
            "{first}+{count} ได้ {frame}"
        );
        assert!((shot.at - at(frame)).abs() < 0.001);
    }
}

#[test]
fn a_better_picture_just_after_the_scene_is_not_taken() {
    let dir = TempDir::new("cover-after");
    let film = dir.path().join("a.mkv");
    // สีเดียวจนถึงวินาทีที่ 1 เฟรมถัดไปมาวินาทีที่ 2 เป็นภาพคม ซึ่งเลยฉากไปแล้ว
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=25:d=2 -vf drawbox=color=gray:t=fill:enable='lt(n,26)',settb=1/1000,setpts='if(lt(N,26),N*40,2000+(N-26)*40)' -fps_mode passthrough -enc_time_base 1:1000 -c:v libx264 -g 25",
        &film,
    );
    let shot = choose(&film, 0.8, 2.0).unwrap();
    assert!((0.8..=1.0).contains(&shot.at), "{}", shot.at);
}

#[test]
fn a_black_opening_is_skipped() {
    let dir = TempDir::new("cover-dark");
    let film = dir.path().join("a.mkv");
    // มืดสามวินาทีแรก แล้วมีภาพหนึ่งวินาที
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=4 -vf drawbox=color=black:t=fill:enable='lt(t,3)' -c:v libx264 -g 24",
        &film,
    );
    let shot = choose(&film, 0.0, 4.0).unwrap();
    assert!(shot.at >= 3.0, "{}", shot.at);
    let picture = image::load_from_memory(&shot.jpg).unwrap();
    assert_eq!((picture.width(), picture.height()), (320, 180));
}

#[test]
fn a_range_with_nothing_in_it_is_a_reason_not_a_crash() {
    let dir = TempDir::new("cover-none");
    let film = numbered(dir.path(), "a.mkv", "", X264);
    assert!(matches!(choose(&film, 50.0, 60.0), Err(Miss::Broken(_))));
    let text = dir.path().join("b.mkv");
    std::fs::write(&text, "ไม่ใช่หนัง").unwrap();
    assert!(matches!(choose(&text, 1.0, 2.0), Err(Miss::Broken(_))));
}
