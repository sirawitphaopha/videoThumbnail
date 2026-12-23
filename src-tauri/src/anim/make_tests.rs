//! ตั้งแต่ค่าที่หน้าจอส่งจนได้ไฟล์จริง ทุกชนิดทุกทิศ จำกัดขนาด หยุดกลางทาง (BUGS ข้อ 1113)
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use super::Miss;
use super::measure::measure;
use super::spec::{AnimSpec, FpsMode, Kind, Play};
use super::testkit::*;
use crate::app::testkit::tools;
use crate::vencode::picture::Borders;

const KINDS: [Kind; 3] = [Kind::Gif, Kind::Webp, Kind::Avif];

fn broken<T: std::fmt::Debug>(end: Result<T, Miss>) -> String {
    match end {
        Err(Miss::Broken(why)) => why,
        other => panic!("{other:?}"),
    }
}

/// เลขที่อ่านจากภาพในไฟล์ตรงกับช่วงที่เลือก ทั้งเล่นตรง ย้อน และไปแล้วกลับ · จำนวนกับความยาวมาจากไฟล์จริง
#[test]
fn every_kind_plays_every_way() {
    let room = Room::new();
    let film = film(room.path(), "ดาวเหนือ (2023).mkv");
    let ahead: Vec<u32> = (13..37).step_by(2).collect();
    let back: Vec<u32> = (13..37).step_by(2).rev().collect();
    let bounce: Vec<u32> = ahead.iter().chain(&back[1..11]).copied().collect();
    for kind in KINDS {
        for (play, want) in [
            (Play::Forward, &ahead),
            (Play::Back, &back),
            (Play::Bounce, &bounce),
        ] {
            let mut s = spec(kind, 13.0 / 24.0, 37.0 / 24.0);
            s.play = play;
            let made = room.save(&film, &s, "ทะเล").unwrap();
            assert_eq!(&seen(Path::new(&made.file)), want, "{kind:?} {play:?}");
            assert_eq!(made.frames, want.len() as u64, "{kind:?} {play:?}");
            let secs = want.len() as f64 / 12.0;
            assert!((made.seconds - secs).abs() < 0.03, "{made:?}");
            assert_eq!(made.bytes, std::fs::metadata(&made.file).unwrap().len());
            assert_eq!(made.notes, Vec::<String>::new());
        }
    }
    // ชื่อซ้ำต่อเลข ไม่ทับของเดิม
    let names = room.listing();
    for name in ["ทะเล.gif", "ทะเล (2).gif", "ทะเล (3).gif", "ทะเล (3).avif"]
    {
        assert!(names.contains(&name.to_string()), "{name} {names:?}");
    }
    assert!(room.is_clean(), "{names:?}");
}

/// 🔴 กับดักของ gifski ภาพกว้าง 1920 ต้องไม่ถูกย่อเอง และหนัง 60 เฟรมต้องไม่ยืด
#[test]
fn gif_is_not_shrunk_or_stretched() {
    let room = Room::new();
    let film = room.path().join("60.mkv");
    let source = numbers("1920x1080", "60", 0.5);
    ffmpeg(&format!("-f lavfi -i {source} {X264} @"), &[&film]);
    let mut s = spec(Kind::Gif, 0.0, 0.5);
    s.width = 1920;
    s.fps.mode = FpsMode::Same;
    let made = room.save(&film, &s, "ใหญ่").unwrap();
    let found = measure(Kind::Gif, Path::new(&made.file), &tools()).unwrap();
    assert_eq!((found.size.w, found.size.h), (1920, 1080));
    assert_eq!(made.frames, 15);
    assert!((made.seconds - 0.5).abs() < 0.03, "{made:?}");
    let all: Vec<u32> = (0..30).step_by(2).collect();
    assert_eq!(seen(Path::new(&made.file)), all);
}

/// ภาพเล็กจากหนัง HD สีต้องไม่เพี้ยน gifski กับ WebP เดาตารางสีจากขนาดภาพ
#[test]
fn small_files_keep_the_film_colors() {
    let room = Room::new();
    let film = room.path().join("สี.mkv");
    ffmpeg(
        "-f lavfi -i color=0xC83C28:s=1280x720:r=24:d=1 -vf scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv -c:v libx264 -qp 0 @",
        &[&film],
    );
    let check = |s: &AnimSpec, name: &str| {
        let made = room.save(&film, s, name).unwrap();
        let got = color(Path::new(&made.file));
        for (got, want) in got.into_iter().zip([200.0, 60.0, 40.0]) {
            assert!((got - want).abs() < 6.0, "{name} {got:?}");
        }
        made
    };
    for kind in KINDS {
        let mut s = spec(kind, 0.0, 0.5);
        s.quality = 95;
        let made = check(&s, kind.label());
        // ทั้งช่วงเป็นภาพเดียว ต้องบอก ไม่ใช่ล้ม
        if kind == Kind::Webp {
            assert!(made.notes[0].contains("ภาพนิ่ง"), "{made:?}");
        }
    }
    let mut s = spec(Kind::Webp, 0.0, 0.5);
    s.lossless = true;
    check(&s, "ไม่เสีย");
    let mut s = spec(Kind::Gif, 0.0, 0.5);
    s.colors = 8;
    check(&s, "แปดสี");
}

