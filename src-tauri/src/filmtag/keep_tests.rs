use std::fs;
use std::path::Path;
use std::time::Instant;

use serde_json::json;

use super::*;
use crate::app::testkit::TempDir;

fn film(id: &str) -> Film {
    Film {
        id: Some(id.into()),
        path: format!("D:\\หนัง\\{id}.mkv"),
        size: 500,
        duration: 7200.0,
        title: id.into(),
        adult: true,
        missing: false,
    }
}

/// n ช่วง ช่วงละหนึ่งนาที
fn body(n: u32) -> Body {
    let span = |i: u32| {
        json!({ "id": format!("s{i}"), "kind": "pose", "name": "Cowgirl/Leaning Cowgirl",
                "from": i * 60, "to": i * 60 + 50, "frames": [i * 1440, i * 1440 + 1199],
                "liked": false, "cast": [] })
    };
    let spans: Vec<_> = (0..n).map(span).collect();
    serde_json::from_value(json!({ "spans": spans, "pins": [], "cuts": null, "done": false }))
        .unwrap()
}

fn files(dir: &Path) -> Vec<(String, Vec<u8>)> {
    let read = fs::read_dir(dir).into_iter().flatten().flatten();
    let mut files: Vec<_> = read
        .map(|e| {
            (
                e.file_name().to_string_lossy().to_string(),
                fs::read(e.path()).unwrap(),
            )
        })
        .collect();
    files.sort();
    files
}

fn spans(keep: &Keep, id: &str) -> usize {
    keep.open(&film(id)).unwrap().book.spans.len()
}

#[test]
fn opening_writes_nothing_and_saving_survives_a_restart() {
    let dir = TempDir::new("filmtag-keep");
    let keep = Keep::new(dir.path().join("scene-tags"));
    assert_eq!(keep.open(&film("a")).unwrap().book.rev, 0);
    assert!(
        !keep.save(&film("a"), 0, body(0)).unwrap().1,
        "ว่างไม่เขียนไฟล์"
    );
    assert!(!dir.path().join("scene-tags").exists());
    let (book, changed) = keep.save(&film("a"), 0, body(3)).unwrap();
    assert!(changed && book.rev == 1);
    let again = Keep::new(dir.path().join("scene-tags"));
    assert_eq!(spans(&again, "a"), 3);
    assert_eq!(again.all().unwrap().books.len(), 1);
}

#[test]
fn an_old_page_cannot_overwrite_a_newer_save() {
    let dir = TempDir::new("filmtag-stale");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(3)).unwrap();
    assert_eq!(keep.save(&film("a"), 0, body(1)).unwrap_err(), STALE);
    assert_eq!(spans(&keep, "a"), 3);
    // ของเหมือนเดิมไม่เขียน เลขไม่เพิ่ม
    let before = files(dir.path());
    let (book, changed) = keep.save(&film("a"), 1, body(3)).unwrap();
    assert!(!changed && book.rev == 1);
    assert_eq!(files(dir.path()), before);
    // ลบจนว่างต้องบันทึก ไม่งั้นเปิดใหม่ของที่ลบกลับมา
    assert!(keep.save(&film("a"), 1, body(0)).unwrap().1);
    assert_eq!(spans(&Keep::new(dir.path().into()), "a"), 0);
}

#[test]
fn a_refused_body_changes_nothing() {
    let dir = TempDir::new("filmtag-refuse");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(2)).unwrap();
    let before = files(dir.path());
    let mut short = film("a");
    short.duration = 30.0;
    assert!(keep.save(&short, 1, body(2)).is_err());
    assert_eq!(files(dir.path()), before);
    assert_eq!(spans(&keep, "a"), 2);
}

