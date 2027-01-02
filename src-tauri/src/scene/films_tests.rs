use std::cell::RefCell;

use super::*;
use crate::scene::edit::{follow, moved};
use crate::scene::testkit::scene;

fn movie(id: &str, path: &str, size: u64) -> Movie {
    Movie {
        id: id.into(),
        path: path.into(),
        size,
        name: file_name(path),
        duration: Some(100.0),
        ..Movie::default()
    }
}

fn parked(id: &str, path: &str) -> Movie {
    Movie {
        id: id.into(),
        path: path.into(),
        ..Movie::default()
    }
}

fn films(movies: &[Movie], parked: &[Movie]) -> Films {
    Films::of(movies, parked, &Settings::default())
}

/// ฉากของไฟล์ขนาด 500
fn of(id: Option<&str>, path: &str) -> Scene {
    let mut s = scene("s", path, 1.0, 2.0);
    s.movie = id.map(String::from);
    s
}

fn answer(away: Away) -> impl Fn(HashSet<PathBuf>) -> HashMap<PathBuf, Away> {
    move |paths| paths.into_iter().map(|p| (p, away)).collect()
}

/// เลขเรื่องที่ต่อได้ ที่อยู่ และไฟล์ที่ไม่แน่ใจ เมื่อไฟล์เดิมไม่อยู่ที่เดิมแล้ว
fn found(films: &Films, s: &Scene) -> (Option<String>, String, Vec<String>) {
    let mut homes = films.homes(std::slice::from_ref(s), &answer(Away::Gone));
    let home = homes.pop().unwrap();
    (home.film.and_then(|f| f.id.clone()), home.path, home.unsure)
}

fn id(id: &str) -> Option<String> {
    Some(id.into())
}

#[test]
fn a_renamed_file_keeps_its_id_and_its_scenes() {
    let shelf = films(&[movie("m1", "D:\\หนัง\\ชื่อใหม่.mkv", 777)], &[]);
    let s = of(Some("m1"), "D:\\หนัง\\ชื่อเดิม.mkv");
    assert_eq!(
        found(&shelf, &s),
        (id("m1"), "D:\\หนัง\\ชื่อใหม่.mkv".into(), vec![])
    );
}

#[test]
fn the_id_wins_over_the_place() {
    // สลับชื่อสองไฟล์กัน ฉากตามไฟล์ไป ไม่ใช่ตามชื่อ
    let shelf = films(
        &[movie("m1", "D:\\b.mkv", 1), movie("m2", "D:\\a.mkv", 2)],
        &[],
    );
    assert_eq!(found(&shelf, &of(Some("m1"), "D:\\a.mkv")).0, id("m1"));
}

#[test]
fn a_folder_taken_off_and_put_back_gets_new_ids() {
    let shelf = films(&[movie("ใหม่", "D:\\หนัง\\A.mkv", 500)], &[]);
    let s = of(Some("เก่า"), "d:/หนัง/a.mkv");
    assert_eq!(found(&shelf, &s).0, id("ใหม่"));
}

#[test]
fn a_moved_file_is_known_by_name_and_size() {
    let shelf = films(&[movie("m9", "E:\\ย้ายมา\\a.MKV", 500)], &[]);
    let s = of(Some("m1"), "D:\\a.mkv");
    assert_eq!(
        found(&shelf, &s),
        (id("m9"), "E:\\ย้ายมา\\a.MKV".into(), vec![])
    );
}

#[test]
fn the_same_name_with_another_size_is_another_film() {
    let shelf = films(&[movie("m9", "E:\\a.mkv", 501)], &[]);
    let s = of(None, "D:\\a.mkv");
    assert_eq!(found(&shelf, &s), (None, "D:\\a.mkv".into(), vec![]));
    // ไม่รู้ขนาดก็เทียบไม่ได้
    let shelf = films(&[movie("m9", "E:\\a.mkv", 0)], &[]);
    let mut s = of(None, "D:\\a.mkv");
    s.file.size = 0;
    assert_eq!(found(&shelf, &s).0, None);
}

#[test]
fn two_files_that_look_the_same_are_not_guessed() {
    let shelf = films(
        &[movie("m1", "E:\\a.mkv", 500), movie("m2", "F:\\a.mkv", 500)],
        &[],
    );
    let s = of(None, "D:\\a.mkv");
    let both = vec!["E:\\a.mkv".to_string(), "F:\\a.mkv".to_string()];
    assert_eq!(found(&shelf, &s), (None, "D:\\a.mkv".into(), both));
}

#[test]
fn a_file_still_in_its_place_is_not_given_to_its_copy() {
    let shelf = films(&[movie("m9", "E:\\a.mkv", 500)], &[]);
    let s = [of(None, "D:\\a.mkv")];
    let at = |away| shelf.homes(&s, &answer(away)).pop().unwrap();
    for away in [Away::No, Away::Slow] {
        assert_eq!(at(away), Home::lost("D:\\a.mkv".into(), vec![]), "{away:?}");
    }
    assert!(at(Away::Drive).film.is_some());
}