/// จำนวนสีที่ตั้งเป็นเพดานจริงของทุกเฟรม
#[test]
fn own_colors_are_a_ceiling() {
    let room = Room::new();
    let film = room.path().join("ลาย.mkv");
    ffmpeg(
        &format!("-f lavfi -i testsrc2=s=320x180:r=24:d=1 {X264} @"),
        &[&film],
    );
    for (colors, dither) in [(2, "none"), (16, "bayer"), (64, "")] {
        let mut s = spec(Kind::Gif, 0.0, 0.5);
        s.colors = colors;
        s.dither = dither.into();
        let made = room.save(&film, &s, "สี").unwrap();
        let raw = ffmpeg(
            "-i @ -pix_fmt rgb24 -f rawvideo -",
            &[Path::new(&made.file)],
        );
        let frame = 160 * 90 * 3;
        assert_eq!(raw.len(), frame * 6);
        for frame in raw.chunks(frame) {
            let kinds: std::collections::HashSet<_> = frame.as_chunks::<3>().0.iter().collect();
            assert!(
                kinds.len() <= colors as usize,
                "{colors} ได้ {}",
                kinds.len()
            );
        }
    }
}

/// จำกัดขนาด ไฟล์ไม่เกินจริง บอกว่าลดอะไร และทำไม่ได้บอกเล็กสุด
#[test]
fn the_size_limit_holds() {
    let room = Room::new();
    let film = room.path().join("ลาย.mkv");
    ffmpeg(
        &format!("-f lavfi -i testsrc2=s=640x360:r=24:d=2 -vf noise=alls=20:allf=t {X264} @"),
        &[&film],
    );
    for kind in KINDS {
        let mut s = spec(kind, 0.0, 1.0);
        (s.width, s.quality) = (480, 90);
        let free = room.save(&film, &s, "เต็ม").unwrap();
        for share in [2, 12] {
            s.max_kb = free.bytes / 1024 / share;
            let made = room.save(&film, &s, "จำกัด").unwrap();
            assert!(made.bytes <= s.max_kb * 1024, "{kind:?} {made:?}");
            assert!(
                made.bytes * 4 > s.max_kb * 1024,
                "ลดเกินจำเป็น {kind:?} {} {made:?}",
                s.max_kb
            );
            assert!(made.notes[0].contains("เหลือ"), "{made:?}");
            assert_eq!((made.frames, free.frames), (12, 12), "{kind:?}");
        }
        s.max_kb = 1;
        let why = broken(room.save(&film, &s, "เล็กไป"));
        assert!(why.contains("เล็กสุดที่ทำได้"), "{why}");
        assert!(!room.listing().iter().any(|n| n.starts_with("เล็กไป")));
    }
    assert!(room.is_clean(), "{:?}", room.listing());
}

/// ลองบนจอทั้งช่วงแล้ว ไฟล์ที่บันทึกต้องเหมือนที่เห็นทุกไบต์
#[test]
fn what_you_see_is_what_you_save() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    for kind in KINDS {
        let s = spec(kind, 0.5, 1.5);
        let tried = room.attempt(&film, &s).unwrap();
        assert_eq!(
            (tried.whole.low, tried.whole.high),
            (tried.bytes, tried.bytes)
        );
        let made = room.save(&film, &s, "เหมือน").unwrap();
        let bytes = |p: &str| std::fs::read(p).unwrap();
        assert!(bytes(&tried.file) == bytes(&made.file), "{kind:?}");
        assert_eq!((tried.frames, tried.seconds), (made.frames, made.seconds));
    }
}

/// ลองบางส่วน เลขที่คาดของทั้งช่วงต้องคลุมขนาดจริง และส่วนที่ลองเริ่มตรงที่ไฟล์จริงเริ่ม
#[test]
fn a_part_foretells_the_whole() {
    let room = Room::new();
    let film = room.path().join("ใหญ่.mkv");
    let source = numbers("1280x720", "24", 5.0);
    ffmpeg(&format!("-f lavfi -i {source} {X264} @"), &[&film]);
    for play in [Play::Forward, Play::Back] {
        let mut s = spec(Kind::Gif, 0.0, 5.0);
        (s.width, s.play) = (1280, play);
        let tried = room.attempt(&film, &s).unwrap();
        assert!(tried.frames < 60, "{tried:?}");
        let made = room.save(&film, &s, "เต็ม").unwrap();
        assert_eq!(made.frames, 60);
        let whole = tried.whole;
        assert!(
            (whole.low..=whole.high).contains(&made.bytes),
            "{whole:?} {}",
            made.bytes
        );
        let (part, all) = (seen(Path::new(&tried.file)), seen(Path::new(&made.file)));
        assert_eq!(part[..], all[..part.len()], "{play:?}");
    }
}

