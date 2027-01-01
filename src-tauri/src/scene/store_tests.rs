use std::fs;
use std::sync::Arc;

use super::*;
use crate::app::testkit::TempDir;
use crate::scene::testkit::scene;

fn ids(scenes: &Scenes) -> Vec<String> {
    let ids = |all: &[Scene]| all.iter().map(|s| s.id.clone()).collect();
    scenes.read(ids).unwrap()
}

fn put(scenes: &Scenes, id: &str) -> Result<Edited<()>, String> {
    scenes.edit(|all| {
        all.push(scene(id, "D:\\a.mkv", 1.0, 2.0));
        Ok(())
    })
}

/// ทุกไฟล์ในโฟลเดอร์ ชื่อกับเนื้อ
fn files(dir: &Path) -> Vec<(String, Vec<u8>)> {
    let entries = fs::read_dir(dir).unwrap().flatten();
    let mut files: Vec<_> = entries
        .map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            (name, fs::read(e.path()).unwrap())
        })
        .collect();
    files.sort();
    files
}

#[test]
fn scenes_are_there_after_reopening() {
    let dir = TempDir::new("scene-store");
    let file = dir.path().join("scenes.json");
    let scenes = Scenes::new(file.clone());
    assert!(ids(&scenes).is_empty());
    assert!(put(&scenes, "a").unwrap().changed);
    put(&scenes, "b").unwrap();
    assert_eq!(ids(&Scenes::new(file)), ["a", "b"]);
}

#[test]
fn nothing_changed_nothing_written() {
    let dir = TempDir::new("scene-same");
    let scenes = Scenes::new(dir.path().join("scenes.json"));
    put(&scenes, "a").unwrap();
    let before = files(dir.path());
    assert!(!scenes.edit(|_| Ok(())).unwrap().changed);
    assert!(
        scenes
            .edit(|all| {
                all.clear();
                Err::<(), _>("ทำไม่ได้".to_string())
            })
            .is_err()
    );
    assert_eq!(ids(&scenes), ["a"]);
    assert_eq!(files(dir.path()), before);
}

#[test]
fn both_files_broken_not_a_byte_is_touched() {
    let dir = TempDir::new("scene-broken");
    // ไฟล์ที่ไม่มีรายการฉากก็ไม่ใช่ไฟล์ของเรา
    for main in ["{ \"scenes\": [ {", "{}", "[]", ""] {
        fs::write(dir.path().join("scenes.json"), main).unwrap();
        fs::write(dir.path().join("scenes.json.bak"), "เสีย").unwrap();
        let before = files(dir.path());
        let scenes = Scenes::new(dir.path().join("scenes.json"));
        let why = scenes.read(<[Scene]>::len).unwrap_err();
        assert!(why.contains("scenes.json"), "{why}");
        assert!(put(&scenes, "a").is_err());
        assert!(!scenes.sound());
        assert_eq!(files(dir.path()), before, "{main}");
    }
}

#[test]
fn a_file_that_becomes_readable_is_used_without_restarting() {
    let dir = TempDir::new("scene-again");
    let file = dir.path().join("scenes.json");
    put(&Scenes::new(file.clone()), "a").unwrap();
    let good = fs::read(&file).unwrap();
    fs::write(&file, "ครึ่งไฟ").unwrap();
    let scenes = Scenes::new(file.clone());
    assert!(scenes.read(<[Scene]>::len).is_err());
    fs::write(&file, good).unwrap();
    put(&scenes, "b").unwrap();
    assert_eq!(ids(&Scenes::new(file)), ["a", "b"]);
}

