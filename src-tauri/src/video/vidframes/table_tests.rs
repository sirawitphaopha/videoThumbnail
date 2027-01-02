//! เทสว่าตารางเฟรมที่อ่านไม่ครบไม่ถูกจำเป็นของทั้งเรื่อง (BUGS ข้อ 1526)
use super::*;

#[test]
fn the_picture_length_is_read_from_both_places() {
    let of = |v: serde_json::Value| length_of(&v);
    assert_eq!(of(serde_json::json!({ "duration": "12.5" })), Some(12.5));
    let mkv = serde_json::json!({ "tags": { "DURATION": "01:02:03.500000000" } });
    assert_eq!(of(mkv), Some(3723.5));
    let eng = serde_json::json!({ "tags": { "DURATION-eng": "00:00:10.0" } });
    assert_eq!(of(eng), Some(10.0));
    assert_eq!(
        of(serde_json::json!({ "tags": { "DURATION": "เสีย" } })),
        None
    );
    assert_eq!(of(serde_json::json!({})), None);
}

#[test]
fn a_table_that_stops_early_is_not_whole() {
    assert!(is_short(3600.0, 7200.0));
    assert!(!is_short(7190.0, 7200.0), "หัวไฟล์ปัดเศษไม่นับ");
    assert!(!is_short(8.0, 10.0), "ไฟล์สั้นเผื่อห้าวินาที");
    // ไฟล์เสียพิมพ์ข้อความยาวก่อนถึงบรรทัดนี้ได้ เก็บแค่ท้ายก็ต้องเห็น
    let said = |text: &'static str| {
        let long = [text.as_bytes(), &b"noise\n".repeat(20)].concat();
        let kept = last_words(std::io::Cursor::new(long)).join().unwrap();
        torn(kept.iter().map(String::as_str))
    };
    assert!(said(
        "อื่น\n[in#0] Error during demuxing: Input/output error\n"
    ));
    assert!(
        !said("[h264] error while decoding MB 10 20\n"),
        "ภาพเสียไม่ใช่ไดรฟ์หลุด"
    );
}
