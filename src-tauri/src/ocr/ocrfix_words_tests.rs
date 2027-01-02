//! เทสของ ocrfix_words.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn split_and_two_letter() {
    let w: Vec<String> = ["so", "proud", "of", "you", "pro", "ud"]
        .iter()
        .map(ToString::to_string)
        .collect();
    assert_eq!(split_word(&w, "soproudofyou", "eng"), "so proud of you");
    assert_eq!(split_word(&w, "Andy", "eng"), "Andy");
    assert_eq!(two_letter("eng"), "en");
    assert_eq!(two_letter("tha"), "th");
    assert_eq!(
        xml_tags(
            "<names><blacklist><name>Bill</name></blacklist><name>AT&amp;T</name></names>",
            "name"
        ),
        vec!["Bill", "AT&T"]
    );
}

/// รายชื่อกับคำของ Subtitle Edit ภาษาอังกฤษที่แนบมา
#[test]
fn english_lists_load() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools/ocr/Dictionaries");
    if !dir.join("en_names.xml").exists() {
        return;
    }
    let tmp = std::env::temp_dir().join("movie-shelf-ocrfix-words");
    let w = WordLists::load(&dir, &tmp, "en_US");
    assert!(w.has_name("Aarav"));
    assert!(!w.has_name("Bill"), "Bill อยู่บัญชีดำ");
    assert!(w.has_user_word("'cause"));
    assert!(w.has_name_extended("AARAV", ""));
    assert!(load_abbreviations(&dir, "en_US").contains("mr."));
    assert!(load_split_list(&dir, "eng", &w.all_names()).len() > 1000);
}

/// เขียนไฟล์ไม่ได้ ใช้ในงานได้เลย แล้วกดเพิ่มซ้ำต้องลองเขียนอีก ไม่ตอบว่ามีแล้ว (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 69)
#[test]
fn a_word_that_was_not_written_is_tried_again() {
    let t = crate::app::testkit::TempDir::new("dict-retry");
    let (bundled, user) = (t.path().join("a"), t.path().join("b"));
    std::fs::create_dir_all(&user).unwrap();
    let mut w = WordLists::load(&bundled, &user, "en_US");
    let (words, names) = (user.join("en_US_user.xml"), w.names.user_file.clone());
    for f in [&words, &names] {
        std::fs::create_dir_all(f.parent().unwrap()).unwrap();
        std::fs::write(f, "<names></names><words></words>").unwrap();
    }
    let grips = [&words, &names].map(|f| crate::app::testkit::hold_shut(f));
    assert!(w.add_user_word("zorbix").is_err());
    assert!(w.user_words.contains("zorbix"), "ใช้ในงานนี้แล้ว");
    assert!(w.add_name("Zorbina").is_err());
    drop(grips);
    assert_eq!(w.add_user_word("zorbix"), Ok(true));
    assert_eq!(w.add_user_word("zorbix"), Ok(false));
    assert_eq!(w.add_name("Zorbina"), Ok(true));
    assert!(std::fs::read_to_string(&words).unwrap().contains("zorbix"));
    assert!(std::fs::read_to_string(&names).unwrap().contains("Zorbina"));
}
