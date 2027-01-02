//! เทสตัวเลือกรุ่นตัวแปลงชื่อฝั่ง Rust (BUGS ข้อ 954)

use std::collections::BTreeMap;

use super::{from_profile, read_one, rust_ver};
use crate::app::javmeta::Actress;
use crate::app::javmeta::actress_profile::{ActressProfile, AliasNote};

fn actress(kanji: &str, kana: &str, romaji: &str) -> Actress {
    Actress {
        name: kanji.into(),
        kanji: kanji.into(),
        kana: kana.into(),
        romaji: romaji.into(),
        ..Default::default()
    }
}

/// ค่าตั้งฝั่ง Rust ได้เลขรุ่น ฝั่ง TS กับค่าแปลกไม่ได้
#[test]
fn rust_ver_only_rs1_to_rs4() {
    assert_eq!(rust_ver("rs1"), Some(1));
    assert_eq!(rust_ver("rs4"), Some(4));
    assert_eq!(rust_ver("ts2"), None, "รุ่นฝั่ง TS หน้าจอทำเอง");
    assert_eq!(rust_ver("rs5"), None);
    assert_eq!(rust_ver(""), None);
}

/// รุ่น 4 ใช้ชื่อในบันทึกชื่อที่คานะตรงของประวัติ minnano-av ก่อนชื่อโรมันของประวัติ
#[test]
fn v4_prefers_alias_note_with_same_kana() {
    let mut profiles = BTreeMap::new();
    profiles.insert(
        "x".to_string(),
        ActressProfile {
            kanji: "川上奈々美".into(),
            roman: "Wrong Name".into(),
            alias_notes: vec![AliasNote {
                name: "川上奈々美".into(),
                kana: "かわかみななみ".into(),
                roman: "Kawakami Nanami".into(),
                note: String::new(),
            }],
            ..Default::default()
        },
    );
    let a = actress("川上奈々美", "カワカミナナミ", "Nanami Kawakami");
    assert_eq!(
        from_profile(&a, &profiles),
        Some(("かわかみななみ", "Kawakami Nanami"))
    );
    assert_eq!(read_one(4, &a, &profiles), "Kawakami Nanami");
}

/// รุ่น 4 ไม่มีประวัติของคนนี้ ใช้รุ่น 3 แปลงจากคานะ ได้นามสกุลก่อน
#[test]
fn v4_without_profile_falls_back_to_v3() {
    let a = actress("夏目彩春", "なつめいろは", "Iroha Natsume");
    let got = read_one(4, &a, &BTreeMap::new());
    assert_eq!(got, read_one(3, &a, &BTreeMap::new()));
    assert_eq!(got, "Natsume Iroha");
}

/// ไม่มีคานะ แปลงไม่ได้ ได้ค่าว่าง ชื่อเดิมไม่ถูกแตะ
#[test]
fn no_kana_gives_empty() {
    let a = actress("夏目彩春", "", "Iroha Natsume");
    assert_eq!(read_one(2, &a, &BTreeMap::new()), "");
}

fn one_profile(kanji: &str, kana: &str, roman: &str) -> BTreeMap<String, ActressProfile> {
    BTreeMap::from([(
        "x".to_string(),
        ActressProfile {
            kanji: kanji.into(),
            kana: kana.into(),
            roman: roman.into(),
            ..Default::default()
        },
    )])
}

/// เว็บไม่ให้คานะ ใช้คานะจากประวัติ 芹沢恋 เป็น Ren ไม่ใช่ Rin ตามที่ r18.dev เขียน (BUGS ข้อ 985.1)
#[test]
fn missing_kana_comes_from_profile() {
    let p = one_profile("芹沢恋", "せりざわれん", "Serizawa Ren");
    let a = actress("芹沢恋", "", "Serizawa Rin");
    assert_eq!(read_one(2, &a, &p), "Serizawa Ren");
    assert_eq!(read_one(4, &a, &p), "Serizawa Ren");
}

