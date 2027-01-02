//! เทสของ actlog_view.rs (BUGS ข้อ 241.7)
use super::*;

#[test]
fn parses_new_and_old_lines() {
    let r = parse_line("2026-12-07 13:05:09  กด  ปุ่ม บันทึก  หน้า ตั้งค่า").unwrap();
    assert_eq!(
        (r.kind.as_str(), r.what.as_str(), r.detail.as_str()),
        ("กด", "ปุ่ม บันทึก", "หน้า ตั้งค่า")
    );
    // บรรทัดเก่าก่อน 7 ธ.ค. 2569 ไม่มีชนิด นับเป็น งาน
    let o = parse_line("2026-11-12 23:05:09  ลงถังขยะ  D:\\หนัง\\a-poster.jpg").unwrap();
    assert_eq!(
        (o.kind.as_str(), o.what.as_str(), o.detail.as_str()),
        ("งาน", "ลงถังขยะ", "D:\\หนัง\\a-poster.jpg")
    );
    let e = parse_line("2026-12-07 13:05:09  ระบบ  เปิดโปรแกรม").unwrap();
    assert_eq!(
        (e.kind.as_str(), e.what.as_str(), e.detail.as_str()),
        ("ระบบ", "เปิดโปรแกรม", "")
    );
    assert!(parse_line("").is_none() && parse_line("สั้น").is_none());
}

/// เปิดหัวข้อบันทึกซ้ำ อ่านเฉพาะบรรทัดที่เพิ่ม ต่อหน้าของเดิมแล้วต้องเท่ากับอ่านทั้งไฟล์ (BUGS ข้อ 693.2)
#[test]
fn reads_only_new_rows() {
    let line = |n: usize| format!("2026-12-19 13:05:{n:02}  กด  ปุ่ม {n}  หน้า ตั้งค่า\n");
    let old: String = (0..5).map(line).collect();
    let all: String = (0..8).map(line).collect();
    let what = |v: &[LogRow]| v.iter().map(|r| r.what.clone()).collect::<Vec<_>>();
    let first = what(&rows_after(&old, 0));
    let add = what(&rows_after(&all, first.len()));
    assert_eq!(add, vec!["ปุ่ม 7", "ปุ่ม 6", "ปุ่ม 5"]);
    assert_eq!([add, first].concat(), what(&rows_after(&all, 0)));
    assert!(rows_after(&all, 99).is_empty());
}

#[test]
fn days_sort_newest_first_month_files_last() {
    let mut v = vec![
        "2026-11.log",
        "2026-12-07.log",
        "2026-12.log",
        "2026-12-06.log",
    ];
    v.sort_by_key(|n| std::cmp::Reverse(day_key(n)));
    assert_eq!(
        v,
        vec![
            "2026-12-07.log",
            "2026-12-06.log",
            "2026-12.log",
            "2026-11.log"
        ]
    );
}

#[test]
fn rejects_paths_outside_log_names() {
    for bad in [
        "..\\..\\Windows\\win.ini",
        "C:\\Windows\\win.ini",
        "settings.json",
        "2026-12-07.txt",
    ] {
        assert!(path_of(bad).is_err(), "{bad}");
    }
}

/// ไดรฟ์เต็มหรือไฟดับระหว่างจด ตัวไทยขาดกลางตัว บรรทัดอื่นของวันนั้นต้องยังอ่านได้ (BUGS ข้อ 1534)
#[test]
fn one_torn_letter_does_not_hide_the_whole_day() {
    let dir = crate::app::testkit::TempDir::new("actlog-torn");
    let file = dir.path().join("2026-12-07.log");
    let mut raw = "2026-12-07 10:00:00  งาน  ให้ดาว  a\n2026-12-07 10:00:01  งาน  ลบ"
        .as_bytes()
        .to_vec();
    raw.truncate(raw.len() - 1);
    std::fs::write(&file, raw).unwrap();
    let rows = rows_after(&text_of(&file).unwrap(), 0);
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[1].what, "ให้ดาว");
}
