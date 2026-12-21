//! เทสตัวแกะหน้าประวัตินักแสดงของ minnano-av (BUGS ข้อ 584.94)
//! โครงหน้าจริงจากหน้า 黒瀬萌衣 ที่เปิดในโครม 14 ธ.ค. 2569 · <tr><td><span>ป้าย</span><p>ค่า</p></td></tr>

use super::*;

const PAGE: &str = r#"<html><head><title>黒瀬萌衣（くろせめい）AV女優プロフィール - みんなのAV.com</title></head><body>
<table><tbody>
<tr><td><h2>黒瀬萌衣 <span>（くろせめい / Kurose Mei）</span></h2></td></tr>
<tr><td><span>別名</span><p>風間萌衣 （かざまめい / Kazama Mei）</p></td></tr>
<tr><td><span>別名</span><p>木下ゆり(ラグジュＴＶ) （きのしたゆり / Kinoshita Yuri）</p></td></tr>
<tr><td><span>生年月日</span><p><a href="/x">1993年07月07日</a> （現在 <a>33歳</a>）かに座</p></td></tr>
<tr><td><span>サイズ</span><p>T160 / B84(<a>Eカップ</a>) / W58 / H90 / S</p></td></tr>
<tr><td><span>血液型</span><p><a>O型</a></p></td></tr>
<tr><td><span>出身地</span><p><a>滋賀県</a></p></td></tr>
<tr><td><span>所属事務所</span><p><a>ARROWS</a></p></td></tr>
<tr><td><span>AV出演期間</span><p>2014年 -</p></td></tr>
<tr><td><span>デビュー作品</span><p>新世 風間萌衣（2014年06月 13日）</p></td></tr>
<tr><td><span>タグ</span><div class="tagarea"><a href="/t1">美人</a><a href="/t2">着エロ</a></div></td></tr>
</tbody></table></body></html>"#;

#[test]
fn parses_real_profile_layout() {
    let Some(p) = parse_profile(PAGE) else {
        panic!("แกะหน้าประวัติไม่ได้");
    };
    assert_eq!(p.kanji, "黒瀬萌衣");
    assert_eq!(p.kana, "くろせめい");
    assert_eq!(p.roman, "Kurose Mei");
    assert_eq!(
        p.aliases,
        vec!["風間萌衣 (Kazama Mei)", "木下ゆり (Kinoshita Yuri)"]
    );
    assert_eq!(p.birth, "1993-07-07");
    assert_eq!((p.height, p.bust, p.waist, p.hip), (160, 84, 58, 90));
    assert_eq!(p.cup, "E");
    assert_eq!(p.blood, "O", "ตัด 型 ออก BUGS ข้อ 584.202");
    assert_eq!(p.hometown, "滋賀県");
    assert_eq!(p.agency, "ARROWS");
    assert_eq!(p.active, "2014年 -");
    assert_eq!(p.debut, "新世 風間萌衣（2014年06月 13日）");
    assert_eq!(p.tags, vec!["美人", "着エロ"]);
}

#[test]
fn search_list_page_is_not_a_profile() {
    assert!(parse_profile("<html><title>検索結果</title><body>0 名</body></html>").is_none());
}

#[test]
fn same_person_by_name_alias_or_reversed_roman() {
    let Some(p) = parse_profile(PAGE) else {
        panic!("แกะหน้าประวัติไม่ได้");
    };
    assert!(same_person(&p, "Kurose Mei"));
    assert!(same_person(&p, "Mei Kurose"));
    assert!(same_person(&p, "kurose mei"));
    assert!(same_person(&p, "黒瀬萌衣"));
    assert!(same_person(&p, "Kazama Mei"));
    assert!(same_person(&p, "風間萌衣"));
    assert!(!same_person(&p, "Hanasaki Yura"));
    assert!(!same_person(&p, ""));
    // ชื่อรองกลับลำดับ กับเสียงยาวเขียนต่างกัน (Gemini เสนอ BUGS ข้อ 584.208)
    assert!(same_person(&p, "Mei Kazama"));
    assert!(!same_person(&p, "Kurose Meii"), "ตัวอักษรเกินคนละชื่อ");
    let mut q = p.clone();
    q.roman = "Sato Shiori".into();
    assert!(same_person(&q, "Satou Shiori"));
    assert!(same_person(&q, "Satō Shiori"));
    assert!(same_person(&q, "Shiori Satoh"));
}

/// แท็กตัดจบที่ </a> ตัวคั่นหลังแท็กไม่ติดหาง (Gemini เสนอ BUGS ข้อ 584.208)
#[test]
fn tags_stop_at_closing_a() {
    let html = r#"<span>タグ</span><div class="tagarea"><a href="/t1">美人</a>, <a href="/t2">着エロ</a> 、</div>"#;
    assert_eq!(tags_of(html), vec!["美人", "着エロ"]);
}