/// ชื่อโรมันที่มินนาโนพิมพ์ผิดหรือสลับลำดับ ไม่ใช้ แปลงจากคานะแทน (BUGS ข้อ 985.1)
#[test]
fn v4_rejects_roman_that_does_not_match_kana() {
    let p = one_profile("如月ゆの", "きさらぎゆの", "Ksaragi Yuno");
    let a = actress("如月ゆの", "きさらぎゆの", "Yuno Kisaragi");
    assert_eq!(read_one(4, &a, &p), "Kisaragi Yuno");
    let p = one_profile("水川スミレ", "みずかわすみれ", "Sumire Mizukawa");
    let a = actress("水川スミレ", "みずかわすみれ", "Sumire Mizukawa");
    assert_eq!(read_one(4, &a, &p), "Mizukawa Sumire");
}

/// ชื่อฝรั่งคั่นจุด ไม่แปลงกลับจากคานะ (BUGS ข้อ 985.1)
#[test]
fn foreign_name_keeps_site_spelling() {
    let p = one_profile("ジューン・ラブジョイ", "じゅーんらぶじょい", "June Lovejoy");
    let a = actress("ジューン・ラブジョイ", "じゅーんらぶじょい", "Lovejoy June");
    assert_eq!(read_one(4, &a, &p), "June Lovejoy");
    assert_eq!(read_one(2, &a, &p), "", "รุ่นอื่นคงชื่อเดิม");
}

/// มินนาโนพิมพ์ตัวเล็กมาบางคน ขึ้นต้นด้วยตัวใหญ่ทุกคำ (BUGS ข้อ 1163)
#[test]
fn v4_capitalises_every_word() {
    let p = one_profile("岬ななみ", "みさきななみ", "misaki nanami");
    let a = actress("岬ななみ", "みさきななみ", "");
    assert_eq!(read_one(4, &a, &p), "Misaki Nanami");
    let p = one_profile("森沢かな", "もりさわかな", "Morisawa kana");
    let a = actress("森沢かな", "もりさわかな", "");
    assert_eq!(read_one(4, &a, &p), "Morisawa Kana");
}

/// มินนาโนแบ่งคำต่างจากเว็บอื่นทั้งที่ตัวอักษรตรงกัน ใช้การแบ่งของเว็บอื่น · ไม่มีเว็บอื่นให้เทียบใช้ของมินนาโน (BUGS ข้อ 1163)
#[test]
fn v4_follows_the_split_other_sites_use() {
    let p = one_profile("古知亜美莉", "こちあみり", "Kochia Miri");
    let a = actress("古知亜美莉", "こちあみり", "Amiri Kochi");
    assert_eq!(read_one(4, &a, &p), "Kochi Amiri");
    let a = actress("古知亜美莉", "こちあみり", "");
    assert_eq!(read_one(4, &a, &p), "Kochia Miri");
}

/// ชื่อที่ใช้ตามประวัติ minnano-av ตัดเสียงยาวเหมือนชื่อที่แปลงจากคานะ (BUGS ข้อ 1424.3)
#[test]
fn v4_drops_long_vowels() {
    let p = one_profile("大場ゆい", "おおばゆい", "Ooba Yui");
    let a = actress("大場ゆい", "おおばゆい", "Yui Ooba");
    assert_eq!(read_one(4, &a, &p), "Oba Yui");
    assert_eq!(read_one(2, &a, &p), "Oba Yui");
}

/// สองคนใช้คันจิเดียวกันแต่อ่านต่างกัน ไม่เดาว่าเป็นใคร · อ่านเหมือนกันยังใช้ได้ (AUDIT รอบ 1 ข้อ 113 · BUGS ข้อ 1533)
#[test]
fn same_kanji_read_two_ways_is_not_guessed() {
    let a = actress("川上奈々美", "", "");
    let mut profiles = one_profile("川上奈々美", "かわかみななみ", "Kawakami Nanami");
    let mut other = profiles["x"].clone();
    profiles.insert("y".into(), other.clone());
    assert!(from_profile(&a, &profiles).is_some());
    other.roman = "Kawakami Namami".into();
    profiles.insert("y".into(), other);
    assert_eq!(from_profile(&a, &profiles), None);
}
