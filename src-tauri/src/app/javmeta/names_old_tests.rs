//! เทสตัวตัดชื่อเก่าในวงเล็บ (BUGS ข้อ 985.1)
use super::*;

fn act(kanji: &str, kana: &str, romaji: &str) -> Actress {
    Actress {
        name: kanji.into(),
        kanji: kanji.into(),
        kana: kana.into(),
        romaji: romaji.into(),
        ..Default::default()
    }
}

/// ชื่อโรมันที่เว็บให้มาเป็นของชื่อเก่า ต้องอ่านใหม่จากคานะของชื่อหลัก ชื่อเก่าไปอยู่ชื่ออื่นทั้งญี่ปุ่นและโรมัน
#[test]
fn old_name_moves_to_aliases() {
    let mut a = act(
        "美谷朱音（美谷朱里）",
        "みたにあかね（みたにあかり）",
        "Mitani Akari",
    );
    clean(&mut a);
    assert_eq!(a.kanji, "美谷朱音");
    assert_eq!(a.name, "美谷朱音");
    assert_eq!(a.kana, "みたにあかね");
    assert_eq!(a.romaji, "Mitani Akane");
    assert_eq!(a.aliases, ["美谷朱里", "Mitani Akari"]);
}

/// ชื่อเป็นตัวอังกฤษอยู่แล้วใช้ตามที่เขียน
#[test]
fn latin_main_name_stays() {
    let mut a = act("Nia（伊東める）", "にあ（いとうめる）", "Itou Meru");
    clean(&mut a);
    assert_eq!(a.romaji, "Nia");
    assert_eq!(a.kanji, "Nia");
    assert!(a.aliases.contains(&"伊東める".to_string()));
}

/// เว็บไม่ให้คานะ ใช้ชื่อโรมันนอกวงเล็บ
#[test]
fn without_kana_uses_romaji_parens() {
    let mut a = act("", "", "Rin Kuramochi (Sakura Mochizuki)");
    clean(&mut a);
    assert_eq!(a.romaji, "Rin Kuramochi");
    assert_eq!(a.aliases, ["Sakura Mochizuki"]);
}

/// ไม่มีวงเล็บต้องเหมือนเดิมทุกช่อง ตัดซ้ำสองรอบได้ผลเท่ารอบเดียว
#[test]
fn untouched_without_parens_and_idempotent() {
    let plain = act("夏目彩春", "なつめいろは", "Iroha Natsume");
    let mut a = plain.clone();
    clean(&mut a);
    assert_eq!(a, plain);
    let mut b = act(
        "川上ゆう（森野雫）",
        "かわかみゆう（もりのしずく）",
        "Yu Kawakami (Shizuku Morino)",
    );
    clean(&mut b);
    let once = b.clone();
    clean(&mut b);
    assert_eq!(b, once);
    assert!(once.aliases.contains(&"森野雫".to_string()));
}
