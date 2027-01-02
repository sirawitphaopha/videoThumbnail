//! เทสของ covers_many.rs · กติกาจับคู่ต่อไฟล์ต้องตรงกับจับคู่ทีละเรื่อง
use super::*;
use crate::cover::link::LinkedCover;

fn rec() -> CoverRec {
    CoverRec {
        code: "ABC-001".into(),
        movie_id: "m1".into(),
        x: 0.526,
        w: 0.474,
        ..Default::default()
    }
}
fn movie(linked: Vec<LinkedCover>) -> Movie {
    Movie {
        id: "m1".into(),
        linked,
        ..Default::default()
    }
}
fn cover(orient: &str, source: &str, cropped: bool, store: &str) -> LinkedCover {
    LinkedCover {
        orient: orient.into(),
        source: source.into(),
        cropped,
        store: store.into(),
        ..Default::default()
    }
}

/// เรื่องใหม่ ปกกางได้ทั้งปกตั้งตามกรอบกับปกนอนเต็มใบ เก็บแบบจับคู่อย่างเดียว
#[test]
fn new_wide_jacket_gives_both_covers() {
    let p = pairing_of(&rec(), "D:\\ปก\\a.jpg", (800, 538), &movie(vec![]));
    assert_eq!(p.store, "link");
    let tall = p.tall.expect("มีปกตั้ง");
    let geo = tall.geo.expect("มีกรอบ");
    assert!((geo.x - 0.526).abs() < 1e-3 && (geo.w - 0.474).abs() < 1e-3);
    assert_eq!(tall.format.as_deref(), Some("png"));
    assert_eq!(p.wide.and_then(|w| w.geo), Some(full_wide()));
}

/// รูปตั้งไม่มีปกนอนให้
#[test]
fn portrait_picture_has_no_wide_cover() {
    let p = pairing_of(&rec(), "a.jpg", (500, 700), &movie(vec![]));
    assert!(p.tall.is_some() && p.wide.is_none());
}

/// ใช้รูปเดิมอยู่ ปกนอนที่คนครอปเองกับที่เก็บปกต้องไม่เปลี่ยน
#[test]
fn same_picture_keeps_hand_cropped_wide_and_store() {
    let m = movie(vec![
        cover("tall", "A.JPG", true, "beside"),
        cover("wide", "a.jpg", true, "beside"),
    ]);
    let p = pairing_of(&rec(), "a.jpg", (800, 538), &m);
    assert_eq!(p.store, "beside");
    assert!(p.wide.is_none(), "ปกนอนที่ครอปเองไม่ถูกแตะ");
}

/// ปกเดิมมาจากรูปอื่น เปลี่ยนเป็นรูปใหม่ทั้งสองช่อง
#[test]
fn other_picture_is_replaced() {
    let m = movie(vec![cover("tall", "old.jpg", true, "beside")]);
    let p = pairing_of(&rec(), "a.jpg", (800, 538), &m);
    assert_eq!(p.store, "link");
    assert!(p.wide.is_some());
}

/// รหัสซ้ำทำครั้งเดียว รหัสที่ไม่มีปกบอกเหตุผล ไม่หายเงียบ
#[test]
fn plan_reports_codes_it_cannot_pair() {
    let all = BTreeMap::from([("ABC-001".to_string(), rec())]);
    let mut failed = vec![];
    let codes = ["abc-001", "ABC-001", "ZZZ-9"].map(String::from);
    let jobs = plan(&all, &HashMap::new(), &codes, &mut failed);
    assert!(jobs.is_empty());
    let got: Vec<_> = failed.iter().map(|f| f.code.as_str()).collect();
    assert_eq!(got, ["ABC-001", "ZZZ-9"]);
    assert!(failed.iter().all(|f| !f.why.is_empty()));
}

/// ปกที่ทำไว้ตอนดึงใช้ได้เลย · เลื่อนกรอบหรือภาพเล็กหายแล้วต้องทำใหม่ ไม่เอาปกกรอบเก่าขึ้นชั้น (BUGS ข้อ 1444)
#[test]
fn ready_cover_is_used_only_while_it_matches() {
    let thumb = std::env::temp_dir().join(format!("medikammer-ready-{}.jpg", std::process::id()));
    std::fs::write(&thumb, b"x").expect("เขียนไฟล์เทส");
    let (path, dims, m) = ("a.jpg", (800, 538), movie(vec![]));
    let mut r = rec();
    r.ready = vec![ReadyCover {
        key: key_of(&pairing_of(&r, path, dims, &m)),
        covers: vec![LinkedCover {
            thumb: thumb.to_string_lossy().into_owned(),
            ..cover("tall", path, true, "link")
        }],
    }];
    let got = |r: &CoverRec| ready_for(r, &pairing_of(r, path, dims, &m));
    assert!(got(&r).is_some_and(|c| c.len() == 1 && c[0].at > 0));
    // ปิดเปิดโปรแกรมแล้วยังใช้ได้ อ่านกลับจากทะเบียนบนดิสก์
    let text = serde_json::to_string(&r).expect("แปลงทะเบียน");
    let back: CoverRec = serde_json::from_str(&text).expect("อ่านทะเบียน");
    assert!(got(&back).is_some());
    let moved = CoverRec {
        x: 0.5,
        ..r.clone()
    };
    assert!(got(&moved).is_none(), "เลื่อนกรอบแล้วของเดิมใช้ไม่ได้");
    std::fs::remove_file(&thumb).expect("ลบไฟล์เทส");
    assert!(got(&r).is_none(), "ภาพเล็กหายต้องทำใหม่");
}

/// ปกขึ้นชั้นแล้วแต่จดทะเบียนไม่ได้ ทุกรหัสบอกเหตุ ไม่ใช่ทั้งงานล้ม (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 112)
#[test]
fn covers_that_could_not_be_noted_are_named_one_by_one() {
    let mut recs = vec![rec()];
    let code = recs[0].code.clone();
    let failed = unkept(&mut recs, "ไดรฟ์เต็ม");
    assert!(recs.is_empty());
    assert_eq!(failed.len(), 1);
    assert_eq!(failed[0].code, code);
    assert!(failed[0].why.contains("ขึ้นชั้นแล้ว") && failed[0].why.contains("ไดรฟ์เต็ม"));
}
