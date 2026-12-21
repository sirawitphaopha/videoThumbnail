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
    assert_eq!(from_profile(&a, &profiles), "Kawakami Nanami");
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
