use super::*;
use crate::app::testkit::TempDir;

const SONG: Option<[f64; 2]> = Some([60.0, 150.0]);
fn song(by: By) -> Option<Song> {
    Some(Song { span: SONG, by })
}
/// ไฟล์ไม่เปลี่ยนหรือไม่มีใครตั้งเอง ไม่ต้องอ่านความยาวหนัง
fn unheard() -> Option<Vec<String>> {
    panic!("ไม่ต้องฟังเสียงก็รู้")
}
fn unasked() -> Option<f64> {
    panic!("ไม่ควรถามความยาวหนัง")
}
fn kept(stamp: &str, op: Option<Song>, ed: Option<Song>) -> Kept {
    Kept {
        stamp: stamp.into(),
        op,
        ed,
        among: 3,
        long: 0.0,
        voice: vec![],
    }
}

#[test]
fn each_folder_remembers_its_own_episodes() {
    let dir = TempDir::new("intro-keep");
    let shelf = Shelf(dir.path().join("intro"));
    let (one, two) = (Path::new("D:\\ก\\01.mkv"), Path::new("D:\\ก\\02.mkv"));
    let mine = kept("a", song(By::Sound), song(By::Hand));
    shelf.put(one, mine.clone()).unwrap();
    shelf.put(two, kept("b", None, song(By::Chapter))).unwrap();
    shelf
        .put(Path::new("D:\\ข\\01.mkv"), kept("c", None, None))
        .unwrap();
    // Windows ไม่แยกตัวใหญ่ตัวเล็ก
    assert_eq!(
        shelf
            .get(Path::new("d:\\ก\\01.MKV"), "a", unasked, unheard)
            .unwrap(),
        mine
    );
    let files = std::fs::read_dir(&shelf.0).unwrap().flatten();
    let books = files.filter(|e| e.path().extension().is_some_and(|x| x == "json"));
    assert_eq!(books.count(), 2, "โฟลเดอร์ละไฟล์");
    // ไฟล์หนังเปลี่ยนแล้ว ที่จำไว้ใช้ไม่ได้
    let fresh = shelf.get(one, "z", unasked, unheard).unwrap();
    assert_eq!(
        (fresh.op, fresh.ed, fresh.stamp.as_str()),
        (None, None, "z")
    );
}

#[test]
fn a_new_way_of_searching_keeps_what_people_set() {
    let dir = TempDir::new("intro-old");
    let shelf = Shelf(dir.path().to_path_buf());
    let film = Path::new("D:\\ก\\01.mkv");
    shelf
        .put(film, kept("a", song(By::Sound), song(By::Hand)))
        .unwrap();
    let file = std::fs::read_dir(dir.path())
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let old = std::fs::read_to_string(&file)
        .unwrap()
        .replace(&format!("\"version\": {VERSION}"), "\"version\": 0");
    std::fs::write(&file, old).unwrap();
    let now = shelf.get(film, "a", unasked, unheard).unwrap();
    assert_eq!((now.op, now.ed), (None, song(By::Hand)));
}

#[test]
fn a_broken_file_is_put_aside_not_lost() {
    let dir = TempDir::new("intro-broken");
    let shelf = Shelf(dir.path().to_path_buf());
    let film = Path::new("D:\\ก\\01.mkv");
    shelf.put(film, kept("a", None, song(By::Hand))).unwrap();
    let file = std::fs::read_dir(dir.path())
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    std::fs::write(&file, b"{broken").unwrap();
    shelf.put(film, kept("a", None, None)).unwrap();
    let files = std::fs::read_dir(dir.path()).unwrap().flatten();
    let aside = files.filter(|e| std::fs::read(e.path()).is_ok_and(|b| b == b"{broken"));
    assert_eq!(aside.count(), 1, "ของที่คนตั้งไว้ยังอยู่ให้กู้");
}

