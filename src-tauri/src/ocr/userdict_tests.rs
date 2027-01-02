//! เทสของ userdict.rs (BUGS ข้อ 242.2)
use super::*;

/// เพิ่มคำอย่างเดียว แบบที่หน้าจอส่ง from ว่างมา
fn add_in(dir: &Path, file: &str, entry: &str) -> Result<(), String> {
    set_in(dir, file, "", entry)
}

#[test]
fn add_list_edit_remove_round_trip() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-userdict-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    add_in(&dir, "th_TH_user.xml", "ซากุระจัง").unwrap();
    add_in(&dir, "th_TH_user.xml", "ซากุระจัง").unwrap();
    add_in(&dir, "th_TH_user.xml", "R&D").unwrap();
    add_in(&dir, "en_names_user.xml", "Godzilla").unwrap();
    let l = list_in(&dir);
    assert_eq!(l.len(), 2);
    let w = l.iter().find(|f| f.file == "th_TH_user.xml").unwrap();
    assert_eq!((w.kind.as_str(), w.lang.as_str()), ("words", "th_TH"));
    assert_eq!(
        w.entries,
        vec!["R&D".to_string(), "ซากุระจัง".to_string()],
        "ไม่ซ้ำ และอักษร & อ่านกลับถูก"
    );
    let n = l.iter().find(|f| f.file == "en_names_user.xml").unwrap();
    assert_eq!(
        (n.kind.as_str(), n.lang.as_str(), n.entries.len()),
        ("names", "en", 1)
    );
    assert!(remove_in(&dir, "th_TH_user.xml", "R&D").unwrap());
    assert!(!remove_in(&dir, "th_TH_user.xml", "ไม่มีคำนี้").unwrap());
    assert_eq!(
        list_in(&dir)
            .iter()
            .find(|f| f.file == "th_TH_user.xml")
            .unwrap()
            .entries,
        vec!["ซากุระจัง".to_string()]
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// คำที่มี ' หรือ " ที่เขียนไว้ก่อนรุ่น 0.12.2 หรือมาจาก Subtitle Edit (ไม่แปลงสองตัวนี้) ลบและแก้ได้ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 3)
#[test]
fn removes_old_unescaped_quotes() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-userdict-q-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(
        dir.join("en_US_user.xml"),
        "<words><word>don't</word><word>say \"hi\"</word><word>keep</word></words>",
    )
    .unwrap();
    assert!(
        remove_in(&dir, "en_US_user.xml", "don't").unwrap(),
        "คำเก่าที่ไม่ได้แปลง ' ต้องลบได้"
    );
    assert!(
        remove_in(&dir, "en_US_user.xml", "say \"hi\"").unwrap(),
        "คำเก่าที่ไม่ได้แปลง \" ต้องลบได้"
    );
    assert_eq!(list_in(&dir)[0].entries, vec!["keep".to_string()]);
    // แบบที่เขียนตอนนี้ (แปลงแล้ว) ก็ยังลบได้
    add_in(&dir, "en_US_user.xml", "it's").unwrap();
    assert!(remove_in(&dir, "en_US_user.xml", "it's").unwrap());
    assert_eq!(list_in(&dir)[0].entries, vec!["keep".to_string()]);
    assert_eq!(
        entry_forms("abc"),
        vec!["abc".to_string()],
        "คำที่ไม่มีอักษรพิเศษเทียบแบบเดียว"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn only_user_files_in_folder() {
    for bad in [
        "..\\settings.json",
        "th_TH.dic",
        "a/b_user.xml",
        "C:\\x_user.xml",
        "_user.xml",
        "..user.xml",
    ] {
        assert!(!valid_file(bad), "{bad}");
    }
    for ok in ["th_TH_user.xml", "en_names_user.xml"] {
        assert!(valid_file(ok), "{ok}");
    }
}

/// AUDIT-2026-12-12 ข้อ 27 · BUGS ข้อ 438.3 ไฟล์ของผู้ใช้อ่านไม่ได้ (ไม่ใช่ UTF-8) เพิ่มคำต้องหยุด ไฟล์เดิมต้องไม่ถูกทับ · ไฟล์ยังไม่มีสร้างใหม่ได้
#[test]
fn unreadable_user_file_is_not_overwritten() {
    let dir = std::env::temp_dir().join(format!("ชั้นหนัง-userdict-bad-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).ok();
    let p = dir.join("th_TH_user.xml");
    let bad: Vec<u8> = b"<words><word>\xa1\xa2\xa3</word></words>".to_vec();
    std::fs::write(&p, &bad).ok();
    let r = add_in(&dir, "th_TH_user.xml", "ซากุระ");
    assert!(r.is_err(), "อ่านไม่ได้ต้องหยุด");
    assert_eq!(std::fs::read(&p).ok(), Some(bad), "ไฟล์เดิมต้องเหมือนเดิมทุกไบต์");
    assert!(
        read_or_new(&dir.join("ไม่มี_user.xml"), "<words></words>")
            .is_ok_and(|s| s == "<words></words>")
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// ไฟล์ว่างหรือเขียนแบบปิดในตัว เพิ่มคำแล้วต้องลงไฟล์จริง · ผิดรูปแบบต้องบอก ไม่ตอบว่าจำแล้ว (BUGS ข้อ 1526)
#[test]
fn a_word_is_really_written_or_refused() {
    let t = crate::app::testkit::TempDir::new("userdict-empty");
    let file = t.path().join("th_TH_user.xml");
    let words = || {
        super::list_in(t.path())
            .into_iter()
            .flat_map(|f| f.entries)
            .collect::<Vec<_>>()
    };
    for empty in ["", "\u{feff}\r\n", "<words/>", "<words />"] {
        std::fs::write(&file, empty).expect("เขียนไฟล์");
        add_in(t.path(), "th_TH_user.xml", "ซากุระ").expect("เพิ่มได้");
        assert_eq!(words(), ["ซากุระ"], "{empty:?}");
    }
    std::fs::write(&file, "<other></other>").expect("เขียนไฟล์");
    assert!(add_in(t.path(), "th_TH_user.xml", "ก").is_err());
    assert_eq!(
        std::fs::read_to_string(&file).expect("อ่าน"),
        "<other></other>"
    );
}

/// ตัวแก้คำระหว่างอ่านใช้ไฟล์เดียวกัน เพิ่มชื่อ คำ และคู่แก้ ต้องอยู่หลังเปิดใหม่
#[test]
fn the_reader_keeps_names_words_and_pairs() {
    let t = crate::app::testkit::TempDir::new("userdict-live");
    for (root, item) in [("names", "<name>ก</name>"), ("WholeWords", "<Word/>")] {
        let mut doc = format!("<{root}/>");
        insert_in(&mut doc, root, item).expect("แทรกได้");
        assert_eq!(doc, format!("<{root}>{item}</{root}>"));
    }
    assert!(insert_in(&mut "ว่าง".to_string(), "names", "x").is_err());
    drop(t);
}

/// คำสั่งที่รอล็อกของงานอ่าน OCR ต้องไม่รันบนเธรดหลัก หน้าต่างค้างทั้งโปรแกรม (BUGS ข้อ 1526)
#[test]
fn word_commands_do_not_freeze_the_window() {
    for src in [include_str!("userdict.rs"), include_str!("ocrjob/mod.rs")] {
        let src = src.replace('\r', "");
        assert!(!src.contains("#[tauri::command]\npub fn "));
    }
}

/// แก้คำแล้วขั้นใส่คำใหม่ล้ม คำเดิมต้องยังอยู่ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 69)
#[test]
fn an_edit_that_fails_keeps_the_old_word() {
    let t = crate::app::testkit::TempDir::new("dict-edit");
    let file = "th_TH_user.xml";
    add_in(t.path(), file, "เดิม").unwrap();
    assert!(set_in(t.path(), file, "เดิม", "  ").is_err());
    let words = || list_in(t.path()).remove(0).entries;
    assert_eq!(words(), ["เดิม"]);
    set_in(t.path(), file, "เดิม", "ใหม่").unwrap();
    assert_eq!(words(), ["ใหม่"]);
    // ไฟล์ผิดรูปแบบ ไม่มีที่ใส่คำใหม่ คำเดิมต้องไม่ถูกลบ
    let p = t.path().join("en_US_user.xml");
    std::fs::write(&p, "<w><word>old</word></w>").unwrap();
    assert!(set_in(t.path(), "en_US_user.xml", "old", "new").is_err());
    assert!(std::fs::read_to_string(&p).unwrap().contains("old"));
}

/// ไฟล์ที่อ่านไม่ได้ต้องขึ้นรายการพร้อมเหตุ ไม่ใช่หายไป (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 72)
#[test]
fn an_unreadable_dictionary_says_so() {
    let t = crate::app::testkit::TempDir::new("dict-held");
    add_in(t.path(), "th_TH_user.xml", "คำ").unwrap();
    assert_eq!(list_in(t.path())[0].error, None);
    let grip = crate::app::testkit::hold_shut(&t.path().join("th_TH_user.xml"));
    let list = list_in(t.path());
    drop(grip);
    assert_eq!(list.len(), 1);
    assert!(list[0].error.is_some() && list[0].entries.is_empty());
}
