//! เทสตัวแปลงความยาวกับคะแนนของแต่ละเว็บ (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1 · fields.rs)
use super::*;

#[test]
fn runtime_from_every_site_format() {
    assert_eq!(minutes_of("120分鐘"), "120", "JavBus");
    assert_eq!(minutes_of(" 120 minute(s)"), "120", "JavDB JavLibrary");
    assert_eq!(minutes_of("150min"), "150", "MGStage");
    assert_eq!(minutes_of("02:00:00"), "120", "ชั่วโมง นาที วินาที");
    assert_eq!(minutes_of("1:58"), "118", "ชั่วโมง นาที");
    assert_eq!(minutes_of("120"), "120", "FANZA volume");
    assert_eq!(minutes_of(""), "");
    assert_eq!(minutes_of("ไม่ระบุ"), "");
    assert_eq!(minutes_of("2024"), "", "เกิน 24 ชั่วโมงถือว่าอ่านผิด");
}

#[test]
fn rating_scaled_to_ten() {
    assert_eq!(rating10("4.37, by 120 users", 5.0), "8.7", "JavDB เต็ม 5");
    assert_eq!(rating10("4.5分, 由120人評價", 5.0), "9.0");
    assert_eq!(rating10("(7.80)", 10.0), "7.8", "JavLibrary เต็ม 10");
    assert_eq!(rating10("4.50", 5.0), "9.0", "FANZA เต็ม 5");
    assert_eq!(rating10("5", 5.0), "10.0");
    assert_eq!(rating10("", 5.0), "");
    assert_eq!(rating10("0.00", 5.0), "", "ยังไม่มีคนให้คะแนน");
    assert_eq!(rating10("8.2", 5.0), "", "เกินคะแนนเต็ม ไม่เดา");
}

#[test]
fn year_from_release_date() {
    assert_eq!(year_of("2024-03-12"), "2024");
    assert_eq!(year_of(""), "");
    assert_eq!(year_of("12/03"), "");
}

/// ข้อ 559 โคลอนต้องมีเลขติดสองข้าง · เลขชั่วโมงใหญ่ไม่ล้น · คะแนนเต็มเป็น NaN ไม่คำนวณ
#[test]
fn minutes_and_rating_edges() {
    assert_eq!(minutes_of("Length: 120 min (Bonus 30 min)"), "120");
    assert_eq!(minutes_of("100000000:00"), "");
    assert_eq!(minutes_of("1:58"), "118", "แบบเดิมยังอ่านได้");
    assert_eq!(minutes_of("02:00:00"), "120");
    assert_eq!(rating10("4.5", f32::NAN), "");
    assert_eq!(rating10("4.5", f32::INFINITY), "");
    assert_eq!(rating10("4.5", 5.0), "9.0");
}

/// ชื่ออังกฤษไปช่องอังกฤษ ชื่อญี่ปุ่นไปช่องญี่ปุ่น ตัดรหัสนำหน้าโดยไม่สนตัวพิมพ์ (BUGS ข้อ 1526)
#[test]
fn a_title_goes_to_the_field_of_its_language() {
    let pair = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(by_language("新人デビュー".into()), pair("新人デビュー", ""));
    assert_eq!(
        by_language("New Face Debut".into()),
        pair("", "New Face Debut")
    );
    assert_eq!(
        by_language("SSIS デビュー".into()),
        pair("SSIS デビュー", "")
    );
    assert_eq!(by_language(String::new()), pair("", ""));
    assert_eq!(without_code(" abc-001 A Title ", "ABC-001"), "A Title");
    assert_eq!(without_code("新人", "ABC-001"), "新人");
    assert_eq!(without_code("A Title", ""), "A Title");
}

/// วันที่ต้องเป็นวันจริง เว็บเขียนแบบไหนก็ได้ปีเดือนวันแบบเดียวกัน (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 104)
#[test]
fn only_a_real_day_is_a_date() {
    for (said, day) in [
        ("2023/03/21 10:00", "2023-03-21"),
        (" 2023-3-1 ", "2023-03-01"),
        ("2021年2月18日", "2021-02-18"),
        ("2024-02-29", "2024-02-29"),
        ("2023-02-29", ""),
        ("0000-00-00", ""),
        ("2023-13-01", ""),
        ("----/--/--", ""),
        ("N/A", ""),
        ("2023", ""),
    ] {
        assert_eq!(real_date(said), day, "{said}");
    }
}
