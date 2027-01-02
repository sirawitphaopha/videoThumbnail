//! เทสจับคู่ชื่อค่าย (BUGS ข้อ 1386) ชื่อที่ไม่อยู่ในตารางตั้งต้นเป็นชื่อแต่งขึ้น
use super::*;

/// หนัง n เรื่องที่เว็บให้ชื่อค่ายชุดนี้
fn films(n: usize, names: &[&str]) -> Vec<Vec<String>> {
    vec![names.iter().map(|s| (*s).to_string()).collect(); n]
}
fn find<'a>(all: &'a [Studio], name: &str) -> &'a Studio {
    all.iter()
        .find(|s| s.names.iter().any(|n| n == name))
        .unwrap_or_else(|| panic!("ไม่เจอ {name}"))
}

#[test]
fn two_languages_of_one_film_are_one_studio() {
    let mut lib = films(5, &["青空フィルム", "Aozora Film"]);
    lib.extend(films(2, &["青空フィルム", "AOZORA film"]));
    lib.extend(films(3, &["港スタジオ", "Harbor"]));
    let all = link(&lib);
    let a = find(&all, "AOZORA film");
    assert_eq!(
        (a.en.as_str(), a.ja.as_str()),
        ("Aozora Film", "青空フィルム")
    );
    assert_eq!(find(&all, "Harbor").ja, "港スタジオ");
}

#[test]
fn one_wrong_credit_does_not_merge_two_studios() {
    let mut lib = films(9, &["青空フィルム", "Aozora Film"]);
    lib.extend(films(9, &["港スタジオ", "Harbor"]));
    // เว็บหนึ่งใส่ค่ายผิดหนึ่งเรื่อง
    lib.extend(films(1, &["青空フィルム", "Harbor"]));
    // ค่ายเล็กที่มีเรื่องเดียว ถูกใส่ชื่ออังกฤษของค่ายใหญ่
    lib.extend(films(1, &["山フィルム", "Harbor"]));
    let all = link(&lib);
    assert_eq!(find(&all, "Harbor").names, ["Harbor", "港スタジオ"]);
    assert!(
        !all.iter()
            .any(|s| s.names.len() > 2 && s.names.iter().any(|n| n == "山フィルム"))
    );
}

#[test]
fn known_table_fills_what_the_library_cannot_show() {
    let all = link(&films(1, &["ゲインコーポレーション", "Geinko-pore-shon"]));
    // คลังไม่มีหลักฐานเลยก็ยังรู้คู่ในตาราง
    let m = find(&all, "MOODYZ");
    assert_eq!((m.en.as_str(), m.ja.as_str()), ("MOODYZ", "ムーディーズ"));
    // เว็บสะกดแปลก ขึ้นจอด้วยคำในตาราง แต่ยังรู้ว่าเป็นค่ายเดียวกัน
    let g = find(&all, "Geinko-pore-shon");
    assert_eq!(
        (g.en.as_str(), g.ja.as_str()),
        ("Gain Corporation", "ゲインコーポレーション")
    );
    // มีแต่ชื่อญี่ปุ่นชื่อเดียว ก็ต้องได้คำอ่าน
    assert_eq!(find(&all, "Dの計画").en, "D no Keikaku");
}

#[test]
fn spelling_marks_and_width_do_not_matter() {
    assert_eq!(key_of("Das !"), key_of("ＤＡＳ!"));
    assert_eq!(key_of("S-Cute"), key_of("s cute"));
    assert_eq!(key_of("☆"), "");
    assert!(
        link(&films(3, &["Solo", ""]))
            .iter()
            .all(|s| !s.names.contains(&"Solo".into()))
    );
}

/// ไม่มี JavLibrary ชื่ออังกฤษที่ r18.dev ให้คู่มาต้องจับคู่ค่ายได้ (BUGS ข้อ 1417.5)
#[test]
fn english_name_beside_the_japanese_one_links_the_studio() {
    let dir = std::env::temp_dir().join(format!("mk-studios-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    for code in ["ABC-001", "ABC-002", "ABC-003"] {
        let m = crate::app::javmeta::JavMeta {
            source: "r18.dev".into(),
            studio: "青空フィルム".into(),
            studio_en: "Aozora Film".into(),
            ..Default::default()
        };
        assert!(super::super::site_store::put(&dir, code, m, None).is_ok());
    }
    let all = studios(&dir);
    let s = find(&all, "青空フィルム");
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(s.en, "Aozora Film");
}

/// ไฟล์รวมกับหน้าเว็บที่เก็บไว้เปลี่ยน ไม่ใช่ข้อมูลเปลี่ยน ใช้รายชื่อเดิมได้ (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 101)
#[test]
fn only_film_files_ask_for_a_new_list() {
    let t = crate::app::testkit::TempDir::new("studio-stamp");
    std::fs::write(t.path().join("AAA-001.json"), "{}").unwrap();
    let before = stamp(t.path());
    std::fs::write(t.path().join("list.cache"), "x").unwrap();
    std::fs::create_dir(t.path().join("pages")).unwrap();
    assert_eq!(stamp(t.path()), before);
    std::fs::write(t.path().join("AAA-002.json"), "{}").unwrap();
    assert_ne!(stamp(t.path()), before);
}
