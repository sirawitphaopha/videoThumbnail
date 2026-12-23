use std::time::Duration;

use super::super::covers::{Kept, KeptCover, KeptFilm, encoded_id};
use super::super::presence::{Presence, RealDisk};
use super::*;
use crate::app::library::{Movie, ParkedCovers};
use crate::app::testkit::TempDir;
use crate::cover::link::LinkedCover;
use crate::vencode::history;
use crate::vencode::shelf::testkit::{encoded, movie, quickest, text, write};

fn build(
    all: &[Encoded],
    movies: &[Movie],
    kept: &Kept,
    seen: &[(&str, Away)],
) -> Vec<EncodedItem> {
    let around = Around {
        films: &Films::of(movies),
        covers: &Album::of(kept),
        covers_dir: Path::new("C:\\ปก"),
    };
    let seen = seen.iter().map(|(p, a)| (PathBuf::from(p), *a)).collect();
    items(&all.iter().collect::<Vec<_>>(), &around, &seen)
}

fn kept(id: &str, path: &str, covers: &[(&str, f32)]) -> KeptFilm {
    let cover = |(file, aspect): &(&str, f32)| KeptCover {
        file: file.to_string(),
        aspect: *aspect,
    };
    KeptFilm {
        id: id.into(),
        path: path.into(),
        covers: covers.iter().map(cover).collect(),
        ..KeptFilm::default()
    }
}

#[test]
fn newest_first_with_what_is_missing_and_why() {
    let mut all = vec![
        encoded("กลาง", "D:\\ก.mkv", "E:\\ก.mkv"),
        encoded("เก่า", "D:\\ข.mkv", "E:\\ข.mkv"),
        encoded("ใหม่", "D:\\ค.mkv", "E:\\ค.mkv"),
    ];
    for (e, at) in all.iter_mut().zip([2, 1, 2]) {
        e.at = at;
    }
    all[0].result.frames = 240;
    all[0].result.took = 10.0;
    all[0].movie = Some("m1".into());
    let seen = [
        ("D:\\ก.mkv", Away::No),
        ("E:\\ก.mkv", Away::Gone),
        ("E:\\ข.mkv", Away::Drive),
    ];
    let made = build(&all, &[], &Kept::default(), &seen);
    let ids: Vec<&str> = made.iter().map(|i| i.id.as_str()).collect();
    assert_eq!(ids, ["ใหม่", "กลาง", "เก่า"]);
    let middle = &made[1];
    assert_eq!(
        (middle.src_here, middle.here, middle.away),
        (true, false, Away::Gone)
    );
    assert!((middle.fps - 24.0).abs() < 1e-9);
    assert_eq!(
        (middle.movie.as_deref(), middle.movie_here),
        (Some("m1"), false)
    );
    assert_eq!((made[2].here, made[2].away), (false, Away::Drive));
    assert_eq!(made[0].away, Away::Slow, "ไม่ได้คำตอบคือไม่รู้");
    let json = serde_json::to_value(middle).unwrap();
    assert_eq!(
        (&json["srcAway"], &json["away"]),
        (&"".into(), &"gone".into())
    );
    assert_eq!(json["coverAspect"], serde_json::Value::Null);
}

/// เรื่องเดิมในคลัง แล้วปกเต็มของเรื่องเดิม แล้วปกในไฟล์ที่แปลง
#[test]
fn cover_order() {
    let mut e = encoded("1", "D:\\ก.mkv", "E:\\ก.mkv");
    e.movie = Some("m1".into());
    let cover = |movies: &[Movie], kept: &Kept| {
        let made = build(std::slice::from_ref(&e), movies, kept, &[]).remove(0);
        made.cover.zip(made.cover_aspect)
    };
    let mut film = movie("m1", "F:\\ย้ายแล้ว.mkv");
    film.thumb = Some("C:\\เล็ก.jpg".into());
    film.cover_aspect = Some(0.7);
    let mut full = Kept {
        off: false,
        films: vec![
            kept(&encoded_id("1"), "E:\\ก.mkv", &[("ในไฟล์ใหม่.jpg", 0.6)]),
            kept("m1", "D:\\ก.mkv", &[("นอน.jpg", 1.5), ("ตั้ง.jpg", 0.75)]),
        ],
    };
    let said = |path: &str, aspect: f32| Some((path.to_string(), aspect));
    assert_eq!(cover(&[film.clone()], &full), said("C:\\เล็ก.jpg", 0.7));
    // เรื่องยังอยู่แต่เอาปกออกแล้ว ก็ยังมีปกเต็มให้ใช้
    film.thumb = None;
    assert_eq!(cover(&[film], &full), said("C:\\ปก\\ตั้ง.jpg", 0.75));
    assert_eq!(
        cover(&[], &full),
        said("C:\\ปก\\ตั้ง.jpg", 0.75),
        "เรื่องต้นทางถูกลบแล้ว"
    );
    // เลขเรื่องเปลี่ยน ที่อยู่ยังเดิม
    full.films[1].id = "เลขเก่า".into();
    assert_eq!(cover(&[], &full), said("C:\\ปก\\ตั้ง.jpg", 0.75));
    full.films[1].covers.clear();
    assert_eq!(cover(&[], &full), said("C:\\ปก\\ในไฟล์ใหม่.jpg", 0.6));
    full.films.clear();
    assert_eq!(cover(&[], &full), None);
}