/// หยุดได้ทุกจังหวะ ไม่มีไฟล์ชั่วคราวหรือโฟลเดอร์ว่างค้าง และเลิกภายในเวลาสั้น
#[test]
fn stopping_leaves_nothing_behind() {
    let room = Room::new();
    let film = room.path().join("ใหญ่.mkv");
    let source = numbers("1280x720", "24", 3.0);
    ffmpeg(&format!("-f lavfi -i {source} {X264} @"), &[&film]);
    for kind in KINDS {
        for at in [0.05, 0.3, 0.6] {
            let mut s = spec(kind, 0.0, 3.0);
            (s.width, s.effort) = (1280, 4);
            s.fps.mode = FpsMode::Same;
            s.max_kb = 20;
            let (stop, since) = (AtomicBool::new(false), std::cell::Cell::new(None));
            let end = room.save_with(
                &film,
                &s,
                "หยุด",
                &|| stop.load(Ordering::SeqCst),
                &|done| {
                    if done >= at && !stop.swap(true, Ordering::SeqCst) {
                        since.set(Some(Instant::now()));
                    }
                },
            );
            assert_eq!(end.err(), Some(Miss::Stopped), "{kind:?} {at}");
            let took = since.get().unwrap().elapsed();
            assert!(took < Duration::from_secs(8), "{kind:?} {at} {took:?}");
            assert!(!room.out().exists(), "{:?}", room.listing());
        }
    }
}

/// ความคืบหน้าเดินหน้าอย่างเดียว จบที่หนึ่ง
#[test]
fn progress_ends_at_one() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    for (kind, max_kb) in [(Kind::Gif, 0), (Kind::Webp, 6), (Kind::Avif, 0)] {
        let told = std::cell::RefCell::new(vec![]);
        let mut s = spec(kind, 0.0, 2.0);
        (s.max_kb, s.quality) = (max_kb, 95);
        let made = room.save_with(&film, &s, "คืบ", &|| false, &|v| {
            told.borrow_mut().push(v)
        });
        made.unwrap();
        let told = told.into_inner();
        assert!(told.is_sorted(), "{told:?}");
        assert_eq!(told.last(), Some(&1.0));
    }
}

/// เฟรมเดียวก็ยังได้ไฟล์ทุกชนิด ทุกทิศ
#[test]
fn a_single_frame_still_works() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    for kind in KINDS {
        for play in [Play::Forward, Play::Back, Play::Bounce] {
            let mut s = spec(kind, 10.0 / 24.0, 11.0 / 24.0);
            s.play = play;
            let made = room.save(&film, &s, "เดียว").unwrap();
            assert_eq!(made.frames, 1, "{kind:?} {play:?}");
        }
    }
}

/// ค่าที่ทำตามตรง ๆ ไม่ได้ต้องบอก ไม่ปรับเงียบ ๆ
#[test]
fn adjusted_widths_are_told() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let made = |kind, width| {
        let mut s = spec(kind, 0.0, 0.5);
        s.width = width;
        room.save(&film, &s, "กว้าง").unwrap().notes
    };
    assert!(made(Kind::Webp, 161)[0].contains("เลขคู่"));
    assert!(made(Kind::Gif, 640)[0].contains("320 จุด"));
    assert_eq!(made(Kind::Gif, 161), Vec::<String>::new());
    let mut s = spec(Kind::Gif, 0.0, 0.5);
    // ตัดฝั่งขวา ฝั่งซ้ายคือหลักหน่วยของเลขเฟรม ตัดแล้วหลายเฟรมจะเหมือนกัน
    s.crop = Some(Borders {
        right: 200,
        ..Borders::default()
    });
    s.width = 120;
    assert_eq!(
        room.save(&film, &s, "ตัด").unwrap().notes,
        Vec::<String>::new()
    );
}

/// ชื่อที่ Windows ไม่รับกับหนังที่ไม่มี บอกก่อนทำ และไม่ทิ้งโฟลเดอร์ว่าง
#[test]
fn bad_names_and_missing_films_are_told() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let s = spec(Kind::Gif, 0.0, 0.5);
    for name in ["", "  ", "a:b", "..\\หนี", "CON"] {
        broken(room.save(&film, &s, name));
    }
    let why = broken(room.save(&room.path().join("หาย.mkv"), &s, "a"));
    assert!(why.contains("ไม่เจอ"), "{why}");
    assert!(!room.out().exists());
}
