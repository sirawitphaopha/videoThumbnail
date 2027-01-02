use super::*;

/// คัดลอกไม่จบต้องไม่เหลือไฟล์ที่คนถัดไปหยิบไปใช้ (AUDIT รอบ 2 ข้อ 40 · BUGS ข้อ 1532)
#[test]
fn a_failed_copy_leaves_nothing_to_reuse() {
    let dir = crate::app::testkit::TempDir::new("imgconv-keep");
    let (from, keep) = (dir.path().join("a.sup"), dir.path().join("keep.sup"));
    std::fs::write(&from, b"PG whole").unwrap();
    // ชื่อปลายทางถูกโฟลเดอร์จองไว้ ล้มหลังคัดลอกเนื้อแล้ว
    std::fs::create_dir(&keep).unwrap();
    std::fs::write(keep.join("x"), b"").unwrap();
    keep_copy(&from, &keep).unwrap_err();
    assert!(keep.is_dir() && !dir.path().join("keep.sup.part").exists());
    std::fs::remove_dir_all(&keep).unwrap();
    keep_copy(&from, &keep).unwrap();
    assert_eq!(std::fs::read(&keep).unwrap(), b"PG whole");
}