/// วงเล็บป้ายซ้อนสองชั้น วันเกิดผิดรูป (Gemini เสนอ BUGS ข้อ 584.208)
#[test]
fn label_and_birth_edges() {
    assert_eq!(strip_label("木下ゆり(A)(B)"), "木下ゆり");
    assert_eq!(parse_birth("2001年13月40日"), "");
    assert_eq!(parse_birth("2001年"), "");
}

#[test]
fn size_and_birth_partial_values() {
    let mut p = ActressProfile::default();
    parse_size("T155 / B-- / W-- / H--", &mut p);
    assert_eq!((p.height, p.bust, p.cup.as_str()), (155, 0, ""));
    assert_eq!(parse_birth("---"), "");
    assert_eq!(parse_birth("2001年12月3日"), "2001-12-03");
}

#[test]
fn strip_label_removes_trailing_studio_brackets() {
    assert_eq!(strip_label("木下ゆり(ラグジュＴＶ)"), "木下ゆり");
    assert_eq!(strip_label("小松凛花（舞ワイフ）"), "小松凛花");
    assert_eq!(strip_label("風間萌衣"), "風間萌衣");
    assert_eq!(strip_label("(only)"), "(only)");
}

/// แถวที่ค่าไม่ได้อยู่ใน <p> ไม่ไปหยิบค่าของแถวถัดไป (BUGS ข้อ 584.128 ข้อ 3)
#[test]
fn field_value_stays_in_its_own_cell() {
    let html = r#"<table><tr><td><span>血液型</span><div>O型</div></td></tr>
<tr><td><span>出身地</span><p>滋賀県</p></td></tr></table>"#;
    assert_eq!(fields(html, "血液型"), Vec::<String>::new());
    assert_eq!(fields(html, "出身地"), vec!["滋賀県"]);
}

/// ชื่ออื่นที่ป้ายค่ายกับตัวอ่านใช้วงเล็บครึ่งกว้างทั้งคู่ ได้ตัวอ่านกับชื่อโรมันถูก (BUGS ข้อ 584.128 ข้อ 4)
#[test]
fn alias_reading_from_last_bracket_with_slash() {
    // ตัวอ่านแล้วมีป้ายค่ายต่อท้าย ป้ายไม่ปนเข้าชื่อโรมัน (Gemini รอบสอง BUGS ข้อ 584.239 · เดิมได้ Shiraishi Mei）(企画)
    assert_eq!(
        split_name("白石芽依（しらいしめい / Shiraishi Mei）(企画)"),
        (
            "白石芽依".to_string(),
            "しらいしめい".to_string(),
            "Shiraishi Mei".to_string()
        )
    );
    assert_eq!(
        split_name("白石芽依(着エロ) (しらいしめい / Shiraishi Mei)"),
        (
            "白石芽依(着エロ)".to_string(),
            "しらいしめい".to_string(),
            "Shiraishi Mei".to_string()
        )
    );
    assert_eq!(
        split_name("黒瀬萌衣 （くろせめい / Kurose Mei）"),
        (
            "黒瀬萌衣".to_string(),
            "くろせめい".to_string(),
            "Kurose Mei".to_string()
        )
    );
    assert_eq!(
        split_name("風間萌衣"),
        ("風間萌衣".to_string(), String::new(), String::new())
    );
}

/// ช่วงที่เล่นห้าแบบที่เจอจริงใน 16 คน (BUGS ข้อ 584.185 รายงาน docs/REPORT-2026-12-15-ประวัตินักแสดง16คน.md)
#[test]
fn periods_all_real_forms() {
    assert_eq!(parse_periods("2026年 -"), vec!["2026-"]);
    assert_eq!(parse_periods("2020年- 2026年"), vec!["2020-2026"]);
    assert_eq!(
        parse_periods("2015年〜2018年、2019年〜"),
        vec!["2015-2018", "2019-"]
    );
    assert_eq!(
        parse_periods("2009年 - 2012年 2014年‐2019年"),
        vec!["2009-2012", "2014-2019"]
    );
    assert_eq!(parse_periods("2014年"), vec!["2014"]);
    assert!(parse_periods("").is_empty());
}

/// กรุ๊ปเลือดตัด 型 ออก ตัวเต็มความกว้างเป็นตัวปกติ (BUGS ข้อ 584.202 เว็บเขียน O型)
#[test]
fn blood_drops_kata_suffix() {
    assert_eq!(blood_of("O型"), "O");
    assert_eq!(blood_of(" AB型 "), "AB");
    assert_eq!(blood_of("Ａ型"), "A");
    assert_eq!(blood_of("B"), "B");
    assert_eq!(blood_of(""), "");
}
