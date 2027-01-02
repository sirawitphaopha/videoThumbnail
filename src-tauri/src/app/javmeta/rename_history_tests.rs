//! เทสประวัติการเปลี่ยนชื่อหลายชุด (AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4 · rename_history.rs)
use super::*;

fn b(id: &str, n: usize) -> Batch {
    Batch {
        id: id.into(),
        at: format!("t{id}"),
        pairs: (0..n)
            .map(|i| {
                (
                    format!("C:\\a\\old{id}-{i}.mkv"),
                    format!("C:\\a\\new{id}-{i}.mkv"),
                )
            })
            .collect(),
    }
}

#[test]
fn picks_latest_or_the_chosen_batch() {
    let h = vec![b("1", 2), b("2", 0), b("3", 1)];
    assert_eq!(pick_index(&h, None), Some(2), "ไม่ระบุ ได้ชุดล่าสุด");
    assert_eq!(pick_index(&h, Some("1")), Some(0), "เลือกชุดเก่าได้");
    assert_eq!(pick_index(&h, Some("2")), None, "ชุดที่ย้อนหมดแล้วเลือกไม่ได้");
    assert_eq!(pick_index(&h, Some("9")), None);
    assert_eq!(
        pick_index(&[b("1", 1), b("2", 0)], None),
        Some(0),
        "ชุดท้ายว่าง ข้ามไปชุดก่อน"
    );
}

#[test]
fn history_lists_newest_first_with_file_names() {
    let info = info_of(&[b("1", 2), b("2", 0), b("3", 1)]);
    assert_eq!(
        info.iter().map(|i| i.id.as_str()).collect::<Vec<_>>(),
        vec!["3", "1"]
    );
    assert_eq!(info[1].files, 2);
    assert_eq!(info[1].first_from, "old1-0.mkv", "ขึ้นแค่ชื่อไฟล์ ไม่ใช่ที่อยู่เต็ม");
    assert_eq!(info[1].first_to, "new1-0.mkv");
}

#[test]
fn keeps_at_most_keep_batches_and_drops_empty() {
    let mut h: Vec<Batch> = (0..KEEP + 5).map(|i| b(&i.to_string(), 1)).collect();
    h.insert(20, b("empty", 0));
    tidy(&mut h);
    assert_eq!(h.len(), KEEP);
    assert_eq!(h.first().map(|x| x.id.as_str()), Some("5"), "ชุดเก่าสุดหลุดก่อน");
    assert!(!h.iter().any(|x| x.id == "empty"));
}

#[test]
fn ids_are_unique_within_the_same_second() {
    let at = "2026-12-12 10:20:30";
    let mut h = vec![];
    let a = new_id(at, &h);
    h.push(Batch {
        id: a.clone(),
        ..Default::default()
    });
    let c = new_id(at, &h);
    h.push(Batch {
        id: c.clone(),
        ..Default::default()
    });
    assert_eq!(a, "20261212102030");
    assert_eq!(c, "20261212102030-2");
    assert_eq!(new_id(at, &h), "20261212102030-3");
}

#[test]
fn old_single_undo_file_becomes_the_first_batch_once() {
    let mut h = vec![b("x", 1)];
    assert!(absorb_legacy(&mut h, vec![("a".into(), "b".into())]));
    assert_eq!(h[0].id, "legacy");
    assert_eq!(h[0].pairs, vec![("a".to_string(), "b".to_string())]);
    assert!(
        !absorb_legacy(&mut h, vec![("c".into(), "d".into())]),
        "ไม่ย้ายซ้ำ"
    );
    assert!(!absorb_legacy(&mut vec![], vec![]), "ไฟล์เดิมว่างไม่สร้างชุด");
}

#[test]
fn csv_quotes_commas_and_quotes() {
    assert_eq!(csv_line(&["a", "b"]), "a,b\r\n");
    assert_eq!(
        csv_line(&["C:\\x, y.mkv", "say \"hi\""]),
        "\"C:\\x, y.mkv\",\"say \"\"hi\"\"\"\r\n"
    );
}

