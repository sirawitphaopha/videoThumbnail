//! เทสของ outfile.rs (mod trash_tests) · แยกออกจากไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

/// บันทึกฐานซ้ำในรอบเดียว ครั้งที่สองแทนที่ตรง ๆ ไม่ผ่านถังขยะ ข้อความใหม่ทุกครั้ง ไม่มีไฟล์ชั่วคราวค้าง (ผู้ช่วยตรวจทาน R2)
/// ครั้งแรกเป็นไฟล์ใหม่ (ไม่มีของเดิมให้ลงถังขยะ) ครั้งที่สองกับสามต้องไม่เรียกตัวลงถังขยะ วัดจากบันทึกการใช้งานไม่ได้ จึงวัดว่าไม่ผิดพลาดและไฟล์ถูก
#[test]
fn replace_often_second_save_replaces_in_place() {
    let dir = std::env::temp_dir().join("movie-shelf-replace-often");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let f = dir.join("db.nocr");
    for (k, t) in ["หนึ่ง", "สอง", "สาม"].iter().enumerate() {
        let part = dir.join(format!("db.nocr.{k}.partial"));
        std::fs::write(&part, t).unwrap();
        // ครั้งแรกของไฟล์นี้ในรอบ ไฟล์ยังไม่มี ไม่มีอะไรลงถังขยะ · ครั้งถัดไปแทนที่ตรง ๆ
        replace_often(&part, &f).unwrap();
        assert_eq!(std::fs::read_to_string(&f).unwrap(), *t);
        assert!(!part.exists());
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// ส่งลงถังขยะไม่สำเร็จบอกสาเหตุเป็นภาษาไทย ไม่ขึ้นแค่รหัส (BUGS ข้อ 150)
#[test]
fn trash_reasons_in_thai() {
    assert!(trash_reason(0, true).contains("ยังอยู่ที่เดิม"));
    assert!(trash_reason(0x75, false).contains("ยกเลิก"));
    assert!(trash_reason(0x78, true).starts_with("Windows ไม่อนุญาต"));
    assert!(trash_reason(0x402, true).starts_with("ที่อยู่ไฟล์ใช้ไม่ได้"));
    assert!(trash_reason(32, true).contains("ถูกเปิดอยู่ในโปรแกรมอื่น"));
    for r in [0, 0x75, 0x78, 0x7C, 0x402, 2, 5, 32] {
        assert!(!trash_reason(r, true).contains("รหัส"), "{r}");
    }
}

/// AUDIT ข้อ 46 · เหตุที่ไม่ลงถังขยะบอกตามเหตุจริง ที่อยู่ยาวเกินไม่ใช่ไดรฟ์ไม่มีถังขยะ
#[test]
fn trash_block_names_the_real_reason() {
    assert_eq!(trash_block(true, || true, 120), None);
    assert!(
        trash_block(false, || true, 120)
            .unwrap()
            .starts_with("ไม่ได้ตรวจไฟล์ใหม่")
    );
    assert!(
        trash_block(true, || false, 120)
            .unwrap()
            .starts_with("ไดรฟ์นี้ไม่มีถังขยะ")
    );
    let long = trash_block(true, || true, 300).unwrap();
    assert!(
        long.contains("ยาวเกิน") && !long.contains("ไม่มีถังขยะ"),
        "{long}"
    );
    assert!(trash_block(true, || true, 259).is_none());
    // ไม่ได้ตรวจ ไม่ต้องถามไดรฟ์
    assert!(trash_block(false, || panic!("ไม่ควรถามไดรฟ์"), 10).is_some());
}

/// AUDIT ข้อ 50 · ชื่อภาษาของแทร็กในหน้าใส่โปสเตอร์ใช้ตารางเดียวกับชั้นวาง
#[test]
fn streams_of_uses_shelf_language_names() {
    let j = serde_json::json!({ "streams": [
        { "index": 0, "codec_type": "video", "codec_name": "h264" },
        { "index": 1, "codec_type": "audio", "codec_name": "vorbis", "tags": { "language": "ger" } },
        { "index": 2, "codec_type": "audio", "codec_name": "aac", "tags": { "language": "spa" } },
        { "index": 3, "codec_type": "subtitle", "codec_name": "subrip", "tags": { "language": "dut" } },
        { "index": 4, "codec_type": "subtitle", "codec_name": "subrip", "tags": { "language": "und" } },
    ] });
    let langs: Vec<_> = streams_of(&j).into_iter().map(|s| s.lang).collect();
    assert_eq!(
        langs,
        [
            None,
            Some("เยอรมัน".into()),
            Some("สเปน".into()),
            Some("DUT".into()),
            None
        ]
    );
}

/// ครั้งแรกไม่สำเร็จ ครั้งถัดไปยังต้องลองถังขยะ ไม่ทับไฟล์เดิมตรง ๆ (BUGS ข้อ 1526)
#[test]
fn a_failed_first_save_does_not_count_as_binned() {
    let t = crate::app::testkit::TempDir::new("often-failed");
    let (part, file) = (t.path().join("db.partial"), t.path().join("db"));
    std::fs::write(&part, "ใหม่").unwrap();
    std::fs::write(&file, "ที่สอนไว้").unwrap();
    let grip = crate::app::testkit::hold_shut(&file);
    replace_often(&part, &file).unwrap_err();
    let counted = || {
        DONE.lock()
            .unwrap()
            .as_ref()
            .is_some_and(|all| all.contains(&file))
    };
    assert!(!counted());
    drop(grip);
    std::fs::write(&part, "ใหม่").unwrap();
    replace_often(&part, &file).unwrap();
    assert!(counted());
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "ใหม่");
}

#[test]
fn saving_over_leaves_one_whole_file() {
    let t = crate::app::testkit::TempDir::new("save-over");
    let file = t.path().join("ใหม่").join("ฐาน.nocr");
    for (text, whole) in [("หนึ่ง", false), ("สอง", false), ("สาม", true)] {
        save_over(&file, text.as_bytes(), whole).unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), text);
    }
    assert_eq!(std::fs::read_dir(t.path().join("ใหม่")).unwrap().count(), 1);
}

/// ไฟล์ของผู้ใช้ที่ OCR เขียนบ่อยต้องลงดิสก์ก่อนแทนที่ทุกไฟล์ ไฟดับแล้วไม่ได้ไฟล์ว่าง (BUGS ข้อ 1526)
/// พจนานุกรมกับคู่แก้คำเขียนผ่าน userdict ที่เดียว ซึ่งตัวมันเองเรียก save_over (BUGS ข้อ 1535)
#[test]
fn ocr_files_are_written_through_one_safe_way() {
    let (straight, by_dict) = ("outfile::save_over(", "ocr::userdict::write(");
    for (name, src, way) in [
        ("userdict", include_str!("../ocr/userdict.rs"), straight),
        ("nocr", include_str!("../ocr/nocr/db.rs"), straight),
        ("binocr", include_str!("../ocr/binocr/db.rs"), straight),
        (
            "ocrfix_words",
            include_str!("../ocr/ocrfix_words.rs"),
            by_dict,
        ),
        (
            "pairs",
            include_str!("../ocr/ocrfix_list/pairs.rs"),
            by_dict,
        ),
    ] {
        assert!(src.contains(way), "{name} ไม่ได้เขียนผ่าน {way}");
        assert!(!src.contains("fs::write("), "{name} เขียนเองโดยไม่รอลงดิสก์");
    }
}
