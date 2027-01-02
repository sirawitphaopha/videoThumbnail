use serde_json::json;

use super::*;
use crate::app::testkit::TempDir;
use crate::compare::{CompareFile, Kind};

fn store(dir: &TempDir) -> Store {
    Store::new(dir.path().join("compares.json"))
}

fn set(name: &str) -> CompareSet {
    CompareSet {
        name: name.into(),
        base: "D:\\หนัง\\ก.mkv".into(),
        files: vec![CompareFile {
            path: "D:\\หนัง\\ก.mkv".into(),
            kind: Kind::Original,
            sure: Sure::Known,
            ..CompareFile::default()
        }],
        frames: vec![48.0, 100.5],
        ..CompareSet::default()
    }
}

#[test]
fn sets_come_back_as_saved() {
    let dir = TempDir::new("cmp-store");
    let store = store(&dir);
    assert!(store.sets().unwrap().is_empty());
    let first = store.save(set("หนึ่ง"), 1000).unwrap();
    let second = store.save(set("สอง"), 1000).unwrap();
    assert_eq!((first.id.as_str(), first.made), ("c1000", 1000));
    assert_ne!(first.id, second.id, "บันทึกพร้อมกันเลขต้องไม่ซ้ำ");
    assert_eq!(store.sets().unwrap(), [second.clone(), first.clone()]);
    // บันทึกทับชุดเดิม ลำดับกับวันที่ทำไม่เปลี่ยน
    let renamed = CompareSet {
        name: "ใหม่".into(),
        ..first
    };
    assert_eq!(store.save(renamed.clone(), 9000).unwrap(), renamed);
    assert_eq!(store.sets().unwrap(), [second.clone(), renamed]);
    assert_eq!(store.remove(&second.id).unwrap(), Some(second.clone()));
    assert_eq!(store.remove(&second.id).unwrap(), None);
    assert_eq!(store.sets().unwrap().len(), 1);
    // เลิกทำ ชุดที่เอาออกมีเลขอยู่แล้ว
    assert_eq!(store.save(second.clone(), 9000).unwrap(), second);
    assert!(store.save(CompareSet::default(), 1).is_err());
}

/// 🔴 ไฟล์เสียทั้งไฟล์หลักและไฟล์สำรอง ห้ามเขียนทับแม้ไบต์เดียว
#[test]
fn broken_file_is_never_overwritten() {
    let dir = TempDir::new("cmp-broken");
    let store = store(&dir);
    let backup = store.file.with_extension("json.bak");
    std::fs::write(&store.file, "{ เสีย").unwrap();
    std::fs::write(&backup, "เสียด้วย").unwrap();
    assert!(store.sets().unwrap_err().contains("compares.json"));
    assert!(store.save(set("ใหม่"), 1).is_err());
    assert!(store.remove("c1").is_err());
    assert!(
        store
            .link(["1-1", "2-2"], ["a", "b"], 1.0, Sure::Manual)
            .is_err()
    );
    assert_eq!(store.linked("1-1", "2-2"), None);
    assert_eq!(std::fs::read_to_string(&store.file).unwrap(), "{ เสีย");
    assert_eq!(std::fs::read_to_string(&backup).unwrap(), "เสียด้วย");
}

#[test]
fn pairs_work_from_both_sides() {
    let dir = TempDir::new("cmp-pairs");
    let store = store(&dir);
    store
        .link(["1-1", "2-2"], ["a", "b"], 1.5, Sure::Matched)
        .unwrap();
    assert_eq!(store.linked("1-1", "2-2"), Some((1.5, Sure::Matched)));
    assert_eq!(store.linked("2-2", "1-1"), Some((-1.5, Sure::Matched)));
    assert_eq!(store.linked("1-1", "2-3"), None, "ไฟล์เปลี่ยนแล้วหาใหม่");
    // จำใหม่จากอีกฝั่ง ของเก่าต้องไม่ค้าง
    store
        .link(["2-2", "1-1"], ["b", "a"], -2.0, Sure::Manual)
        .unwrap();
    assert_eq!(store.linked("1-1", "2-2"), Some((2.0, Sure::Manual)));
    let book: Book = jsonfile::load(&store.file).unwrap().data;
    assert_eq!(book.pairs.len(), 1);
}

