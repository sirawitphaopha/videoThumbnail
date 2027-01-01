//! เทสของ covers_store.rs (BUGS ข้อ 1448)
use super::*;

/// ยกเลิกการดึง ลบเฉพาะปกที่เพิ่งเตรียมของรหัสที่สั่ง ปกเก่า ปกที่จับคู่หรือยืนยันแล้ว และรหัสอื่นอยู่ครบ
#[test]
fn drop_fresh_keeps_old_linked_and_confirmed() {
    let rec = |code: &str, at: u64, linked: bool, confirmed: bool| {
        let r = CoverRec {
            code: code.into(),
            at,
            linked,
            confirmed,
            ..Default::default()
        };
        (code.to_string(), r)
    };
    let mut all = BTreeMap::from([
        rec("NEW-1", 100, false, false),
        rec("OLD-1", 99, false, false),
        rec("LINK-1", 100, true, false),
        rec("SURE-1", 100, false, true),
        rec("OTHER-1", 100, false, false),
    ]);
    let codes = ["new-1 ", "OLD-1", "LINK-1", "SURE-1", "NONE-1"].map(String::from);
    assert!(drop_fresh(&mut all, &codes, 100));
    let left: Vec<&str> = all.keys().map(String::as_str).collect();
    assert_eq!(left, ["LINK-1", "OLD-1", "OTHER-1", "SURE-1"]);
    assert!(!drop_fresh(&mut all, &codes, 100), "ไม่มีอะไรเปลี่ยน ไม่เขียนไฟล์");
}

fn row(code: &str, x: f32) -> CoverRec {
    CoverRec {
        code: code.into(),
        digital: Some(format!("{code}.jpg")),
        dvd: Some(format!("{code}-dvd.jpg")),
        chosen: "digital".into(),
        x,
        w: 0.47,
        method: "auto".into(),
        movie_id: "m1".into(),
        movie_ids: vec!["m1".into()],
        ..Default::default()
    }
}

/// คิวดึงอ่านแถวไปแล้วโหลดรูปอยู่ คนครอปเรื่องเดียวกัน กรอบของคนต้องอยู่ ไม่โดนกรอบที่ระบบเดาทับ (BUGS ข้อ 1526)
#[test]
fn a_crop_made_while_preparing_survives() {
    let seen = row("ABC-001", 0.52);
    let mut now = seen.clone();
    (now.x, now.method, now.confirmed) = (0.55, "manual".into(), true);
    let mut made = row("ABC-001", 0.50);
    merge_prepared(Some(&seen), &now, &mut made);
    assert_eq!(
        (made.x, made.method.as_str(), made.confirmed),
        (0.55, "manual", true)
    );
    // เลือกใบที่รอบใหม่ไม่มี แถวของคนอยู่ทั้งแถว
    now.chosen = "dvd".into();
    let mut made = CoverRec {
        dvd: None,
        ..row("ABC-001", 0.50)
    };
    merge_prepared(Some(&seen), &now, &mut made);
    assert_eq!(
        (made.chosen.as_str(), made.dvd.as_deref()),
        ("dvd", Some("ABC-001-dvd.jpg"))
    );
    // ไม่มีใครแตะ ใช้ผลรอบใหม่
    let mut made = row("ABC-001", 0.50);
    merge_prepared(Some(&seen), &seen.clone(), &mut made);
    assert_eq!(made.x, 0.50);
}

/// สองแผ่นของรหัสเดียวกันเตรียมพร้อมกัน ต้องเหลือทั้งสองไฟล์
#[test]
fn two_discs_prepared_together_keep_both_files() {
    let now = row("ABC-001", 0.5);
    let mut made = CoverRec {
        movie_id: "m2".into(),
        movie_ids: vec!["m2".into()],
        ..row("ABC-001", 0.5)
    };
    merge_prepared(None, &now, &mut made);
    assert_eq!(made.movie_ids, ["m2", "m1"]);
}

/// จับคู่ใช้กรอบเก่าไปแล้ว คนครอปใหม่ระหว่างนั้น ต้องยังรอจับคู่ และกรอบใหม่อยู่ครบ
#[test]
fn a_crop_made_while_linking_is_not_marked_as_linked() {
    let used = row("ABC-001", 0.5);
    let mut all = BTreeMap::from([("ABC-001".to_string(), row("ABC-001", 0.6))]);
    let got = change_rec(&mut all, "abc-001 ", |r| {
        super::super::covers_keep::mark_linked(r, &used);
        Ok(())
    });
    assert!(got.is_ok_and(|r| !r.linked && r.x == 0.6));
    all.insert("ABC-001".into(), used.clone());
    let got = change_rec(&mut all, "ABC-001", |r| {
        super::super::covers_keep::mark_linked(r, &used);
        Ok(())
    });
    assert!(got.is_ok_and(|r| r.linked));
}

/// แก้ไม่สำเร็จ แถวเดิมไม่ถูกแตะ
#[test]
fn a_failed_change_leaves_the_row_alone() {
    let mut all = BTreeMap::from([("ABC-001".to_string(), row("ABC-001", 0.5))]);
    let got = change_rec(&mut all, "ABC-001", |r| {
        r.x = 0.9;
        Err("ไม่มีปกแบบนี้".into())
    });
    assert!(got.is_err());
    assert!(all.values().all(|r| r.x == 0.5));
}
