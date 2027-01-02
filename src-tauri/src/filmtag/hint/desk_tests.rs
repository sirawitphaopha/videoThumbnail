use super::*;
use crate::app::testkit::TempDir;

/// หนังในคิวถูกห่อใหม่ ของที่ AI ทำค้างต้องไปอยู่กับคีย์ใหม่ เดิมค้างในเครื่องตลอด (BUGS ข้อ 1534)
#[test]
fn half_done_work_moves_to_the_new_key() {
    let dir = TempDir::new("hint-work");
    let piece = |key: &str| dir.path().join(key).join("ชิ้น.json");
    std::fs::create_dir_all(dir.path().join("เก่า")).unwrap();
    std::fs::write(piece("เก่า"), "ผล").unwrap();
    follow_work(dir.path(), "เก่า", "ใหม่");
    assert!(!dir.path().join("เก่า").exists());
    assert_eq!(std::fs::read_to_string(piece("ใหม่")).unwrap(), "ผล");
    // คีย์เดิมหรือไม่มีของค้าง ไม่ทำอะไร
    follow_work(dir.path(), "ใหม่", "ใหม่");
    follow_work(dir.path(), "ไม่มี", "อื่น");
    assert!(piece("ใหม่").is_file() && !dir.path().join("อื่น").exists());
}
