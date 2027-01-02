//! เทสของ preview_kept.rs (BUGS ข้อ 1534)
use super::*;

/// เก็บชุดที่เพิ่งทำไว้เสมอ ลบเก่าสุดก่อน ไม่แตะของชื่ออื่น
#[test]
fn only_the_latest_sets_stay() {
    let t = crate::app::testkit::TempDir::new("kept");
    let at = |name: &str| t.path().join(name);
    for (n, name) in ["a-1.sup", "a-2.sup", "a-3.sup", "b-1.sup"]
        .iter()
        .enumerate()
    {
        let file = std::fs::File::create(at(name)).unwrap();
        let when = std::time::UNIX_EPOCH + Duration::from_secs(1000 + n as u64);
        file.set_modified(when).unwrap();
    }
    std::fs::create_dir(at("a-0")).unwrap();
    keep_latest(t.path(), "a-", &at("a-1.sup"), 3);
    let left = ["a-0", "a-1.sup", "a-2.sup", "a-3.sup", "b-1.sup"].map(|n| at(n).exists());
    assert_eq!(left, [true, true, false, true, true]);
    keep_latest(t.path(), "a-", &at("a-1.sup"), 1);
    let left = ["a-0", "a-1.sup", "a-3.sup", "b-1.sup"].map(|n| at(n).exists());
    assert_eq!(left, [false, true, false, true]);
}

/// ชื่อของที่เก็บไว้จากรุ่นก่อนต้องยังหาเจอ
#[test]
fn names_stay_the_same_as_before() {
    assert_eq!(short_hash(""), "cbf29ce484222325");
    assert_eq!(short_hash("a"), "af63dc4c8601ec8c");
}