#[test]
fn a_film_that_left_the_shelf_is_followed_through_the_parked_list() {
    // เปลี่ยนชื่อในโปรแกรม แล้วเอาโฟลเดอร์ออก แล้วใส่กลับ เลขใหม่ชื่อใหม่ รู้ได้จากที่จำไว้เท่านั้น
    let s = of(Some("m1"), "D:\\ชื่อเดิม.mkv");
    let gone = [parked("m1", "D:\\ชื่อใหม่.mkv")];
    let off = films(&[], &gone);
    assert_eq!(found(&off, &s), (None, "D:\\ชื่อใหม่.mkv".into(), vec![]));
    let back = films(&[movie("m7", "D:\\ชื่อใหม่.mkv", 999)], &gone);
    assert_eq!(found(&back, &s).0, id("m7"));
}

#[test]
fn the_disk_is_asked_only_about_lost_files_and_once() {
    let shelf = films(&[movie("m1", "D:\\a.mkv", 500)], &[]);
    let asked = RefCell::new(vec![]);
    let ask = |paths: HashSet<PathBuf>| {
        asked.borrow_mut().push(paths.clone());
        answer(Away::Gone)(paths)
    };
    shelf.homes(&[of(Some("m1"), "D:\\a.mkv")], &ask);
    assert!(asked.borrow().is_empty());
    let lost = || of(None, "D:\\หาย.mkv");
    shelf.homes(&[of(Some("m1"), "D:\\a.mkv"), lost(), lost()], &ask);
    assert_eq!(
        *asked.borrow(),
        [HashSet::from([PathBuf::from("D:\\หาย.mkv")])]
    );
}

#[test]
fn a_file_opened_from_outside_the_shelf_finds_its_scenes_after_a_move() {
    let shelf = films(&[], &[]).with_guest("E:\\ใหม่\\a.b.mkv", 500);
    let guest = shelf.at("e:\\ใหม่\\A.b.mkv").unwrap();
    assert_eq!((guest.title.as_str(), guest.id.as_ref()), ("a.b", None));
    let s = of(None, "D:\\a.b.mkv");
    assert_eq!(found(&shelf, &s).1, "E:\\ใหม่\\a.b.mkv");
}

#[test]
fn the_film_being_watched_is_the_one_on_the_shelf_or_the_file_itself() {
    let shelf = films(&[movie("m1", "D:\\a.mkv", 500)], &[]).with_guest("E:\\b.mkv", 7);
    let of = |id: Option<&str>, path: &str| shelf.of_file(id, path).map(|f| f.path.as_str());
    assert_eq!(of(Some("m1"), "D:\\a.mkv"), Some("D:\\a.mkv"));
    // เลขเรื่องของก่อนอ่านโฟลเดอร์ใหม่
    assert_eq!(of(Some("เก่า"), "d:/A.mkv"), Some("D:\\a.mkv"));
    assert_eq!(of(None, "E:\\b.mkv"), Some("E:\\b.mkv"));
    assert_eq!(of(None, "E:\\ไม่มี.mkv"), None);
}

#[test]
fn following_remembers_the_new_place_so_the_next_move_works() {
    let mut s = of(Some("m1"), "D:\\a.mkv");
    // ใส่โปสเตอร์แล้วขนาดเปลี่ยน ถ้าไม่จำขนาดใหม่ ย้ายครั้งหน้าจะไม่เจอ
    let shelf = films(&[movie("m2", "D:\\a.mkv", 640)], &[]);
    let homes = shelf.homes(std::slice::from_ref(&s), &answer(Away::Gone));
    follow(&mut s, &homes[0]);
    assert_eq!((s.movie.as_deref(), s.file.size), (Some("m2"), 640));
    let moved = films(&[movie("m3", "E:\\a.mkv", 640)], &[]);
    assert_eq!(found(&moved, &s).0, id("m3"));
}

fn libraries() -> Settings {
    Settings {
        folders: vec!["D:\\หนัง".into(), "D:\\ทั้งคู่".into()],
        adult_folders: vec!["D:/หนัง/ผู้ใหญ่/".into(), "D:\\ทั้งคู่".into()],
        jav_scope_override: [("ย้ายไปผู้ใหญ่", "adult"), ("ย้ายไปปกติ", "regular")]
            .map(|(id, side)| (id.to_string(), side.to_string()))
            .into(),
        ..Settings::default()
    }
}

