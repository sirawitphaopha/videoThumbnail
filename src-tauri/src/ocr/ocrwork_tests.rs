use super::*;
use crate::app::testkit::TempDir;

const WORK: &str = r#"{"rows":[{"n":1,"text":"สวัสดี"}]}"#;

fn put(t: &TempDir, name: &str, body: &[u8]) -> String {
    let file = t.path().join(name);
    std::fs::write(&file, body).unwrap();
    file.to_string_lossy().to_string()
}

#[test]
fn work_comes_back_for_its_own_file_with_its_track_first() {
    let t = TempDir::new("ocr-work");
    let (dir, film) = (t.path().join("work"), put(&t, "หนัง.mkv", b"one"));
    assert!(load(&dir, &film, 3).is_empty());
    save(&dir, &film, 3, WORK).unwrap();
    save(&dir, &film, 4, "4").unwrap();
    assert_eq!(load(&dir, &film, 3), [WORK, "4"]);
    assert_eq!(load(&dir, &film, 4), ["4", WORK]);
    assert!(load(&dir, &put(&t, "อื่น.mkv", b"one"), 3).is_empty());
}

/// ใส่ปกขนาดกับเวลาเปลี่ยน · เปลี่ยนชื่อเองใน Explorer เลขไฟล์เดิม · งานต้องอยู่ (BUGS ข้อ 1525)
#[test]
fn a_new_cover_or_a_new_name_does_not_lose_the_work() {
    let t = TempDir::new("ocr-work-cover");
    let (dir, film) = (t.path().join("work"), put(&t, "หนัง.mkv", b"one"));
    save(&dir, &film, 3, WORK).unwrap();
    put(&t, "หนัง.mkv", b"one with a cover");
    assert_eq!(load(&dir, &film, 3), [WORK]);
    let renamed = t.path().join("ชื่อใหม่.mkv").to_string_lossy().to_string();
    std::fs::rename(&film, &renamed).unwrap();
    assert_eq!(load(&dir, &renamed, 3), [WORK]);
}

/// โปรแกรมห่อใหม่ไปอีกที่ (เลขไฟล์ใหม่) และสองไฟล์สลับชื่อกัน งานตามไฟล์ของตัวเอง ไม่เหลือซาก
#[test]
fn work_follows_files_the_program_moved() {
    let t = TempDir::new("ocr-work-moved");
    let dir = t.path().join("work");
    let (a, b) = (put(&t, "ก.mkv", b"a"), put(&t, "ข.mkv", b"b"));
    save(&dir, &a, 3, "1").unwrap();
    save(&dir, &b, 3, "2").unwrap();
    std::fs::remove_file(&a).unwrap();
    std::fs::remove_file(&b).unwrap();
    let (a2, b2) = (put(&t, "ข.mkv", b"a again"), put(&t, "ก.mkv", b"b again"));
    let ends = [(a.clone(), a2.clone()), (b.clone(), b2.clone())];
    assert_eq!(moved(&dir, &ends).unwrap(), 2);
    assert_eq!(
        (load(&dir, &a2, 3), load(&dir, &b2, 3)),
        (vec!["1".to_string()], vec!["2".to_string()])
    );
    std::fs::remove_file(&a2).unwrap();
    let far = put(&t, "ไกล.mkv", b"a far");
    assert_eq!(moved(&dir, &[(a2.clone(), far.clone())]).unwrap(), 1);
    assert_eq!(load(&dir, &far, 3), ["1"]);
    assert_eq!(files(&dir).len(), 2, "ที่เดิมไม่เหลือซาก");
    assert_eq!(moved(&dir, &[(a2, far)]).unwrap(), 0);
}

/// งานที่เก็บไว้ด้วยรุ่น 0.14.9 ยังทำต่อได้ แล้วเก็บแบบใหม่แทน
#[test]
fn work_kept_by_the_previous_version_still_opens() {
    let t = TempDir::new("ocr-work-0149");
    let (dir, film) = (t.path().join("work"), put(&t, "หนัง.mkv", b"one"));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(old_slot(&dir, &film, 3).unwrap(), WORK).unwrap();
    assert_eq!(load(&dir, &film, 3), [WORK]);
    save(&dir, &film, 3, "7").unwrap();
    assert_eq!(load(&dir, &film, 3), ["7"]);
}

#[test]
fn a_broken_file_is_no_work_and_old_work_is_dropped() {
    let t = TempDir::new("ocr-work-old");
    let dir = t.path().join("work");
    let sub = |n: usize| put(&t, &format!("{n}.sup"), n.to_string().as_bytes());
    for n in 0..KEEP + 3 {
        save(&dir, &sub(n), 0, &n.to_string()).unwrap();
    }
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), KEEP);
    let last = sub(KEEP + 2);
    let file = slot(&dir, &last, 0);
    let half = std::fs::read_to_string(&file)
        .unwrap()
        .replace("32", "{half");
    std::fs::write(&file, half).unwrap();
    assert!(load(&dir, &last, 0).is_empty());
}

/// ไฟดับตอนเขียน ไฟล์หลักว่างหรือหายไป ยังได้งานของรอบก่อน (BUGS ข้อ 1526)
#[test]
fn power_loss_falls_back_to_the_previous_save() {
    let t = TempDir::new("ocr-work-power");
    let (dir, film) = (t.path().join("work"), put(&t, "หนัง.mkv", b"one"));
    save(&dir, &film, 3, "1").unwrap();
    save(&dir, &film, 3, "2").unwrap();
    assert_eq!(load(&dir, &film, 3), ["2"]);
    let main = slot(&dir, &film, 3);
    std::fs::write(&main, [0u8; 64]).unwrap();
    assert_eq!(load(&dir, &film, 3), ["1"]);
    std::fs::remove_file(&main).unwrap();
    assert_eq!(load(&dir, &film, 3), ["1"]);
    save(&dir, &film, 3, "3").unwrap();
    assert_eq!(load(&dir, &film, 3), ["3"]);
}
