use super::*;
use crate::app::testkit::TempDir;

#[test]
fn work_comes_back_only_for_the_same_file_and_track() {
    let t = TempDir::new("ocr-work");
    let sub = t.path().join("ซับ.sup");
    std::fs::write(&sub, b"one").unwrap();
    let (dir, path) = (t.path().join("work"), sub.to_string_lossy().to_string());
    assert_eq!(load(&dir, &path, 3), None);
    let work = r#"{"rows":[{"n":1,"text":"สวัสดี"}]}"#;
    save(&dir, &path, 3, work).unwrap();
    assert_eq!(load(&dir, &path, 3), Some(work.to_string()));
    assert_eq!(load(&dir, &path, 4), None, "คนละแทร็ก");
    std::fs::write(&sub, b"changed").unwrap();
    assert_eq!(load(&dir, &path, 3), None, "ไฟล์เปลี่ยนแล้ว");
}

#[test]
fn a_broken_file_is_no_work_and_old_work_is_dropped() {
    let t = TempDir::new("ocr-work-old");
    let dir = t.path().join("work");
    let sub = |n: usize| {
        let p = t.path().join(format!("{n}.sup"));
        std::fs::write(&p, n.to_string()).unwrap();
        p.to_string_lossy().to_string()
    };
    for n in 0..KEEP + 3 {
        save(&dir, &sub(n), 0, &n.to_string()).unwrap();
    }
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), KEEP);
    let last = sub(KEEP + 2);
    std::fs::write(slot(&dir, &last, 0).unwrap(), b"{half").unwrap();
    assert_eq!(load(&dir, &last, 0), None);
}
