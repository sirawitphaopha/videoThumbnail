//! เทสรอบแก้สีเหลืองกลุ่มซับ (AUDIT 2026-12-12 ข้อ 61 63 · BUGS ข้อ 461.1 461.3) · แยกจาก tests.rs ที่ใกล้ 450 บรรทัด
use super::*;

/// ข้อ 61 · ช่องที่ไม่รู้จักในบรรทัด Format (MarginT MarginB ของ v4.00++) แก้บรรทัดแล้วบันทึก ค่าเดิมยังอยู่
#[test]
fn unknown_event_fields_survive_edit() {
    let fmt: Vec<String> = [
        "Layer", "Start", "End", "Style", "Name", "MarginL", "MarginR", "MarginT", "MarginB",
        "Effect", "Text",
    ]
    .iter()
    .map(ToString::to_string)
    .collect();
    let mut e = formats::parse_event_line(
        "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0012,0034,,สวัสดี",
        &fmt,
    )
    .unwrap();
    assert_eq!(
        e.extra,
        vec![
            ("MarginT".to_string(), "0012".to_string()),
            ("MarginB".to_string(), "0034".to_string())
        ]
    );
    e.text = "แก้แล้ว".into();
    assert_eq!(
        formats::write_event_line(&e, &fmt, false),
        "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0012,0034,,แก้แล้ว"
    );
}

/// ข้อ 63 · ไดรฟ์ที่ไม่มีถังขยะ ไฟล์เดิมเก็บเป็น .bak ไม่ทับไฟล์สำรองรอบก่อน
#[test]
fn backup_name_does_not_overwrite() {
    let dir = std::env::temp_dir().join(format!("ms-bak-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let t = dir.join("เรื่อง.th.srt");
    assert_eq!(backup_name(&t), dir.join("เรื่อง.th.srt.bak"));
    std::fs::write(dir.join("เรื่อง.th.srt.bak"), b"1").unwrap();
    assert_eq!(backup_name(&t), dir.join("เรื่อง.th.srt.bak2"));
    let _ = std::fs::remove_dir_all(&dir);
    // ทางบันทึกทับเช็กว่าไดรฟ์มีถังขยะก่อน ตรวจที่ซอร์ส · ตัวบันทึกย้ายไป file.rs ยุบช่องว่างก่อนค้น (BUGS ข้อ 979)
    let src = include_str!("file.rs")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    assert!(src.contains("let has_bin = crate::app::outfile::drive_is_fixed(target)"));
    assert!(src.contains("if mode == \"replace\" && !has_bin {"));
}