#[test]
fn both_files_broken_not_a_byte_is_touched() {
    let dir = TempDir::new("filmtag-broken");
    let keep = Keep::new(dir.path().into());
    let key = keep.save(&film("a"), 0, body(2)).unwrap().0.key;
    keep.save(&film("b"), 0, body(4)).unwrap();
    let file = dir.path().join(format!("{key}.json"));
    fs::write(&file, "{ เสีย").unwrap();
    fs::write(dir.path().join(format!("{key}.json.bak")), "เสียด้วย").unwrap();
    let before = files(dir.path());
    let keep = Keep::new(dir.path().into());
    assert!(keep.open(&film("a")).unwrap().broken.is_some());
    assert!(keep.save(&film("a"), 0, body(1)).is_err());
    assert_eq!(files(dir.path()), before);
    // เรื่องอื่นไม่โดนไปด้วย
    assert_eq!(spans(&keep, "b"), 4);
    // ไฟล์กลับมาอ่านได้ ใช้ต่อได้โดยไม่ต้องเปิดโปรแกรมใหม่
    let good = json!({ "key": key, "files": [{ "path": "D:\\หนัง\\a.mkv", "movie": "a" }], "spans": [], "rev": 7 });
    fs::write(&file, good.to_string()).unwrap();
    let opened = keep.open(&film("a")).unwrap();
    assert!(opened.broken.is_none() && opened.book.rev == 7);
}

#[test]
fn main_file_broken_uses_the_backup_and_keeps_the_wreck() {
    let dir = TempDir::new("filmtag-backup");
    let keep = Keep::new(dir.path().into());
    let key = keep.save(&film("a"), 0, body(2)).unwrap().0.key;
    keep.save(&film("a"), 1, body(3)).unwrap();
    fs::write(dir.path().join(format!("{key}.json")), "ไฟดับ").unwrap();
    let keep = Keep::new(dir.path().into());
    // ไฟล์สำรองเก่ากว่าหนึ่งรุ่น
    assert_eq!(spans(&keep, "a"), 2);
    keep.save(&film("a"), 1, body(5)).unwrap();
    assert!(files(dir.path()).iter().any(|(name, bytes)| {
        name.contains("broken-") && bytes == "ไฟดับ".as_bytes()
    }));
    assert_eq!(spans(&Keep::new(dir.path().into()), "a"), 5);
}

#[test]
fn a_moved_film_keeps_its_tags_after_a_restart() {
    let dir = TempDir::new("filmtag-moved");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(2)).unwrap();
    let to = "E:\\ใหม่\\z.mkv".to_string();
    let pairs = [("D:\\หนัง\\a.mkv".to_string(), to.clone())];
    assert!(keep.moved(&pairs, |_| "z".into()).unwrap());
    assert!(!keep.moved(&pairs, |_| "z".into()).unwrap());
    let mut now = film("z");
    now.path = to;
    now.size = 999;
    let again = Keep::new(dir.path().into());
    assert_eq!(again.open(&now).unwrap().book.spans.len(), 2);
}

/// เกณฑ์ของแผน ขั้น 2 · เผื่อเครื่องแน่นสี่เท่า
#[test]
fn nine_hundred_films_open_and_save_quickly() {
    let dir = TempDir::new("filmtag-many");
    let keep = Keep::new(dir.path().into());
    for n in 0..900 {
        keep.save(&film(&format!("เรื่อง{n}")), 0, body(25)).unwrap();
    }
    let keep = Keep::new(dir.path().into());
    let started = Instant::now();
    assert_eq!(keep.all().unwrap().books.len(), 900);
    let read = started.elapsed();
    let started = Instant::now();
    for rev in 1..11 {
        keep.save(&film("เรื่อง450"), rev, body(25 - rev as u32))
            .unwrap();
    }
    let saved = started.elapsed() / 10;
    println!("อ่าน 900 เรื่อง {read:?} แก้หนึ่งช่วง {saved:?}");
    assert!(read.as_millis() < 2000, "{read:?}");
    assert!(saved.as_millis() < 200, "{saved:?}");
}

fn on_shelf(id: &str, path: &str, size: u64, duration: f64) -> Movie {
    Movie {
        id: id.into(),
        path: path.into(),
        size,
        duration: Some(duration),
        ..Movie::default()
    }
}

