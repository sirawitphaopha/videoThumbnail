use std::path::Path;

use super::super::testkit::moods;
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::source;

fn open(path: &Path) -> Film {
    Film::new(source::read(&tools(), path).unwrap().into())
}

fn picked(film: &Film) -> Vec<LabScene> {
    picked_in(film, None)
}

fn picked_in(film: &Film, cut: Option<[f64; 2]>) -> Vec<LabScene> {
    let dir = tools();
    let tool = Tool {
        dir: &dir,
        stop: &|| false,
        hurry: true,
    };
    pick(&tool, film, cut).unwrap()
}

fn on_frame(at: f64) -> bool {
    let frame = at * 24.0;
    (frame - frame.round()).abs() < 1e-3
}

/// หาฉากถูกแบบ เรียงตามที่ตกลง ขอบตรงเฟรม ไม่ซ้อนกัน
#[test]
fn each_mood_is_found_where_it_is() {
    let dir = TempDir::new("lab-scenes");
    let film = open(&moods(dir.path(), "a.mkv", 8, &["นิ่ง", "ไล่สี", "เร็ว", "มืด"]));
    let scenes = picked(&film);
    let whys: Vec<SceneWhy> = scenes.iter().map(|s| s.why).collect();
    assert_eq!(whys, ORDER);
    for (scene, begins) in scenes.iter().zip([24.0, 16.0, 8.0]) {
        let inside = scene.from >= begins - 0.05 && scene.to <= begins + 8.05;
        assert!(inside, "{scene:?}");
        assert!((scene.to - scene.from - 4.0).abs() < 1e-3, "{scene:?}");
        assert!(on_frame(scene.from) && on_frame(scene.to), "{scene:?}");
        assert_eq!(scene.note, "", "{scene:?}");
    }
}

/// เรื่องยาวดูเป็นจุด ยังหาฉากเจอ
#[test]
fn a_long_film_is_searched_by_spots() {
    let dir = TempDir::new("lab-scenes-long");
    let order = ["นิ่ง", "มืด", "นิ่ง", "เร็ว", "นิ่ง", "ไล่สี", "นิ่ง"];
    let film = open(&moods(dir.path(), "a.mkv", 24, &order));
    assert!(film.duration() > SHORT);
    let scenes = picked(&film);
    for (scene, begins) in scenes.iter().zip([24.0, 72.0, 120.0]) {
        let middle = f64::midpoint(scene.from, scene.to);
        assert!((begins..begins + 24.0).contains(&middle), "{scene:?}");
    }
    assert_eq!(scenes.len(), 3);
}

/// ตัดช่วงไว้แล้วทุกฉากต้องอยู่ในช่วงนั้น ทั้งเรื่องสั้นและเรื่องที่ดูเป็นจุด · ช่วงสั้นกว่าหนึ่งฉากได้ทั้งช่วง (AUDIT encode ข้อ 50)
#[test]
fn scenes_stay_inside_the_cut() {
    let dir = TempDir::new("lab-scenes-cut");
    let short = open(&moods(dir.path(), "a.mkv", 8, &["นิ่ง", "ไล่สี", "เร็ว", "มืด"]));
    let long = ["มืด", "นิ่ง", "เร็ว", "นิ่ง", "ไล่สี", "นิ่ง", "มืด"];
    let long = open(&moods(dir.path(), "b.mkv", 24, &long));
    for (film, [from, to], count) in [
        (&short, [8.3, 23.7], 3),
        (&short, [9.0, 11.5], 1),
        (&long, [30.2, 159.9], 3),
    ] {
        let scenes = picked_in(film, Some([from, to]));
        assert_eq!(scenes.len(), count, "{from} {scenes:?}");
        for scene in &scenes {
            assert!(
                scene.from >= from - 1e-3 && scene.to <= to + 1e-3,
                "{scene:?}"
            );
            assert!(on_frame(scene.from) && on_frame(scene.to), "{scene:?}");
        }
    }
}

/// ไม่มีฉากมืดหรือเร็วจริงต้องบอก
#[test]
fn a_missing_mood_is_admitted() {
    let dir = TempDir::new("lab-scenes-none");
    let film = open(&moods(dir.path(), "a.mkv", 14, &["นิ่ง"]));
    let scenes = picked(&film);
    assert_eq!(scenes.len(), 3);
    assert!(scenes[0].note.contains("ไม่มีฉากมืด"), "{scenes:?}");
    assert!(scenes[1].note.contains("ไม่มีฉากเคลื่อนไหวเร็ว"), "{scenes:?}");
    let apart = |a: &LabScene, b: &LabScene| a.to <= b.from + 1e-6 || b.to <= a.from + 1e-6;
    assert!(
        apart(&scenes[0], &scenes[1])
            && apart(&scenes[1], &scenes[2])
            && apart(&scenes[0], &scenes[2])
    );
}

/// เรื่องสั้นได้น้อยกว่าสามฉาก สั้นกว่าหนึ่งฉากได้ทั้งเรื่อง จอดำทั้งเรื่องเป็นข้อผิดพลาด
#[test]
fn short_films_give_what_they_have() {
    let dir = TempDir::new("lab-scenes-short");
    let two = picked(&open(&moods(dir.path(), "a.mkv", 9, &["เร็ว"])));
    assert_eq!(two.len(), 2, "{two:?}");
    let one = picked(&open(&moods(dir.path(), "b.mkv", 2, &["เร็ว"])));
    assert_eq!(one.len(), 1);
    assert!(
        one[0].from.abs() < 1e-6 && (one[0].to - 2.0).abs() < 0.05,
        "{one:?}"
    );
    let black = dir.path().join("c.mkv");
    crate::scene::testkit::ffmpeg(
        "-f lavfi -i color=black:s=64x48:r=24:d=6 -c:v libx264",
        &black,
    );
    let kit = tools();
    let tool = Tool {
        dir: &kit,
        stop: &|| false,
        hurry: true,
    };
    let Err(Miss::Broken(why)) = pick(&tool, &open(&black), None) else {
        panic!("จอดำต้องบอกว่าหาไม่ได้");
    };
    assert!(why.contains("ฉากที่จำไว้"), "{why}");
}
