use super::*;

fn found(line: &str, typed: &str) -> bool {
    let folded = fold([line].into_iter());
    !rows(&folded, &needle(typed)).is_empty()
}

/// ท่อนที่เจออยู่ใน [ ]
fn shown(line: &str, typed: &str) -> String {
    let parts = cut(line, &needle(typed));
    let plain: String = parts.iter().map(|p| p.text.as_str()).collect();
    assert_eq!(plain, line, "ต่อทุกท่อนแล้วต้องได้ประโยคเดิม");
    let mark = |p: &Part| {
        if p.hit {
            format!("[{}]", p.text)
        } else {
            p.text.clone()
        }
    };
    parts.iter().map(mark).collect()
}

#[test]
fn spaces_signs_and_case_do_not_matter() {
    assert!(found("เราไป ทะเล กันไหม", "ไปทะเลกัน"));
    assert!(found("เราไปทะเลกันไหม", "ไป ทะเล"));
    assert!(found("Don't look back, Anna!", "dont LOOK back anna"));
    assert!(found("海の水は\n冷たいね", "水は冷たい"), "คำที่ข้ามบรรทัดบนจอ");
    assert!(!found("เราไปทะเลกันไหม", "ภูเขา"));
}

#[test]
fn thai_typed_in_another_order_is_the_same_word() {
    for typed in ["น้ำ", "นำ้", "นํ้า", "น้ํา"] {
        assert!(found("น้ำ เย็นจัง", typed), "{typed}");
        assert!(found(&format!("{typed}เย็นจัง"), "น้ำเย็น"), "{typed}");
    }
    assert!(found("ที่นี่", "ท่ีน่ี"), "วรรณยุกต์ก่อนสระบน");
    assert!(found("แล้วเจอกัน", "เเล้ว"), "สระเอสองตัวแทนสระแอ");
    assert!(!found("นา", "น้า"), "วรรณยุกต์ต่างกันเป็นคนละคำ");
}

#[test]
fn japanese_of_both_widths_is_the_same_word() {
    assert!(found("ﾊﾞｶなの", "バカ"));
    assert!(found("パーティー", "ﾊﾟｰﾃｨｰ"));
    assert!(found("ＯＫ！ １２３", "ok 123"));
    assert_eq!(narrow('ﾝ'), 'ン');
    assert_eq!(narrow('ｦ'), 'ヲ');
}

#[test]
fn sounds_in_brackets_are_not_spoken() {
    for line in ["(เสียงคลื่น) น้ำเย็น", "[เสียงคลื่น] น้ำเย็น", "（เสียงคลื่น）น้ำเย็น"]
    {
        assert!(!found(line, "เสียงคลื่น"), "{line}");
        assert!(found(line, "น้ำเย็น"), "{line}");
    }
    assert!(found("ไป (หัวเราะ) ทะเล", "ไปทะเล"));
    assert!(found("(ลืมปิดวงเล็บ ไปทะเล", "ไปทะเล"));
    assert!(found("ไปทะเล", "(ทะเล)"), "วงเล็บที่พิมพ์มาในคำค้น");
}

#[test]
fn the_part_that_matched_is_marked_in_the_original_line() {
    assert_eq!(shown("เราไป ทะเล กันไหม", "ไปทะเล"), "เรา[ไป ทะเล] กันไหม");
    assert_eq!(shown("ทะเล ทะเล", "ทะเล"), "[ทะเล] [ทะเล]");
    assert_eq!(
        shown("海の水は\n冷たいね", "水は冷"),
        "海の[水は\n冷]たいね"
    );
    assert_eq!(shown("ดื่มน้ำไหม", "น"), "ดื่ม[น้ำ]ไหม", "ไม่ตัดกลางสระกับวรรณยุกต์");
    assert_eq!(shown("ﾊﾞｶなの", "バカ"), "[ﾊﾞｶ]なの");
    assert_eq!(shown("ไม่มีคำนั้น", "ทะเล"), "ไม่มีคำนั้น");
    assert_eq!(shown("ไม่มีคำค้น", ""), "ไม่มีคำค้น");
}

#[test]
fn rows_count_lines_even_when_some_are_only_sounds() {
    let lines = ["(เสียงคลื่น)", "ไปทะเล ทะเลสวย", "♪", "กลับจากทะเล"];
    let folded = fold(lines.into_iter());
    assert_eq!(rows(&folded, "ทะเล"), [1, 3]);
    assert_eq!(rows(&folded, ""), [0; 0]);
}