/// เก็บไฟล์เก่าไว้อีกชื่อ วางรุ่นใหม่ที่ยาวไม่เท่ากันในชื่อเดิม ติดแท็กรุ่นใหม่ · แท็กของไฟล์เก่าต้องอยู่ครบหลังเปิดโปรแกรมใหม่ (BUGS ข้อ 1525)
#[test]
fn tags_stay_with_the_old_file_when_a_new_one_takes_its_name() {
    let dir = TempDir::new("filmtag-successor");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(3)).unwrap();
    let was = film("a").path;
    let old = Film {
        path: "D:\\หนัง\\a เก่า.mkv".into(),
        ..film("a")
    };
    let new = Film {
        path: was.clone(),
        size: 900,
        duration: 5000.0,
        ..film("b")
    };
    // ใส่ปกไปแล้วขนาดเปลี่ยน ความยาวเท่าเดิมก็ยังรู้ว่าเป็นไฟล์เดิม
    let shelf = [
        on_shelf("a", &old.path, 777, 7200.0),
        on_shelf("b", &was, 900, 5000.0),
    ];
    assert!(keep.settled(&shelf).unwrap());
    assert!(!keep.settled(&shelf).unwrap(), "ไม่เปลี่ยนแล้วไม่เขียนซ้ำ");
    let fresh = keep.open(&new).unwrap().book;
    assert!(fresh.spans.is_empty(), "รุ่นใหม่ไม่ได้แท็กของรุ่นเก่า");
    keep.save(&new, 0, body(1)).unwrap();
    let again = Keep::new(dir.path().into());
    assert_eq!(again.open(&old).unwrap().book.spans.len(), 3);
    assert_eq!(again.open(&new).unwrap().book.spans.len(), 1);
}

/// คลังยังไม่ทันอ่านโฟลเดอร์ใหม่ บันทึกจากไฟล์ใหม่ก่อน ไฟล์เก่าก็ยังเปิดเจอแท็ก
#[test]
fn saving_from_the_new_file_first_still_leaves_the_old_one_its_tags() {
    let dir = TempDir::new("filmtag-hurry");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(3)).unwrap();
    let new = Film {
        path: film("a").path,
        size: 900,
        ..film("b")
    };
    keep.save(&new, 1, body(4)).unwrap();
    let old = Film {
        path: "D:\\หนัง\\a เก่า.mkv".into(),
        ..film("a")
    };
    assert_eq!(keep.open(&old).unwrap().book.spans.len(), 4);
}

/// ไดรฟ์ที่ใช้เลขไฟล์ซ้ำ ไฟล์อื่นได้เลขเดียวกัน ไม่ถือว่าไฟล์เดิมเปลี่ยนชื่อ · เรื่องที่ไดรฟ์ถอดอยู่ไม่ขยับ
#[test]
fn a_reused_number_is_not_a_rename() {
    let dir = TempDir::new("filmtag-reused");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(1)).unwrap();
    assert!(
        !keep
            .settled(&[on_shelf("a", "E:\\อื่น.mkv", 1, 60.0)])
            .unwrap()
    );
    let away = Movie {
        missing: true,
        ..on_shelf("a", "E:\\ที่ใหม่.mkv", 500, 7200.0)
    };
    assert!(!keep.settled(&[away]).unwrap());
}

/// เล่มของเรื่องที่ห่อไฟล์ใหม่แล้วอ่านไม่ได้ ไม่ขึ้นว่ายังไม่เคยติด และไม่ขวางเรื่องอื่น (BUGS ข้อ 1526)
#[test]
fn a_torn_book_is_recognised_after_the_film_got_a_new_number() {
    let dir = TempDir::new("filmtag-torn");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(2)).unwrap();
    let mut wrapped = film("a");
    wrapped.id = Some("เลขใหม่".into());
    keep.save(&wrapped, 1, body(3)).unwrap();
    let (name, good) = files(dir.path())
        .into_iter()
        .find(|f| f.0.ends_with(".json"))
        .unwrap();
    for (name, _) in files(dir.path()) {
        fs::write(dir.path().join(name), &good[..good.len() - 9]).unwrap();
    }
    let keep = Keep::new(dir.path().into());
    assert!(keep.open(&wrapped).unwrap().broken.is_some());
    assert!(keep.save(&wrapped, 0, body(1)).is_err());
    assert!(keep.all().unwrap().lost.unwrap().contains("1 เรื่อง"));
    assert!(keep.open(&film("b")).unwrap().broken.is_none());
    keep.save(&film("b"), 0, body(1)).unwrap();
    fs::write(dir.path().join(name), &good).unwrap();
    assert_eq!(keep.open(&wrapped).unwrap().book.spans.len(), 3);
    assert!(keep.all().unwrap().lost.is_none());
}

