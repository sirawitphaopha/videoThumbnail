//! เทสตัวแทนคำที่เว็บเซ็นเซอร์ (BUGS ข้อ 470.10 · uncensor.rs)
use super::*;

#[test]
fn longer_words_replaced_first() {
    let t = table(
        "Original,Replacement\nA*****t,Assault\nA*****ted,Assaulted\n[Recommended For Smartphones] ,\n",
    );
    assert_eq!(t[0].0, "[Recommended For Smartphones] ", "เรียงคำยาวก่อน");
    assert_eq!(
        fix_text("She Was A*****ted On The Train", &t),
        "She Was Assaulted On The Train",
        "ไม่กลายเป็น Assaultted"
    );
    assert_eq!(fix_text("A*****t Case", &t), "Assault Case");
    assert_eq!(
        fix_text("[Recommended For Smartphones] Title Here", &t),
        "Title Here",
        "คำที่แทนด้วยค่าว่างลบออก ไม่เหลือช่องว่างหัว"
    );
    assert_eq!(fix_text("No censored words", &t), "No censored words");
    assert_eq!(
        fix_text("Best Of 2024 [Recommended For Smartphones] ", &t),
        "Best Of 2024",
        "ลบแล้วไม่เหลือช่องว่างค้างท้าย"
    );
}

#[test]
fn bundled_table_fixes_fields() {
    assert!(bundled().len() >= 60, "ตารางที่ฝังมามี {} คำ", bundled().len());
    let mut m = JavMeta {
        title_en: "A Drunk G*******g Story".into(),
        title_orig: "日本語".into(),
        tags: vec!["D***k".into(), "Drama".into()],
        plot: "S*****t S*****l".into(),
        ..Default::default()
    };
    fix(&mut m);
    assert!(m.tags.contains(&"Drunk".to_string()), "{:?}", m.tags);
    assert_eq!(m.title_orig, "日本語", "ชื่อเรื่องญี่ปุ่นไม่แตะ");
    assert!(!m.tags.iter().any(|g| g.contains('*')), "{:?}", m.tags);
}

/// ข้อ 536 เรื่องย่อหลายบรรทัดไม่เสียการขึ้นบรรทัด · ทุกแถวของตารางมี * หรือ [ (เงื่อนไขข้ามเร็วไม่ข้ามคำในตาราง) · แท็กไม่ซ้ำหลังแทนคำ
#[test]
fn keeps_newlines_csv_markers_and_dedupes_tags() {
    use super::super::JavMeta;
    use super::{CSV, fix, fix_text, table};
    let rows = table(CSV);
    assert!(!rows.is_empty());
    let missing: Vec<&str> = rows
        .iter()
        .map(|(f, _)| f.as_str())
        .filter(|f| !f.contains('*') && !f.contains('['))
        .collect();
    assert!(
        missing.is_empty(),
        "คำในตารางที่ไม่มี * หรือ [ จะถูกเงื่อนไขข้ามเร็วข้าม {missing:?}"
    );
    let plain = "Line one [4K]\nLine two\n\nLine three";
    assert_eq!(
        fix_text(plain, &rows),
        plain,
        "ไม่มีคำในตาราง คืนตามเดิมทั้งขึ้นบรรทัด"
    );
    let (from, to) = rows.last().cloned().expect("มีแถว");
    let got = fix_text(&format!("First  {from}  word\nSecond line"), &rows);
    assert_eq!(got.lines().count(), 2, "แทนคำแล้วยังสองบรรทัด {got:?}");
    assert!(got.contains(to.trim()) || to.trim().is_empty());
    let mut m = JavMeta {
        tags: vec![from.clone(), to.clone(), "Drama".into(), "Drama".into()],
        ..Default::default()
    };
    fix(&mut m);
    let mut seen = std::collections::HashSet::new();
    assert!(
        m.tags.iter().all(|t| seen.insert(t.clone())),
        "แท็กไม่ซ้ำ {:?}",
        m.tags
    );
}
