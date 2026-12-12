//! เทสตัวแทนคำที่เว็บเซ็นเซอร์ (BUGS ข้อ 470.10 · uncensor.rs)
use super::*;

#[test]
fn longer_words_replaced_first() {
    let t = table("Original,Replacement\nA*****t,Assault\nA*****ted,Assaulted\n[Recommended For Smartphones] ,\n");
    assert_eq!(t[0].0, "[Recommended For Smartphones] ", "เรียงคำยาวก่อน");
    assert_eq!(fix_text("She Was A*****ted On The Train", &t), "She Was Assaulted On The Train", "ไม่กลายเป็น Assaultted");
    assert_eq!(fix_text("A*****t Case", &t), "Assault Case");
    assert_eq!(fix_text("[Recommended For Smartphones] Title Here", &t), "Title Here", "คำที่แทนด้วยค่าว่างลบออก ไม่เหลือช่องว่างหัว");
    assert_eq!(fix_text("No censored words", &t), "No censored words");
    assert_eq!(fix_text("Best Of 2024 [Recommended For Smartphones] ", &t), "Best Of 2024", "ลบแล้วไม่เหลือช่องว่างค้างท้าย");
}

#[test]
fn bundled_table_fixes_fields() {
    assert!(bundled().len() >= 60, "ตารางที่ฝังมามี {} คำ", bundled().len());
    let mut m = JavMeta { title_en: "A Drunk G*******g Story".into(), title_orig: "日本語".into(), tags: vec!["D***k".into(), "Drama".into()], plot: "S*****t S*****l".into(), ..Default::default() };
    fix(&mut m);
    assert!(m.tags.contains(&"Drunk".to_string()), "{:?}", m.tags);
    assert_eq!(m.title_orig, "日本語", "ชื่อเรื่องญี่ปุ่นไม่แตะ");
    assert!(!m.tags.iter().any(|g| g.contains('*')), "{:?}", m.tags);
}
