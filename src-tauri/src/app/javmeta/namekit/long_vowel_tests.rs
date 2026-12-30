//! เทสตัวตัดเสียงยาวของชื่อโรมัน (BUGS ข้อ 1424.3)
use super::short_long;

/// ชุดตัวอย่างเดียวกับฝั่งหน้าจอ · ตัดแล้วตัดซ้ำต้องได้เท่าเดิม
#[test]
fn matches_the_shared_cases() {
    let raw = include_str!("../../../../../src/lib/longVowelCases.json");
    let cases: Vec<[String; 3]> = serde_json::from_str(raw).unwrap();
    assert!(cases.len() > 20);
    for [roman, kanji, want] in cases {
        assert_eq!(short_long(&roman, &kanji), want, "{roman} {kanji}");
        assert_eq!(short_long(&want, &kanji), want, "ตัดซ้ำ {want}");
    }
}
