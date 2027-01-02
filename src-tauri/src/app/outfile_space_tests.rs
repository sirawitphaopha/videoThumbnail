//! ที่ว่างในไดรฟ์ต้องตอบได้จริง ไม่ใช่ว่างไม่จำกัด (BUGS ข้อ 1534)
use super::*;

/// โฟลเดอร์ที่ยังไม่ได้สร้างกับโฟลเดอร์ที่ลึกเกิน 260 ตัว
#[test]
fn free_space_is_known_for_new_and_deep_folders() {
    let dir = crate::app::testkit::TempDir::new("free-space");
    assert!(free_at(dir.path()).is_some_and(|b| b > 0 && b < u64::MAX));
    assert_eq!(free_at(&dir.path().join("ยังไม่มี")), None);
    let fresh = dir.path().join("ยังไม่มี").join("ลึก");
    assert!(fresh.ancestors().find_map(free_at).is_some());
    let deep = (0..8).fold(dir.path().to_path_buf(), |d, _| d.join("ก".repeat(60)));
    std::fs::create_dir_all(&deep).unwrap();
    assert!(free_at(&deep).is_some(), "{}", deep.display());
}
