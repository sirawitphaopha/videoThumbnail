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
    assert_eq!(again.all().unwrap().len(), 1);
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
    assert_eq!(keep.all().unwrap().len(), 900);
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
