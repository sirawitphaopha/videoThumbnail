//! เทสลำดับชื่อนักแสดงที่ยืนยันแล้ว (BUGS ข้อ 584.189)

use std::collections::BTreeMap;

use super::{Ordered, Table, apply, order_key, ordered};
use crate::app::javmeta::Actress;

fn one(roman: &str, kanji: &str) -> Ordered {
    Ordered {
        roman: roman.into(),
        kanji: kanji.into(),
    }
}

fn table() -> Table {
    BTreeMap::from([(
        order_key("Nanase Alice"),
        vec![one("Nanase Alice", "七瀬アリス")],
    )])
}

/// สองลำดับได้กุญแจเดียวกัน ไม่สนตัวพิมพ์
#[test]
fn key_ignores_order_and_case() {
    assert_eq!(order_key("Alice Nanase"), order_key("nanase  ALICE"));
    assert_ne!(order_key("Alice Nanase"), order_key("Alice Nanami"));
    // ขีดเสียงยาวยุบก่อน (Gemini รอบสอง BUGS ข้อ 584.239)
    assert_eq!(order_key("Satō Shiori"), order_key("Shiori Sato"));
}

/// ชื่อชื่อต้นก่อนกลับเป็นนามสกุลก่อน ชื่อที่ถูกแล้ว ชื่อคำเดียว ชื่อคนอื่น ไม่แตะ
#[test]
fn ordered_only_swaps_known_names() {
    let t = table();
    assert_eq!(
        ordered(&t, "Alice Nanase", "").as_deref(),
        Some("Nanase Alice")
    );
    assert_eq!(ordered(&t, "Nanase Alice", ""), None);
    assert_eq!(ordered(&t, "Alice", ""), None);
    assert_eq!(ordered(&t, "Hatano Yui", ""), None);
}

/// เรียงทั้งรายการ ช่องโรมัน ช่องชื่อ คุนเรตามไปด้วย ชื่อญี่ปุ่นไม่แตะ ไม่เพิ่มชื่ออื่น
#[test]
fn apply_fixes_romaji_name_and_kunrei() {
    let mut list = vec![
        Actress {
            name: "Alice Nanase".into(),
            romaji: "Alice Nanase".into(),
            kanji: "七瀬アリス".into(),
            ..Default::default()
        },
        Actress {
            name: "Hatano Yui".into(),
            romaji: "Hatano Yui".into(),
            ..Default::default()
        },
    ];
    assert!(apply(&mut list, &table()));
    assert_eq!(
        (
            list[0].romaji.as_str(),
            list[0].name.as_str(),
            list[0].kanji.as_str()
        ),
        ("Nanase Alice", "Nanase Alice", "七瀬アリス")
    );
    assert!(list[0].aliases.is_empty(), "ชื่อสลับลำดับไม่ใช่ชื่ออื่น");
    assert_eq!(list[1].romaji, "Hatano Yui");
    assert!(!apply(&mut list, &table()), "รอบสองไม่มีอะไรเปลี่ยน");
}

/// คนละคนที่ชื่อสลับกันพอดี คันจิต่าง ไม่โดนกลับตาม · ไม่มีคันจิและมีหลายคนในกุญแจเดียว ไม่เดา (แคลร์ตรวจโค้ดตัวเองเจอ BUGS ข้อ 584.208.2)
#[test]
fn different_person_with_swapped_name_is_left_alone() {
    let t: Table = BTreeMap::from([(order_key("Aoi Rena"), vec![one("Aoi Rena", "葵玲奈")])]);
    assert_eq!(
        ordered(&t, "Rena Aoi", "葵玲奈").as_deref(),
        Some("Aoi Rena")
    );
    assert_eq!(ordered(&t, "Rena Aoi", "青井れな"), None, "คันจิต่าง คนละคน");
    assert_eq!(
        ordered(&t, "Rena Aoi", "").as_deref(),
        Some("Aoi Rena"),
        "ไม่มีคันจิ กุญแจนี้มีคนเดียว"
    );
    let two: Table = BTreeMap::from([(
        order_key("Aoi Rena"),
        vec![one("Aoi Rena", "葵玲奈"), one("Rena Aoi", "青井れな")],
    )]);
    assert_eq!(
        ordered(&two, "Aoi Rena", ""),
        None,
        "ไม่มีคันจิ สองคนในกุญแจเดียว ไม่เดา"
    );
    assert_eq!(
        ordered(&two, "Aoi Rena", "青井れな").as_deref(),
        Some("Rena Aoi")
    );
    assert_eq!(
        ordered(&two, "Rena Aoi", "葵玲奈").as_deref(),
        Some("Aoi Rena")
    );
}

/// ชื่อที่ผู้ใช้ตรึงไว้เอง ตารางลำดับไม่มีสิทธิ์กลับ (AUDIT รอบ 1 ข้อ 113 · BUGS ข้อ 1533)
#[test]
fn a_name_the_user_fixed_keeps_its_order() {
    let alice = |fixed| Actress {
        name: "Alice Nanase".into(),
        romaji: "Alice Nanase".into(),
        kanji: "七瀬アリス".into(),
        fixed,
        ..Default::default()
    };
    let mut list = vec![alice(true), alice(false)];
    assert!(apply(&mut list, &table()));
    assert_eq!(list[0], alice(true));
    assert_eq!(list[1].name, "Nanase Alice");
}
