//! เทสของ covers_store.rs (BUGS ข้อ 1448)
use super::*;

/// ยกเลิกการดึง ลบเฉพาะปกที่เพิ่งเตรียมของรหัสที่สั่ง ปกเก่า ปกที่จับคู่หรือยืนยันแล้ว และรหัสอื่นอยู่ครบ
#[test]
fn drop_fresh_keeps_old_linked_and_confirmed() {
    let rec = |code: &str, at: u64, linked: bool, confirmed: bool| {
        let r = CoverRec {
            code: code.into(),
            at,
            linked,
            confirmed,
            ..Default::default()
        };
        (code.to_string(), r)
    };
    let mut all = BTreeMap::from([
        rec("NEW-1", 100, false, false),
        rec("OLD-1", 99, false, false),
        rec("LINK-1", 100, true, false),
        rec("SURE-1", 100, false, true),
        rec("OTHER-1", 100, false, false),
    ]);
    let codes = ["new-1 ", "OLD-1", "LINK-1", "SURE-1", "NONE-1"].map(String::from);
    assert!(drop_fresh(&mut all, &codes, 100));
    let left: Vec<&str> = all.keys().map(String::as_str).collect();
    assert_eq!(left, ["LINK-1", "OLD-1", "OTHER-1", "SURE-1"]);
    assert!(!drop_fresh(&mut all, &codes, 100), "ไม่มีอะไรเปลี่ยน ไม่เขียนไฟล์");
}