#[test]
fn old_pairs_leave_first() {
    let dir = TempDir::new("cmp-many");
    let store = store(&dir);
    let pair = |n: usize| json!({ "base": "0-0", "file": format!("{n}-1"), "offset": n, "sure": "manual" });
    let pairs: Vec<Value> = (0..PAIRS).map(pair).collect();
    let book = json!({ "sets": [], "pairs": pairs, "ของรุ่นหน้า": { "ก": 1 } });
    std::fs::write(&store.file, book.to_string()).unwrap();
    store
        .link(["0-0", "ใหม่-1"], ["", ""], 5.0, Sure::Manual)
        .unwrap();
    assert_eq!(store.linked("0-0", "0-1"), None);
    assert_eq!(store.linked("0-0", "1-1"), Some((1.0, Sure::Manual)));
    assert_eq!(store.linked("0-0", "ใหม่-1"), Some((5.0, Sure::Manual)));
    let kept: Value = serde_json::from_slice(&std::fs::read(&store.file).unwrap()).unwrap();
    assert_eq!(kept["ของรุ่นหน้า"], json!({ "ก": 1 }), "ช่องของรุ่นใหม่กว่าไม่หาย");
}

#[test]
fn print_follows_the_content_not_the_name() {
    let dir = TempDir::new("cmp-print");
    let (a, b) = (dir.path().join("ก.mkv"), dir.path().join("ข.mkv"));
    std::fs::write(&a, "หนัง").unwrap();
    let print = print_of(&a).unwrap();
    std::fs::rename(&a, &b).unwrap();
    assert_eq!(print_of(&b), Some(print.clone()));
    assert_eq!(print_of(&a), None);
    std::fs::write(&b, "หนังใหม่").unwrap();
    assert_ne!(print_of(&b), Some(print));
}

/// ชื่อช่องต้องตรงกับ src/lib/api/compare.ts
#[test]
fn set_json_matches_the_screen() {
    let made = serde_json::to_value(set("ก")).unwrap();
    assert_eq!(
        made,
        json!({
            "id": "", "name": "ก", "made": 0, "base": "D:\\หนัง\\ก.mkv",
            "files": [{
                "path": "D:\\หนัง\\ก.mkv", "label": "", "kind": "original", "offset": 0.0, "sure": "known",
                "facts": { "codec": "", "width": 0, "height": 0, "fps": 0.0, "bits": 0, "hdr": "", "kbps": 0, "size": 0, "line": "" },
            }],
            "frames": [48.0, 100.5],
        })
    );
    assert_eq!(
        serde_json::from_value::<CompareSet>(made).unwrap(),
        set("ก")
    );
}

/// เปลี่ยนชื่อหนังหรือใส่ปกจากในโปรแกรม ชุดที่บันทึกกับระยะที่เลื่อนเองต้องตามไป (BUGS ข้อ 1526)
#[test]
fn sets_and_offsets_follow_the_file() {
    let dir = TempDir::new("cmp-follow");
    let store = store(&dir);
    let (a, b, moved) = (
        dir.path().join("ก.mkv"),
        dir.path().join("ข.mkv"),
        dir.path().join("ก ใหม่.mkv"),
    );
    std::fs::write(&a, b"1").unwrap();
    std::fs::write(&b, b"22").unwrap();
    let text = |p: &Path| p.to_string_lossy().into_owned();
    let mut saved = set("ชุด");
    (saved.base, saved.files[0].path) = (text(&a), text(&a));
    store.save(saved, 1).unwrap();
    let prints = |a: &Path| [a, b.as_path()].map(|p| print_of(p).unwrap());
    let old = prints(&a);
    let places = [text(&a), text(&b)];
    store
        .link(
            [&old[0], &old[1]],
            [&places[0], &places[1]],
            2.5,
            Sure::Manual,
        )
        .unwrap();
    std::fs::rename(&a, &moved).unwrap();
    store
        .followed(&[(text(&a).to_uppercase(), text(&moved))])
        .unwrap();
    let now = &store.sets().unwrap()[0];
    assert_eq!(
        (&now.base, &now.files[0].path),
        (&text(&moved), &text(&moved))
    );
    // ใส่ปก ขนาดไฟล์เปลี่ยน
    std::fs::write(&moved, b"1 with a cover").unwrap();
    let fresh = prints(&moved);
    assert_eq!(store.linked(&fresh[0], &fresh[1]), None);
    store.followed(&[(text(&moved), text(&moved))]).unwrap();
    assert_eq!(
        store.linked(&fresh[0], &fresh[1]),
        Some((2.5, Sure::Manual))
    );
    // ไฟล์ที่ไม่เกี่ยว ไม่เขียนสมุดใหม่
    let before = std::fs::read(&store.file).unwrap();
    store.followed(&[("D:\\อื่น.mkv".into(), text(&b))]).unwrap();
    assert_eq!(std::fs::read(&store.file).unwrap(), before);
}
