//! เทสที่ตั้งแคชภาพเต็ม (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::TempDir;

/// โฟลเดอร์ชื่อ grab ที่เป็นของผู้ใช้ต้องไม่กลายเป็นแคช ตัวกวาดลบของข้างในถาวร
#[test]
fn a_folder_of_the_user_is_never_the_cache() {
    let t = TempDir::new("grab-root");
    assert_eq!(
        own_root(t.path()),
        t.path().join("grab"),
        "ยังไม่มีอะไร ใช้ชื่อเดิม"
    );
    let mine = t.path().join("grab");
    std::fs::create_dir_all(&mine).unwrap();
    assert_eq!(own_root(t.path()), mine, "โฟลเดอร์ว่างใช้ได้");
    std::fs::write(mine.join("รูปของฉัน.png"), b"x").unwrap();
    let other = t.path().join("medikammer-grab");
    assert_eq!(own_root(t.path()), other);
    std::fs::create_dir_all(&other).unwrap();
    std::fs::write(other.join(MARK), b"").unwrap();
    std::fs::write(other.join("แคช.png"), b"x").unwrap();
    assert_eq!(own_root(t.path()), other, "ของโปรแกรมเองมีป้าย ใช้ต่อได้");
}
