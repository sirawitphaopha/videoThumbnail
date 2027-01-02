//! เทสของ fetch_file.rs · ไม่ต่อเน็ต (BUGS ข้อ 1534)
use super::*;

#[test]
fn every_curl_code_says_what_to_do() {
    let say = |code| failed(Some(code), "ชุดภาษา tha", "x");
    assert!(say(7).contains("ต่อเน็ตไม่ได้") && say(28).contains("ต่อเน็ตไม่ได้"));
    assert_eq!(say(22), "เว็บไม่มีชุดภาษา tha (x)");
    assert!(say(23).contains("ไดรฟ์อาจเต็ม"));
    assert_eq!(failed(None, "โมเดล", "x"), "โหลดโมเดลไม่สำเร็จ (x)");
}

/// กดหยุดแล้วไม่เหลือไฟล์ครึ่งเดียว · ที่อยู่ที่ curl เปิดไม่ได้เป็นข้อผิดพลาด
#[test]
fn a_stopped_download_leaves_nothing() {
    let dir = crate::app::testkit::TempDir::new("fetch-file");
    let part = dir.path().join("a.partial");
    std::fs::write(&part, "ครึ่งเดียว").unwrap();
    let url = "http://127.0.0.1:9/x";
    assert!(fetch((url, &part), "โมเดล", &|_| {}, &|| true).is_err());
    assert!(!part.exists());
    assert!(fetch((url, &part), "โมเดล", &|_| {}, &|| false).is_err());
}
