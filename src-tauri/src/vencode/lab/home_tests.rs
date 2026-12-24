use super::*;
use crate::app::testkit::TempDir;

fn street(dir: &TempDir) -> Street {
    Street {
        films: dir.path().join("tmp").join("lab"),
        pictures: dir.path().join("previews").join("lab"),
    }
}

/// เลขงานที่พยายามพาออกนอกโฟลเดอร์ ลบแล้วของข้างนอกยังอยู่ครบ
#[test]
fn an_id_never_leads_outside() {
    let dir = TempDir::new("lab-home");
    let outside = dir.path().join("หนังของผู้ใช้.mkv");
    std::fs::write(&outside, b"film").unwrap();
    let street = street(&dir);
    for id in ["..", "../..", "..\\..", "C:\\", "a/../../..", ""] {
        let home = street.open(id).unwrap();
        let inside = home.films.strip_prefix(&street.films).unwrap();
        assert!(!inside.to_string_lossy().contains(".."), "{inside:?}");
        assert_eq!(inside.components().count(), 1, "{id} ต้องมีโฟลเดอร์ของตัวเอง");
        street.clear(id);
        assert!(outside.is_file(), "{id}");
    }
    let odd = Home {
        films: "x".into(),
        pictures: "y".into(),
    };
    let film = odd.film(1, "..\\1:1", 0);
    assert_eq!(film, Path::new("x").join("1-___1_1-0.mkv"));
}

/// ปิดห้องลบเฉพาะงานนั้น งานใหม่ลบของงานก่อน และลืมว่าไฟล์นั้นมาจากไหน
#[test]
fn closing_a_room_forgets_its_files() {
    let dir = TempDir::new("lab-close");
    let street = street(&dir);
    let home = street.open("lab-1").unwrap();
    let film = home.film(0, "18", 2);
    std::fs::write(&film, b"film").unwrap();
    std::fs::write(home.pictures().join("a.png"), b"png").unwrap();
    home.remember(TrialFile {
        path: film.clone(),
        src: "D:\\หนัง\\ก.mkv".into(),
        from: 612.0,
        label: "crf 18".into(),
    });
    let known = || trials().into_iter().find(|o| o.path == film);
    let origin = known().unwrap();
    assert_eq!((origin.from, origin.label.as_str()), (612.0, "crf 18"));
    street.clear("lab-9");
    assert!(film.is_file(), "คนละงาน");
    street.clear("lab-1");
    assert!(!film.exists() && !home.pictures().exists());
    assert_eq!(known(), None);
    let again = street.open("lab-1").unwrap();
    std::fs::write(again.film(0, "18", 0), b"film").unwrap();
    street.open("lab-2").unwrap();
    assert!(!again.films.exists());
}