#[test]
fn the_backup_saves_the_day_and_the_broken_file_is_kept_aside() {
    let dir = TempDir::new("scene-bak");
    let file = dir.path().join("scenes.json");
    let scenes = Scenes::new(file.clone());
    put(&scenes, "a").unwrap();
    put(&scenes, "b").unwrap();
    let backup = fs::read(dir.path().join("scenes.json.bak")).unwrap();
    fs::write(&file, "ไฟดับกลางทาง").unwrap();

    let scenes = Scenes::new(file.clone());
    assert_eq!(ids(&scenes), ["a"]);
    assert!(!scenes.sound());
    put(&scenes, "c").unwrap();
    assert!(scenes.sound());
    // ไฟล์เสียไม่ทับไฟล์สำรองที่ดี และยังอยู่ให้แกะวันหลัง
    assert_eq!(
        fs::read(dir.path().join("scenes.json.bak")).unwrap(),
        backup
    );
    let kept = files(dir.path());
    let aside = kept
        .iter()
        .find(|(name, _)| name.starts_with("scenes.broken-"));
    assert_eq!(aside.unwrap().1, "ไฟดับกลางทาง".as_bytes());
    assert_eq!(ids(&Scenes::new(file)), ["a", "c"]);
}

#[test]
fn the_book_keeps_what_a_newer_version_wrote() {
    let dir = TempDir::new("scene-new");
    let file = dir.path().join("scenes.json");
    fs::write(
        &file,
        r#"{ "version": 3, "scenes": [], "folders": ["ชอบ"] }"#,
    )
    .unwrap();
    put(&Scenes::new(file.clone()), "a").unwrap();
    let read: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    assert_eq!(read["version"], 3);
    assert_eq!(read["folders"][0], "ชอบ");
}

#[test]
fn a_failed_write_leaves_memory_as_it_was() {
    let dir = TempDir::new("scene-full");
    let scenes = Scenes::new(dir.path().join("scenes.json"));
    put(&scenes, "a").unwrap();
    // เขียนไฟล์ชั่วคราวไม่ได้ เหมือนไดรฟ์เต็ม
    fs::create_dir(dir.path().join("scenes.json.tmp")).unwrap();
    assert!(put(&scenes, "b").is_err());
    assert_eq!(ids(&scenes), ["a"]);
}

#[test]
fn a_crash_while_editing_stops_later_writes_but_not_reads() {
    let dir = TempDir::new("scene-poison");
    let scenes = Arc::new(Scenes::new(dir.path().join("scenes.json")));
    put(&scenes, "a").unwrap();
    let crashing = scenes.clone();
    let crash = std::thread::spawn(move || {
        crashing.edit(|_| -> Result<(), String> { panic!("ล้ม") })
    });
    assert!(crash.join().is_err());
    assert_eq!(ids(&scenes), ["a"]);
    assert!(put(&scenes, "b").is_err());
}

/// รายการเล่นต่อกันอยู่ไฟล์เดียวกับฉาก แก้อย่างหนึ่งอีกอย่างไม่หาย
#[test]
fn lists_live_beside_the_scenes() {
    let dir = TempDir::new("scene-lists");
    let file = dir.path().join("scenes.json");
    let scenes = Scenes::new(file.clone());
    put(&scenes, "a").unwrap();
    let before = files(dir.path());
    assert!(scenes.lists().unwrap().is_empty());
    let list = SceneList {
        name: "ท่าเรือ".into(),
        scenes: vec!["a".into()],
        ..SceneList::default()
    };
    let saved = scenes.edit_lists(|all| crate::scene::lists::save(all, list, 7));
    assert!(saved.unwrap().changed);
    assert_ne!(files(dir.path()), before);
    put(&scenes, "b").unwrap();
    let again = Scenes::new(file);
    assert_eq!(ids(&again), ["a", "b"]);
    assert_eq!(again.lists().unwrap()[0].name, "ท่าเรือ");
}

/// กู้จากฉบับสำรองต้องบอกบนจอ ไฟล์ดีไม่บอก (BUGS ข้อ 1526)
#[test]
fn an_older_copy_in_use_is_told() {
    let dir = TempDir::new("scene-aged");
    let file = dir.path().join("scenes.json");
    let scenes = Scenes::new(file.clone());
    put(&scenes, "a").unwrap();
    put(&scenes, "b").unwrap();
    assert_eq!(scenes.aged(), None);
    fs::write(&file, "ไฟดับกลางทาง").unwrap();
    let scenes = Scenes::new(file.clone());
    assert_eq!(ids(&scenes), ["a"]);
    put(&scenes, "c").unwrap();
    assert!(scenes.aged().unwrap().contains("สำรอง"), "บันทึกแล้วก็ยังต้องรู้");
}