#[test]
fn an_episode_without_a_song_is_searched_again_only_when_there_is_more_to_compare() {
    let none = |by| Some(Song { span: None, by });
    let found = kept("a", song(By::Sound), none(By::Sound));
    assert!(!found.wants(3));
    assert!(found.wants(4), "มีตอนใหม่เข้ามา");
    assert!(
        !kept("a", none(By::Hand), song(By::Sound)).wants(9),
        "คนบอกแล้วว่าไม่มี"
    );
    assert!(kept("a", None, song(By::Sound)).wants(0));
}

/// เปลี่ยนชื่อไฟล์ เนื้อเดิม ที่จำไว้ตามไปครบ · ห่อใหม่เนื้อเปลี่ยน ตามไปเฉพาะที่คนตั้งเอง
#[test]
fn songs_follow_a_file_the_program_moved() {
    let dir = TempDir::new("intro-follow");
    let shelf = Shelf(dir.path().to_path_buf());
    let at = |name: &str| PathBuf::from(format!("D:\\ก\\{name}"));
    let both = |stamp: &str| kept(stamp, song(By::Sound), song(By::Hand));
    shelf.put(&at("1.mkv"), both("1|10|a")).unwrap();
    shelf.put(&at("2.mp4"), both("2|20|b")).unwrap();
    let stamp = |film: &Path| match film.file_name().unwrap().to_str().unwrap() {
        "หนึ่ง.mkv" => "หนึ่ง|10|a".to_string(),
        _ => "ใหม่|25|c".to_string(),
    };
    let pairs = [
        (at("1.mkv"), at("หนึ่ง.mkv")),
        (at("2.mp4"), at("2.mkv")),
        (at("ไม่เคยจำ.mkv"), at("3.mkv")),
    ];
    shelf.follow(&pairs, stamp).unwrap();
    let renamed = shelf
        .get(&at("หนึ่ง.mkv"), "หนึ่ง|10|a", unasked, unheard)
        .unwrap();
    assert_eq!((renamed.op, renamed.ed), (song(By::Sound), song(By::Hand)));
    let wrapped = shelf
        .get(&at("2.mkv"), "ใหม่|25|c", unasked, unheard)
        .unwrap();
    assert_eq!((wrapped.op, wrapped.ed), (None, song(By::Hand)));
    let never = shelf
        .get(&at("3.mkv"), "ใหม่|25|c", unasked, unheard)
        .unwrap();
    assert_eq!((never.op, never.ed), (None, None));
}

/// สลับชื่อสองตอนที่ใส่เลขตอนผิด เพลงต้องไม่สลับตาม
#[test]
fn two_episodes_that_swap_names_keep_their_own_songs() {
    let dir = TempDir::new("intro-swap");
    let shelf = Shelf(dir.path().to_path_buf());
    let (one, two) = (PathBuf::from("D:\\ก\\1.mkv"), PathBuf::from("D:\\ก\\2.mkv"));
    shelf
        .put(&one, kept("1|10|a", song(By::Hand), None))
        .unwrap();
    shelf
        .put(&two, kept("2|20|b", None, song(By::Hand)))
        .unwrap();
    let stamp = |film: &Path| if film == one { "1|20|b" } else { "2|10|a" }.to_string();
    let pairs = [(one.clone(), two.clone()), (two.clone(), one.clone())];
    shelf.follow(&pairs, stamp).unwrap();
    assert_eq!(
        shelf.get(&two, "2|10|a", unasked, unheard).unwrap().op,
        song(By::Hand)
    );
    assert_eq!(
        shelf.get(&one, "1|20|b", unasked, unheard).unwrap().ed,
        song(By::Hand)
    );
}

/// โปรแกรมอื่นฝังปกหรือแก้ป้าย ขนาดกับเวลาเปลี่ยน หนังยาวเท่าเดิม ที่คนตั้งเองอยู่ครบ ที่หาเองหาใหม่ (AUDIT encode ข้อ 54)
#[test]
fn what_people_set_survives_a_new_cover_from_another_program() {
    let dir = TempDir::new("intro-edited");
    let shelf = Shelf(dir.path().to_path_buf());
    let film = Path::new("D:\\ก\\01.mkv");
    let mine = Kept {
        long: 1420.5,
        ..kept("a", song(By::Sound), song(By::Hand))
    };
    shelf.put(film, mine).unwrap();
    let now = shelf.get(film, "b", || Some(1420.52), unheard).unwrap();
    assert_eq!((now.op, now.ed), (None, song(By::Hand)));
    assert_eq!(now.stamp, "b");
    let other = shelf.get(film, "b", || Some(1390.0), unheard).unwrap();
    assert_eq!((other.op, other.ed), (None, None), "คนละตอนที่ชื่อเดียวกัน");
}

