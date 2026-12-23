use super::*;
use crate::scene::films::Film;
use crate::scene::testkit::{cover, scene};

fn film(id: Option<&str>, path: &str) -> Film {
    Film {
        id: id.map(String::from),
        path: path.into(),
        size: 640,
        duration: 90.0,
        title: "ชื่อใหม่".into(),
        adult: true,
        missing: false,
    }
}

fn at(id: &str, made: i64, from: f64) -> Scene {
    Scene {
        made,
        ..scene(id, "D:\\เดิม.mkv", from, from + 1.0)
    }
}

fn picked(of: &Of, mut pairs: Vec<(Scene, Home)>) -> Vec<String> {
    of.pick(&mut pairs);
    pairs.into_iter().map(|(scene, _)| scene.id).collect()
}

#[test]
fn one_film_goes_by_its_own_time_and_every_film_goes_newest_first() {
    let (one, other, guest) = (
        film(Some("m1"), "D:\\a.mkv"),
        film(Some("m2"), "D:\\b.mkv"),
        film(None, "D:\\c.mkv"),
    );
    let pairs = || {
        vec![
            (at("a2", 1, 50.0), Home::at(&one)),
            (at("a1", 4, 10.0), Home::at(&one)),
            (at("b", 3, 5.0), Home::at(&other)),
            (at("c", 2, 5.0), Home::at(&guest)),
            (at("หาย", 5, 1.0), Home::lost("D:\\หาย.mkv".into(), vec![])),
        ]
    };
    let of = |movie: Option<&str>, path: Option<&str>| Of {
        movie: movie.map(String::from),
        path: path.map(String::from),
    };
    assert_eq!(
        picked(&of(None, None), pairs()),
        ["หาย", "a1", "b", "c", "a2"]
    );
    assert_eq!(picked(&of(Some("m1"), None), pairs()), ["a1", "a2"]);
    assert_eq!(
        picked(&of(Some("m1"), Some("d:/A.mkv")), pairs()),
        ["a1", "a2"]
    );
    assert_eq!(picked(&of(None, Some("D:\\C.mkv")), pairs()), ["c"]);
    assert_eq!(picked(&of(None, Some("D:\\หาย.mkv")), pairs()), ["หาย"]);
    assert!(picked(&of(Some("ไม่มี"), None), pairs()).is_empty());
}

#[test]
fn the_page_sees_where_the_film_is_now_and_a_full_picture_path() {
    let covers = Path::new("C:\\ข้อมูล\\scene-covers");
    let mut kept = at("a", 1, 10.0);
    (kept.movie, kept.cover) = (Some("เก่า".into()), Some(cover(10.5, true)));
    let shelf = film(Some("m1"), "E:\\ย้าย.mkv");
    let seen = view(kept.clone(), Home::at(&shelf), true, covers);
    assert_eq!(seen.scene.movie.as_deref(), Some("m1"));
    assert_eq!(seen.scene.file.path, "E:\\ย้าย.mkv");
    assert_eq!(
        (seen.scene.file.size, seen.scene.adult, seen.here),
        (640, true, true)
    );
    // ชื่อเรื่องตอนจำ ไม่เปลี่ยนตาม
    assert_eq!(seen.scene.title, "ดาวเหนือ");
    assert_eq!(
        seen.scene.cover.unwrap().path,
        "C:\\ข้อมูล\\scene-covers\\s-1.jpg"
    );

    // ไม่อยู่บนชั้นไม่มีเลขเรื่อง ไม่ว่าจะยังมีไฟล์หรือไม่
    let guest = film(None, "D:\\เดิม.mkv");
    let lost = Home::lost(
        "D:\\เดิม.mkv".into(),
        vec!["E:\\1.mkv".into(), "E:\\2.mkv".into()],
    );
    for home in [Home::at(&guest), lost] {
        let unsure = home.unsure.len();
        let seen = view(kept.clone(), home, false, covers);
        assert_eq!((seen.scene.movie, seen.unsure.len()), (None, unsure));
    }
}