fn link(orient: &str) -> LinkedCover {
    LinkedCover {
        orient: orient.into(),
        thumb: format!("{orient}.jpg"),
        aspect: 1.0,
        ..LinkedCover::default()
    }
}

/// ลบหนังแล้วคลังย้ายปกจับคู่ไปจำไว้ คลังที่ปกจับคู่ทั้งหมดเคยเสียปกทุกเรื่อง (BUGS ข้อ 1111)
#[test]
fn a_deleted_source_still_lends_its_linked_cover() {
    let mut e = encoded("1", "D:\\ก.mkv", "E:\\ก.mkv");
    e.movie = Some("m1".into());
    let shown = |movies: &[Movie], parked: &[ParkedCovers]| {
        Films::of(movies)
            .with_gone(parked)
            .cover_for(&e)
            .map(|c| c.path)
    };
    let gone = |id: &str, path: &str, linked: Vec<LinkedCover>| ParkedCovers {
        id: id.into(),
        path: path.into(),
        linked,
        ..ParkedCovers::default()
    };
    let both = || vec![link("wide"), link("tall")];
    let tall = Some("tall.jpg".to_string());
    assert_eq!(shown(&[], &[gone("m1", "F:\\ที่ใหม่.mkv", both())]), tall);
    assert_eq!(shown(&[], &[gone("เลขเก่า", "d:/ก.MKV", both())]), tall);
    assert_eq!(shown(&[], &[gone("m1", "D:\\ก.mkv", vec![])]), None);
    // เรื่องต้นทางยังอยู่ ใช้ปกที่ชั้นวางแสดงตอนนี้ ไม่ใช่ปกที่จำไว้
    let mut film = movie("m1", "D:\\ก.mkv");
    film.linked = vec![link("wide")];
    let old = [gone("m1", "D:\\ก.mkv", both())];
    assert_eq!(shown(&[film.clone()], &old), Some("wide.jpg".into()));
    // ไฟล์ที่แปลงอยู่บนชั้นและมีปกของตัวเอง
    film.id = "m2".into();
    film.path = "E:\\ก.mkv".into();
    assert_eq!(shown(&[film.clone()], &[]), Some("wide.jpg".into()));
    assert_eq!(shown(&[film], &old), tall);
}

/// ปกที่ขึ้นต้องเป็นใบเดียวกับที่ชั้นวางแสดง
#[test]
fn the_cover_is_the_one_the_shelf_shows() {
    let e = encoded("1", "D:\\ก.mkv", "E:\\ก.mkv");
    let mut film = movie("m1", "d:/ก.MKV");
    film.thumb = Some("ในไฟล์.jpg".into());
    film.linked = vec![link("wide"), link("tall")];
    let shown = |film: &Movie| {
        let made = build(
            std::slice::from_ref(&e),
            std::slice::from_ref(film),
            &Kept::default(),
            &[],
        );
        made[0].cover.clone().unwrap()
    };
    assert_eq!(shown(&film), "tall.jpg");
    film.linked.pop();
    assert_eq!(shown(&film), "wide.jpg");
    film.cover_pick = "file".into();
    assert_eq!(shown(&film), "ในไฟล์.jpg");
    film.thumb = None;
    assert_eq!(shown(&film), "wide.jpg");
}

/// พันเรื่องจากไฟล์จริง คลังพันเรื่อง ปกเต็มพันเรื่อง ตั้งแต่อ่านไฟล์จนได้รายการ
#[test]
fn a_thousand_films_within_a_second() {
    let dir = TempDir::new("shelf-1000");
    let file = dir.path().join("encodes.json");
    let films = |f: &dyn Fn(usize) -> String| (0..1000).map(f).collect::<Vec<_>>();
    let made = films(&|n| text(&dir.path().join(format!("{n}.mkv"))));
    for path in made.iter().step_by(3) {
        std::fs::write(path, "").unwrap();
    }
    let mut all: Vec<Encoded> = made
        .iter()
        .enumerate()
        .map(|(n, path)| encoded(&n.to_string(), &format!("D:\\ไม่มี\\{n}.mkv"), path))
        .collect();
    for e in &mut all {
        e.result.commands = vec!["ffmpeg -i ก ".repeat(60); 3];
    }
    write(&file, all);
    let movies: Vec<Movie> = (0..1000)
        .map(|n| movie(&format!("m{n}"), &format!("D:\\อื่น\\{n}.mkv")))
        .collect();
    let full = Kept {
        off: false,
        films: (0..1000)
            .map(|n| {
                kept(
                    &format!("k{n}"),
                    &format!("D:\\ไม่มี\\{n}.mkv"),
                    &[("ก.jpg", 0.7)],
                )
            })
            .collect(),
    };
    let presence = Presence::new(Box::new(RealDisk), Box::new(|| ()));
    let took = quickest(Duration::from_secs(1), || {
        let all = history::all(&file).unwrap();
        let all: Vec<&Encoded> = all.iter().collect();
        let seen = presence.look(paths(&all), Duration::from_secs(60));
        let around = Around {
            films: &Films::of(&movies),
            covers: &Album::of(&full),
            covers_dir: dir.path(),
        };
        let made = items(&all, &around, &seen);
        assert_eq!(made.len(), 1000);
        assert!(made.iter().all(|i| i.cover.is_some()));
        assert_eq!(made.iter().filter(|i| i.here).count(), 334);
    });
    assert!(took < Duration::from_secs(1), "{took:?}");
}
