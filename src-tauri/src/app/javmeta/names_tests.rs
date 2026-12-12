//! เทสของ names.rs · ย้ายออกจากท้ายไฟล์โค้ดตามกฎวางไฟล์ตอนเติมรายชื่อตั้งต้นจาก Javinizer (BUGS ข้อ 469.2)
use super::*;

#[test]
fn studio_first_name_only() {
    assert_eq!(clean_studio("PRESTIGE,プレステージ"), "PRESTIGE");
    assert_eq!(clean_studio("S1 NO.1 STYLE"), "S1 NO.1 STYLE");
    assert_eq!(clean_studio(" ,kawaii"), "kawaii");
    assert_eq!(clean_studio(""), "");
}

#[test]
fn latin_check() {
    assert!(is_latin("Umi Yatsugake"));
    assert!(!is_latin("八掛うみ"));
    assert!(!is_latin(""));
}