/// ชื่อเล่มชนกับเล่มของเรื่องอื่นที่เคยอยู่ที่นี่ ยังติดแท็กเรื่องใหม่ได้ ของเรื่องเก่าไม่ถูกแตะ (BUGS ข้อ 1526)
#[test]
fn a_new_film_in_an_old_place_gets_its_own_book() {
    let dir = TempDir::new("filmtag-clash");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(2)).unwrap();
    let went = Film {
        id: Some("ย้ายแล้ว".into()),
        path: "E:\\ที่ใหม่\\a.mkv".into(),
        ..film("a")
    };
    let pairs = [(film("a").path, went.path.clone())];
    assert!(keep.moved(&pairs, |_| "ย้ายแล้ว".into()).unwrap());
    let newcomer = Film {
        size: 900,
        duration: 3000.0,
        ..film("a")
    };
    assert_eq!(keep.open(&newcomer).unwrap().book.rev, 0);
    keep.save(&newcomer, 0, body(1)).unwrap();
    let again = Keep::new(dir.path().into());
    assert_eq!(again.open(&newcomer).unwrap().book.spans.len(), 1);
    assert_eq!(again.open(&went).unwrap().book.spans.len(), 2);
}

/// ใช้ฉบับสำรองที่เก่ากว่า ต้องบอก
#[test]
fn an_older_copy_in_use_is_told() {
    let dir = TempDir::new("filmtag-aged");
    let keep = Keep::new(dir.path().into());
    keep.save(&film("a"), 0, body(1)).unwrap();
    keep.save(&film("a"), 1, body(2)).unwrap();
    assert!(keep.open(&film("a")).unwrap().aged.is_none());
    for (name, _) in files(dir.path()).iter().filter(|f| f.0.ends_with(".json")) {
        fs::write(dir.path().join(name), "{ครึ่ง").unwrap();
    }
    let opened = Keep::new(dir.path().into()).open(&film("a")).unwrap();
    assert_eq!(opened.book.spans.len(), 1);
    assert!(opened.aged.unwrap().contains("สำรอง"));
}

/// เล่มหนึ่งเขียนไม่ได้ เล่มอื่นยังตามหนังไป แล้วบอกเหตุ · เล่มไหนถูกทำก่อนเลือกไม่ได้ จึงให้ติดทีละเล่มจนครบ (AUDIT รอบ 3 ข้อ 98 · BUGS ข้อ 1532)
#[test]
fn one_stuck_book_does_not_hold_the_others_back() {
    const ALL: [&str; 4] = ["a", "b", "c", "d"];
    for stuck in ALL {
        let dir = TempDir::new("filmtag-stuck");
        let keep = Keep::new(dir.path().into());
        keep.save(&film(stuck), 0, body(2)).unwrap();
        let held = files(dir.path())[0].0.replace(".json", ".json.tmp");
        let others = ALL.into_iter().filter(|id| *id != stuck);
        for id in others.clone() {
            keep.save(&film(id), 0, body(3)).unwrap();
        }
        // ชื่อไฟล์ชั่วคราวของเล่มนี้ถูกโฟลเดอร์จองไว้ จึงเขียนไม่ได้
        fs::create_dir(dir.path().join(held)).unwrap();
        let to = |id: &str| format!("E:\\ใหม่\\{id}.mkv");
        let pairs = ALL.map(|id| (film(id).path, to(id)));
        keep.moved(&pairs, |path| format!("ใหม่ {path}"))
            .unwrap_err();
        let again = Keep::new(dir.path().into());
        for id in others {
            let mut now = film(id);
            (now.id, now.path, now.size) = (Some(format!("ใหม่ {}", to(id))), to(id), 999);
            assert_eq!(
                again.open(&now).unwrap().book.spans.len(),
                3,
                "{stuck} {id}"
            );
        }
    }
}
