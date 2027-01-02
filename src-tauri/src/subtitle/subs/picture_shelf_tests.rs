//! เทสของ picture_shelf.rs เพดานของภาพซับที่ถอดไว้ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 46)
use super::*;
use crate::app::testkit::TempDir;
use std::time::Duration;

/// ชุดภาพหนึ่งชุด เปิดล่าสุดเมื่อกี่วันก่อน
fn set(work: &Path, name: &str, bytes: usize, days: u64) -> PathBuf {
    let dir = work.join(name);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("c000001.png"), vec![0; bytes]).unwrap();
    std::fs::write(dir.join(INDEX), "").unwrap();
    let at = SystemTime::now() - Duration::from_hours(24 * days);
    let index = std::fs::OpenOptions::new()
        .write(true)
        .open(dir.join(INDEX))
        .unwrap();
    index.set_modified(at).unwrap();
    dir
}

#[test]
fn the_longest_unopened_set_goes_first() {
    let t = TempDir::new("subimg-room");
    let new = set(t.path(), "subimg-v3-new", 400, 0);
    let mid = set(t.path(), "subimg-v3-mid", 400, 3);
    let old = set(t.path(), "subimg-v3-old", 400, 9);
    assert_eq!(sweep_to(t.path(), 900), 1);
    assert!(new.exists() && mid.exists() && !old.exists());
    // เปิดชุดกลางอีกครั้ง ชุดที่ใหม่กว่าเดิมกลายเป็นชุดที่ไม่ได้เปิดนานสุด
    std::thread::sleep(Duration::from_millis(30));
    touch(&mid.join(INDEX));
    assert_eq!(sweep_to(t.path(), 500), 1);
    assert!(mid.exists() && !new.exists());
}

#[test]
fn older_kinds_and_half_made_sets_go_and_other_things_stay() {
    let t = TempDir::new("subimg-kinds");
    let now = set(t.path(), "subimg-v3-a", 10, 1);
    let v2 = set(t.path(), "subimg-v2-a", 10, 0);
    let v1 = set(t.path(), "subimg-a", 10, 0);
    let half = set(t.path(), "subimg-v3-half", 10, 0);
    std::fs::remove_file(half.join(INDEX)).unwrap();
    let other = set(t.path(), "waves", 10, 99);
    std::fs::write(t.path().join("subimg-note.txt"), "x").unwrap();
    assert_eq!(sweep(t.path()), 3);
    assert!(now.exists() && other.exists() && t.path().join("subimg-note.txt").exists());
    assert!(!v2.exists() && !v1.exists() && !half.exists());
}
