//! เทสตัวอ่าน r18.dev ส่วนชื่อนักแสดง (BUGS ข้อ 966) · ข้อมูลตัวอย่างเลียนโครงจริงของ r18.dev เนื้อหาสมมติ

use super::parse_r18dev_json;

/// r18.dev ให้คานะกับเลขนักแสดง DMM มาด้วย ต้องเก็บไว้ เดิมทิ้งทั้งคู่
#[test]
fn r18dev_keeps_kana_and_dmm_id() {
    let t = r#"{"content_id":"abc00001","dvd_id":"ABC-001","title_ja":"題名","actresses":[{"id":1021359,"image_url":"natume_iroha.jpg","name_kana":"なつめいろは","name_kanji":"夏目彩春","name_romaji":"Iroha Natsume"}]}"#;
    let m = parse_r18dev_json(t, "m1", "ABC-001").unwrap_or_default();
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].kana, "なつめいろは");
    assert_eq!(m.actresses[0].dmm_id, 1_021_359);
    assert_eq!(m.actresses[0].kanji, "夏目彩春");
}

/// หนังที่ r18.dev ให้แค่ชื่อโรมัน ไม่มีเลข ไม่มีคานะ ได้ 0 กับค่าว่าง ไม่ล้ม
#[test]
fn r18dev_name_only_has_no_id() {
    let t =
        r#"{"content_id":"abc00002","dvd_id":"ABC-002","actresses":[{"name":"Nanami Kawakami"}]}"#;
    let m = parse_r18dev_json(t, "m2", "ABC-002").unwrap_or_default();
    assert_eq!(m.actresses.len(), 1);
    assert_eq!(m.actresses[0].dmm_id, 0);
    assert!(m.actresses[0].kana.is_empty());
}
