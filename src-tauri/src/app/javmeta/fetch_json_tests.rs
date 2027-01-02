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

/// คำตอบแบบ combined ส่งป้ายกับซีรีส์เป็นช่องแบน ต้องได้ครบ ญี่ปุ่นเป็นชื่อที่ใช้ อังกฤษเก็บคู่ (BUGS ข้อ 1417.4 1417.5)
#[test]
fn r18dev_flat_names_keep_both_languages() {
    let t = r#"{"content_id":"abc00001","dvd_id":"ABC-001","maker_name_ja":"青空フィルム","maker_name_en":"Aozora Film","label_name_ja":"青","label_name_en":"Blue","series_name_ja":"旅","series_name_en":"Trip","directors":[{"name_kanji":"山田","name_romaji":"Yamada"},{"name_romaji":"Sato"}]}"#;
    let m = parse_r18dev_json(t, "m1", "ABC-001").unwrap_or_default();
    assert_eq!(
        [&m.studio, &m.label, &m.series],
        ["青空フィルム", "青", "旅"]
    );
    assert_eq!(
        [&m.studio_en, &m.label_en, &m.series_en],
        ["Aozora Film", "Blue", "Trip"]
    );
    assert_eq!(m.director, "山田, Sato");
}

/// ไม่มีชื่อญี่ปุ่นใช้อังกฤษแทน · เว็บส่ง null หรือไม่ส่งช่อง ได้ค่าว่าง · แบบก้อนยังอ่านได้
#[test]
fn r18dev_names_fall_back_and_stay_empty() {
    let t = r#"{"dvd_id":"ABC-002","maker_name_en":"Aozora Film","label_name_ja":null,"label_name_en":null,"series":{"name_ja":"旅","name_romaji":"Tabi"}}"#;
    let m = parse_r18dev_json(t, "m2", "ABC-002").unwrap_or_default();
    assert_eq!(m.studio, "Aozora Film");
    assert_eq!((m.label.as_str(), m.label_en.as_str()), ("", ""));
    assert_eq!((m.series.as_str(), m.series_en.as_str()), ("旅", "Tabi"));
}

/// สองคนที่ชื่อโรมันอ่านเหมือนกันต้องอยู่ครบ คนเดิมที่เว็บส่งมาซ้ำเหลือคนเดียว (AUDIT รอบ 1 ข้อ 103 · BUGS ข้อ 1533)
#[test]
fn two_people_with_the_same_roman_name_both_stay() {
    let names = |list: &str| {
        let t = format!(
            r#"{{"content_id":"abc00001","dvd_id":"ABC-001","title_ja":"題名","actresses":[{list}]}}"#
        );
        let m = parse_r18dev_json(&t, "m1", "ABC-001").unwrap();
        m.actresses.into_iter().map(|a| a.kanji).collect::<Vec<_>>()
    };
    let one = |id: u32, kanji: &str| {
        format!(r#"{{"id":{id},"name_kanji":"{kanji}","name_romaji":"Mihon Hana"}}"#)
    };
    assert_eq!(
        names(&[one(1, "見本花"), one(2, "見本華"), one(1, "見本花")].join(",")),
        ["見本花", "見本華"]
    );
    assert_eq!(
        names(&[one(0, "見本花"), one(0, "見本華")].join(",")).len(),
        2
    );
    assert_eq!(names(&[one(0, ""), one(0, "")].join(",")).len(), 1);
}
