use super::*;
use crate::app::testkit::TempDir;

const SONG: Option<[f64; 2]> = Some([60.0, 150.0]);
fn song(by: By) -> Option<Song> {
    Some(Song { span: SONG, by })
}
fn kept(stamp: &str, op: Option<Song>, ed: Option<Song>) -> Kept {
    Kept {
        stamp: stamp.into(),
        op,
        ed,
        among: 3,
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
    assert_eq!(shelf.get(Path::new("d:\\ก\\01.MKV"), "a").unwrap(), mine);
    assert_eq!(
        std::fs::read_dir(&shelf.0).unwrap().count(),
        2,
        "โฟลเดอร์ละไฟล์"
    );
    // ไฟล์หนังเปลี่ยนแล้ว ที่จำไว้ใช้ไม่ได้
    let fresh = shelf.get(one, "z").unwrap();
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
        .replace("\"version\": 1", "\"version\": 0");
    std::fs::write(&file, old).unwrap();
    let now = shelf.get(film, "a").unwrap();
    assert_eq!((now.op, now.ed), (None, song(By::Hand)));
}

#[test]
fn a_broken_file_is_not_treated_as_empty() {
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
    assert!(shelf.get(film, "a").is_err());
    assert!(shelf.put(film, kept("a", None, None)).is_err());
    assert_eq!(
        std::fs::read(&file).unwrap(),
        b"{broken",
        "ห้ามเขียนทับของที่คนตั้งไว้"
    );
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
