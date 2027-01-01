//! ไฟล์ถูกโปรแกรมอื่นจับอยู่ ต้องไม่ถูกมองว่าไม่มีหรือเสีย (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::{TempDir, hold_shut};

#[test]
fn waits_for_a_file_that_is_let_go_soon() {
    let t = TempDir::new("held-soon");
    let file = t.path().join("a.json");
    std::fs::write(&file, "[1,2]").unwrap();
    let grip = hold_shut(&file);
    let free = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(300));
        drop(grip);
    });
    assert_eq!(json::<Vec<u8>>(&file).good(), Some(vec![1, 2]));
    free.join().unwrap();
}

#[test]
fn held_gone_and_broken_are_three_different_answers() {
    let t = TempDir::new("held-kinds");
    let file = t.path().join("a.json");
    assert!(matches!(json::<Vec<u8>>(&file), Kept::Gone));
    std::fs::write(&file, "[1,").unwrap();
    assert!(matches!(json::<Vec<u8>>(&file), Kept::Broken(_)));
    let _grip = hold_shut(&file);
    assert!(matches!(json::<Vec<u8>>(&file), Kept::Unread(_)));
}

#[test]
fn an_unread_file_is_copied_once_before_the_first_write() {
    let t = TempDir::new("held-aside");
    let file = t.path().join("library.json");
    std::fs::write(&file, "ของใหม่").unwrap();
    let unseen = Unseen::new(true);
    {
        let _grip = hold_shut(&file);
        assert!(unseen.set_aside(&file).unwrap_err().contains("ยังไม่บันทึกทับ"));
    }
    unseen.set_aside(&file).unwrap();
    std::fs::write(&file, "ของเก่าที่เขียนทับ").unwrap();
    unseen.set_aside(&file).unwrap();
    let kept: Vec<String> = std::fs::read_dir(t.path())
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p != &file)
        .map(|p| std::fs::read_to_string(p).unwrap())
        .collect();
    assert_eq!(kept, ["ของใหม่"]);
}