#[test]
fn log_file_gets_bom_and_header_once() {
    let dir = std::env::temp_dir().join(format!("mk-renlog-{}", std::process::id()));
    let _ = fs::create_dir_all(&dir);
    let p = dir.join("log.csv");
    let _ = fs::remove_file(&p);
    let row = |n: &str| {
        [
            String::from("t"),
            String::from("1"),
            String::from("เปลี่ยนชื่อ"),
            format!("{n}.mkv"),
            format!("{n}-new.mkv"),
        ]
    };
    append_log(&p, &[row("a")]);
    append_log(&p, &[row("b")]);
    let text = fs::read_to_string(&p).unwrap_or_default();
    let _ = fs::remove_dir_all(&dir);
    assert!(text.starts_with('\u{feff}'), "Excel อ่านภาษาไทยถูกต้องมี BOM");
    assert_eq!(text.matches("เวลา,ชุด").count(), 1, "หัวตารางครั้งเดียว");
    assert!(text.contains("a.mkv,a-new.mkv") && text.contains("b.mkv,b-new.mkv"));
}

/// ข้อ 535 ไฟล์บันทึกที่มีอยู่แต่ว่าง 0 ไบต์ ต้องได้ BOM กับหัวตาราง · สร้างโฟลเดอร์แม่ให้
#[test]
fn append_log_writes_header_into_empty_file() {
    use super::{LOG_HEAD, append_log};
    let d = std::env::temp_dir().join(format!("ชั้นหนัง-renlog-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    let p = d.join("sub").join("log.csv");
    std::fs::create_dir_all(p.parent().expect("มีโฟลเดอร์แม่")).expect("สร้างโฟลเดอร์ได้");
    std::fs::write(&p, b"").expect("สร้างไฟล์ว่างได้");
    append_log(
        &p,
        &[[
            "t".into(),
            "1".into(),
            "เปลี่ยนชื่อ".into(),
            "a".into(),
            "b".into(),
        ]],
    );
    let s = std::fs::read_to_string(&p).expect("อ่านได้");
    assert!(
        s.starts_with('\u{feff}') && s.contains(LOG_HEAD[0]),
        "ไฟล์ว่างได้หัวตาราง {s:?}"
    );
    let q = d.join("new").join("deep").join("log.csv");
    append_log(
        &q,
        &[[
            "t".into(),
            "1".into(),
            "ย้อนกลับ".into(),
            "b".into(),
            "a".into(),
        ]],
    );
    assert!(q.exists(), "สร้างโฟลเดอร์แม่ให้");
    let _ = std::fs::remove_dir_all(&d);
}

/// จดก่อนย้าย แล้วแก้ให้เหลือเฉพาะที่ย้ายได้จริง (BUGS ข้อ 1526)
#[test]
fn pairs_are_noted_first_then_trimmed_to_what_happened() {
    let t = crate::app::testkit::TempDir::new("rename-hist");
    let file = t.path().join("h.json");
    let pair = |n: &str| (format!("{n}.mkv"), format!("NEW-{n}.mkv"));
    let pairs = [pair("a"), pair("b")];
    add_pairs(&file, "1", "เวลา", &pairs).expect("จดได้");
    let read = || -> Vec<Batch> {
        super::super::jsonfile::load(&file).expect("อ่านได้").data
    };
    assert_eq!(read()[0].pairs, pairs);
    trim_pairs(&file, "1", &pairs, &pairs[..1]);
    assert_eq!(read()[0].pairs, pairs[..1]);
    add_pairs(&file, "1", "เวลา", &[pair("c")]).expect("จดได้");
    assert_eq!(read()[0].pairs, [pair("a"), pair("c")]);
}

/// ตารางเปิดค้างใน Excel เขียนต่อท้ายไม่ได้ ต้องรู้ว่าเขียนไม่ได้ ไม่ใช่เงียบ (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 114)
#[test]
fn a_table_held_by_excel_is_reported() {
    let t = crate::app::testkit::TempDir::new("rename-csv");
    let file = t.path().join("log.csv");
    let row = ["t", "1", "เปลี่ยน", "a.mkv", "b.mkv"].map(String::from);
    write_rows(&file, std::slice::from_ref(&row)).unwrap();
    let grip = crate::app::testkit::hold_shut(&file);
    assert!(write_rows(&file, std::slice::from_ref(&row)).is_err());
    drop(grip);
    assert_eq!(std::fs::read_to_string(&file).unwrap().lines().count(), 2);
}
