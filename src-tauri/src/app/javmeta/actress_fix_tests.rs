//! เทสชื่อนักแสดงที่ผู้ใช้แก้เอง (BUGS ข้อ 1437) · ชื่อสมมติทั้งหมด
use super::*;

fn named(roman: &str, kanji: &str, kana: &str) -> Named {
    Named {
        roman: roman.into(),
        kanji: kanji.into(),
        kana: kana.into(),
    }
}

fn act(roman: &str, kanji: &str) -> Actress {
    Actress {
        name: roman.into(),
        romaji: roman.into(),
        kanji: kanji.into(),
        ..Default::default()
    }
}

/// แก้จากชื่อที่ไม่มีคันจิ ได้ครบสามช่อง · เรื่องที่ดึงใหม่ได้ชื่อเดิมหรือสลับลำดับก็แก้ให้
#[test]
fn fills_every_field_and_survives_refetch() {
    let mut t = vec![];
    let new = named("Mihon Hanako", "見本花子", "みほんはなこ");
    remember(&mut t, &named("Mihonn Hana", "", ""), &new);
    let mut l = vec![
        act("Mihonn Hana", ""),
        act("Hana Mihonn", ""),
        act("Other Person", ""),
    ];
    assert!(apply(&mut l, &t));
    for a in &l[..2] {
        assert_eq!(
            (
                a.name.as_str(),
                a.romaji.as_str(),
                a.kanji.as_str(),
                a.kana.as_str()
            ),
            ("Mihon Hanako", "Mihon Hanako", "見本花子", "みほんはなこ")
        );
        assert!(a.fixed);
    }
    assert_eq!(l[2], act("Other Person", ""));
    assert!(!apply(&mut l, &t), "แก้ซ้ำไม่มีอะไรเปลี่ยน");
}

/// เว็บส่งคันจิเดียวกันมากับโรมันแบบอื่น ใช้ชื่อที่แก้ไว้ · คันจิต่างคือคนละคน ไม่แตะ
#[test]
fn kanji_decides_who_it_is() {
    let mut t = vec![];
    let new = named("Mihon Hanako", "見本花子", "");
    remember(&mut t, &named("Mihon Hana", "見本花子", ""), &new);
    let mut l = vec![
        act("Mihonhana", "見本 花子"),
        act("Mihon Hanako", "見本華子"),
    ];
    apply(&mut l, &t);
    assert_eq!(l[0].romaji, "Mihon Hanako");
    assert_eq!(l[1], act("Mihon Hanako", "見本華子"));
}

/// เว็บส่งมาแต่ชื่อโรมัน ตรงกับคนที่แก้ไว้ซึ่งมีคันจิ ไม่เติมคันจิให้ อาจเป็นคนละคน (BUGS ข้อ 1528)
#[test]
fn a_roman_name_alone_never_gets_someone_elses_kanji() {
    let mut t = vec![];
    let new = named("Mihon Hanako", "見本花子", "みほんはなこ");
    remember(&mut t, &named("Mihon Hana", "見本花子", ""), &new);
    let web = [act("Mihon Hanako", ""), act("Mihon Hana", "")];
    let mut l = web.to_vec();
    assert!(!apply(&mut l, &t));
    assert_eq!(l, web);
}

/// ช่องที่เว้นว่างไม่ลบของเดิม · ช่องชื่อที่เก็บเป็นคันจิยังเป็นคันจิ
#[test]
fn blank_fields_keep_what_was_there() {
    let mut a = act("Mihon Hana", "見本花子");
    a.name = "見本花子".into();
    a.kana = "みほんはなこ".into();
    let t = [Fixed {
        now: named("Mihon Hanako", "見本花子", ""),
        was: vec![],
    }];
    let mut l = vec![a];
    apply(&mut l, &t);
    assert_eq!(l[0].name, "見本花子");
    assert_eq!(l[0].kana, "みほんはなこ");
    assert_eq!(l[0].kunrei, "Mihon Hanako");
}

/// แก้หลายรอบเป็นคนเดียว · แก้กลับเป็นชื่อแรกได้ ไม่วนแก้ตัวเอง
#[test]
fn editing_again_continues_the_same_person() {
    let (a, b, c) = (
        named("A Mihon", "", ""),
        named("B Mihon", "", ""),
        named("C Mihon", "", ""),
    );
    let mut t = vec![];
    remember(&mut t, &a, &b);
    remember(&mut t, &b, &c);
    assert_eq!(t.len(), 1);
    assert_eq!(t[0].was, vec![a.clone(), b.clone()]);
    remember(&mut t, &c, &a);
    assert_eq!(t.len(), 1);
    assert_eq!((&t[0].now, &t[0].was), (&a, &vec![b, c]));
}