#[test]
fn each_film_is_on_the_same_side_as_on_the_shelf() {
    let set = libraries();
    let side = |m: &Movie| Films::of(std::slice::from_ref(m), &[], &set).list[0].adult;
    for (id, path, adult) in [
        ("1", "D:\\หนัง\\a.mkv", false),
        ("2", "d:\\หนัง\\ผู้ใหญ่\\a.mkv", true),
        ("3", "D:\\หนัง\\ผู้ใหญ่ๆ\\a.mkv", false),
        ("4", "D:\\ทั้งคู่\\a.mkv", true),
        ("5", "F:\\ที่อื่น\\a.mkv", false),
        ("ย้ายไปผู้ใหญ่", "D:\\หนัง\\a.mkv", true),
        ("ย้ายไปปกติ", "D:\\หนัง\\ผู้ใหญ่\\a.mkv", false),
    ] {
        assert_eq!(side(&movie(id, path, 1)), adult, "{path}");
    }
    let mut made = movie("6", "F:\\แปลงแล้ว\\a.mkv", 1);
    made.encode =
        serde_json::from_str(r#"{ "id": "e", "again": 1, "line": "", "adult": true }"#).unwrap();
    assert!(side(&made));
    let mut rooted = movie("7", "F:\\a.mkv", 1);
    rooted.root = "D:\\หนัง\\ผู้ใหญ่".into();
    assert!(side(&rooted));
}

#[test]
fn an_adult_scene_stays_adult_when_its_film_leaves_the_shelf() {
    let mut s = of(Some("m1"), "D:\\a.mkv");
    s.adult = true;
    let shelf = films(&[], &[]).with_guest("D:\\a.mkv", 500);
    let homes = shelf.homes(std::slice::from_ref(&s), &answer(Away::No));
    follow(&mut s, &homes[0]);
    assert!(s.adult);
    // ไฟล์ในโฟลเดอร์ผู้ใหญ่ที่ยังไม่ได้อ่านโฟลเดอร์
    let fresh = Films::of(&[], &[], &libraries()).with_guest("D:\\หนัง\\ผู้ใหญ่\\b.mkv", 1);
    assert!(fresh.at("D:\\หนัง\\ผู้ใหญ่\\b.mkv").unwrap().adult);
}

/// 🔴 ห่อ MP4 เป็น MKV คลังยังจำเลขเรื่องเดิมคู่กับที่อยู่เดิมจนกว่าจะอ่านโฟลเดอร์รอบใหม่ ฉากต้องไม่โดนเขียนที่อยู่เดิมกลับ (AUDIT encode ข้อ 2)
#[test]
fn a_wrapped_film_keeps_its_scenes_before_and_after_the_next_scan() {
    let (old, new) = ("D:\\หนัง\\ก.mp4", "D:\\หนัง\\ก.mkv");
    let mut all = vec![of(Some("m1"), old)];
    moved(
        &mut all,
        &[(old.into(), new.into())],
        |_| "m9".into(),
        |_| Some(77),
    );
    let here = answer(Away::No);
    let before = films(&[movie("m1", old, 500)], &[]);
    let scenes = all.clone();
    follow(&mut all[0], &before.homes(&scenes, &here)[0]);
    assert_eq!(all[0].file.path, new);
    let after = films(&[movie("m9", new, 640)], &[parked("m1", old)]);
    let scenes = all.clone();
    follow(&mut all[0], &after.homes(&scenes, &here)[0]);
    assert_eq!((all[0].movie.clone(), all[0].file.size), (id("m9"), 640));
}

/// ลบหนังบนไดรฟ์ exFAT แล้วใส่เรื่องใหม่ได้เลขเดิม ฉากของเรื่องเก่าไม่ไปเกาะเรื่องใหม่ (BUGS ข้อ 1526)
#[test]
fn a_reused_file_number_is_not_the_same_film() {
    let movie = |path: &str, size| Movie {
        id: "เลข".into(),
        path: path.into(),
        size,
        ..Movie::default()
    };
    let gone = |places: HashSet<PathBuf>| places.into_iter().map(|p| (p, Away::Gone)).collect();
    let old = Sought {
        movie: Some("เลข"),
        path: "E:\\หนัง\\เก่า.mkv",
        size: 10,
        duration: 60.0,
    };
    let home = |now: Movie| {
        let films = Films::of(&[now], &[], &Settings::default());
        films.find(&[Sought { ..old }], &gone)[0].film.is_some()
    };
    assert!(!home(movie("E:\\หนัง\\ใหม่.mkv", 20)));
    assert!(home(movie("E:\\หนัง\\เปลี่ยนชื่อ.mkv", 10)), "เปลี่ยนชื่อ ขนาดเดิม");
    let long = Movie {
        duration: Some(60.2),
        ..movie("E:\\หนัง\\ใหม่.mkv", 20)
    };
    assert!(home(long), "ใส่ปกแล้วเปลี่ยนชื่อ ความยาวเดิม");
    assert!(home(movie("E:\\อื่น\\เก่า.mkv", 20)), "ใส่ปกแล้วขนาดเปลี่ยน ชื่อเดิม");
}