#[test]
fn an_unreadable_length_is_not_another_film() {
    let dir = TempDir::new("intro-unreadable");
    let shelf = Shelf(dir.path().to_path_buf());
    let film = Path::new("D:\\ก\\01.mkv");
    let mine = Kept {
        long: 1420.5,
        ..kept("a", None, song(By::Hand))
    };
    shelf.put(film, mine).unwrap();
    assert!(shelf.get(film, "b", || None, unheard).is_err());
    let back = shelf.get(film, "a", unasked, unheard).unwrap();
    assert_eq!(back.ed, song(By::Hand));
}

/// ไฟล์ของโฟลเดอร์หนึ่งเสีย ใช้ฉบับสำรอง ไม่มีฉบับสำรองก็ยังตั้งใหม่ได้ ของเสียยังอยู่ให้แกะ (BUGS ข้อ 1526)
#[test]
fn a_broken_folder_file_does_not_lock_the_folder() {
    let dir = TempDir::new("intro-broken");
    let shelf = Shelf(dir.path().to_path_buf());
    let (one, two) = (Path::new("D:\\ก\\01.mkv"), Path::new("D:\\ก\\02.mkv"));
    let mine = kept("a", song(By::Hand), None);
    shelf.put(one, mine.clone()).unwrap();
    shelf.put(two, mine.clone()).unwrap();
    let (file, ..) = shelf.file(one).unwrap();
    std::fs::write(&file, "{ครึ่ง").unwrap();
    assert_eq!(
        shelf.get(one, "a", unasked, unheard).unwrap(),
        mine,
        "จากฉบับสำรอง"
    );
    std::fs::write(file.with_extension("json.bak"), "{ครึ่ง").unwrap();
    shelf.put(two, mine.clone()).unwrap();
    assert_eq!(shelf.get(two, "a", unasked, unheard).unwrap(), mine);
    let names = std::fs::read_dir(dir.path()).unwrap().flatten();
    assert!(
        names
            .map(|e| e.file_name())
            .any(|n| n.to_string_lossy().contains("broken-"))
    );
}

/// สลับชื่อสองตอนที่ยาวเท่ากันนอกโปรแกรม ช่วงที่ตั้งเองต้องไม่ไปติดอีกตอน · ฝังปกแล้วเสียงเดิมยังอยู่ · อ่านเสียงไม่ได้ไม่ทิ้ง (AUDIT รอบ 3 ข้อ 93 · BUGS ข้อ 1533)
#[test]
fn songs_do_not_stick_to_another_episode_of_the_same_length() {
    let dir = TempDir::new("intro-swapped");
    let shelf = Shelf(dir.path().to_path_buf());
    let film = Path::new("D:\\ก\\01.mkv");
    let codes = |who: &str| (0..20).map(|n| format!("{who}{n}")).collect::<Vec<_>>();
    let mine = Kept {
        long: 1420.5,
        voice: codes("หนึ่ง"),
        ..kept("a", song(By::Hand), None)
    };
    shelf.put(film, mine).unwrap();
    let long = || Some(1420.5);
    let other = shelf.get(film, "b", long, || Some(codes("สอง"))).unwrap();
    assert_eq!(other.op, None, "คนละตอน");
    let own = shelf.get(film, "b", long, || Some(codes("หนึ่ง"))).unwrap();
    assert_eq!((own.op, own.stamp.as_str()), (song(By::Hand), "b"));
    assert!(
        shelf.get(film, "b", long, || None).is_err(),
        "อ่านไม่ได้ไม่ใช่คนละตอน"
    );
    assert_eq!(
        shelf.get(film, "a", unasked, unheard).unwrap().op,
        song(By::Hand)
    );
}
