//! เทสงานที่คนทำไว้ในทะเบียนปก ดึงซ้ำแล้วไม่หาย สถานะยืนยัน และไฟล์ของรหัสเดียวกัน · แบ่งจาก audit_tests.rs ตามเรื่อง (BUGS ข้อ 748)

/// ดึงข้อมูลซ้ำ กรอบที่คนครอปเองหรือยืนยันแล้วคงอยู่ · เรื่องที่ยังไม่ยืนยันใช้กรอบที่ระบบเดาใหม่ (AUDIT-2026-12-12 ข้อ 8 · BUGS ข้อ 441.2)
#[test]
fn refetch_keeps_manual_crop() {
    use super::covers::CoverRec;
    use super::covers_keep::keep_manual;
    let fresh = || CoverRec {
        code: "ABC-001".into(),
        digital: Some("d.jpg".into()),
        dvd: Some("v.jpg".into()),
        chosen: "dvd".into(),
        x: 0.5,
        w: 0.47,
        method: "spine".into(),
        ..Default::default()
    };
    let old = CoverRec {
        chosen: "digital".into(),
        x: 0.52,
        w: 0.45,
        method: "manual".into(),
        confirmed: true,
        linked: true,
        geo: Some(Default::default()),
        ..fresh()
    };
    let mut r = fresh();
    keep_manual(&old, &mut r);
    assert_eq!(
        (
            r.chosen.as_str(),
            r.x,
            r.w,
            r.method.as_str(),
            r.confirmed,
            r.linked,
            r.geo.is_some()
        ),
        ("digital", 0.52, 0.45, "manual", true, true, true)
    );
    // ยังไม่ยืนยัน ไม่ได้ครอปเอง ใช้ของรอบใหม่
    let guess = CoverRec {
        method: "aspect".into(),
        x: 0.1,
        ..fresh()
    };
    let mut r2 = fresh();
    keep_manual(&guess, &mut r2);
    assert_eq!((r2.x, r2.method.as_str()), (0.5, "spine"));
    // แบบที่เลือกไว้ไม่มีรูปในรอบใหม่ ใช้ของรอบใหม่
    let mut r3 = CoverRec {
        digital: None,
        ..fresh()
    };
    keep_manual(&old, &mut r3);
    assert_eq!(r3.chosen, "dvd");
}

/// ยืนยันแล้วเปลี่ยนกรอบหรือเปลี่ยนปก กลับเป็นยังไม่ยืนยัน · บันทึกค่าเดิมซ้ำยังนับว่ายืนยัน (BUGS ข้อ 748)
#[test]
fn changing_crop_reopens_confirm() {
    use super::covers::CoverRec;
    use super::covers_keep::reopen_if_changed;
    use crate::cover::poster_image::Geometry;
    let old = CoverRec {
        chosen: "dvd".into(),
        x: 0.52,
        w: 0.47,
        confirmed: true,
        linked: true,
        ..Default::default()
    };
    let full = Geometry {
        mode: "free".into(),
        x: 0.52,
        w: 0.47,
        h: 1.0,
        ..Default::default()
    };
    let state = |new: CoverRec, confirming: bool| {
        let mut r = new;
        reopen_if_changed(&old, &mut r, confirming);
        (r.confirmed, r.linked)
    };
    assert_eq!(state(old.clone(), false), (true, true));
    assert_eq!(
        state(
            CoverRec {
                geo: Some(full.clone()),
                ..old.clone()
            },
            false
        ),
        (true, true)
    );
    assert_eq!(
        state(
            CoverRec {
                x: 0.5,
                ..old.clone()
            },
            false
        ),
        (false, false)
    );
    assert_eq!(
        state(
            CoverRec {
                chosen: "digital".into(),
                ..old.clone()
            },
            false
        ),
        (false, false)
    );
    assert_eq!(
        state(
            CoverRec {
                geo: Some(Geometry { rotate: 90, ..full }),
                ..old.clone()
            },
            false
        ),
        (false, false)
    );
    // เปลี่ยนพร้อมกดยืนยัน นับว่ายืนยัน แต่ยังไม่จับคู่จนกว่าจะจับคู่เสร็จ
    assert_eq!(
        state(
            CoverRec {
                x: 0.5,
                ..old.clone()
            },
            true
        ),
        (true, false)
    );
}

/// หนังรหัสเดียวกันสองไฟล์ รายการปกจำทั้งสองไฟล์ ไม่ทับด้วยไฟล์ล่าสุด (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
#[test]
fn cover_rec_keeps_every_file_of_code() {
    use super::covers::CoverRec;
    use super::covers_keep::{all_ids, merge_ids};
    let cd1 = CoverRec {
        code: "ABC-123".into(),
        movie_id: "cd1".into(),
        movie_ids: merge_ids(None, "cd1"),
        ..Default::default()
    };
    let ids = merge_ids(Some(&cd1), "cd2");
    assert_eq!(ids, vec!["cd1".to_string(), "cd2".into()]);
    let cd2 = CoverRec {
        movie_id: "cd2".into(),
        movie_ids: ids,
        ..cd1.clone()
    };
    assert_eq!(
        all_ids(&cd2),
        vec!["cd2".to_string(), "cd1".into()],
        "movie_id ก่อน ไม่ซ้ำ"
    );
    assert_eq!(merge_ids(Some(&cd2), "cd1").len(), 2, "เตรียมซ้ำไฟล์เดิมไม่เพิ่ม");
    // รายการเก่าก่อนมีช่อง movie_ids อ่านได้ ใช้ movie_id อย่างเดียว
    let old: CoverRec =
        serde_json::from_str(r#"{"code":"ABC-123","movieId":"cd1"}"#).unwrap_or_default();
    assert_eq!(all_ids(&old), vec!["cd1".to_string()]);
}

/// ข้อ 544 รายการไฟล์ของรหัสตัดช่องว่างก่อนเช็กว่าง · keep_manual ไม่ยกผลเทียบปกเดิมของรอบเก่ามา
#[test]
fn cover_ids_trim_and_existing_not_carried() {
    use super::covers::CoverRec;
    use super::covers_keep::{all_ids, keep_manual, merge_ids};
    let r = CoverRec {
        movie_id: " m1 ".into(),
        movie_ids: vec!["  ".into(), "m1".into(), "m2".into()],
        ..Default::default()
    };
    assert_eq!(all_ids(&r), vec!["m1".to_string(), "m2".to_string()]);
    assert_eq!(
        merge_ids(Some(&r), "  "),
        vec!["m1".to_string(), "m2".to_string()],
        "ช่องว่างไม่เพิ่ม"
    );
    let old = CoverRec {
        digital: Some("d.jpg".into()),
        chosen: "digital".into(),
        method: "manual".into(),
        existing: Some(crate::media::imghash::Compare {
            dhash: 0,
            ahash: 0,
            verdict: "same".into(),
        }),
        ..Default::default()
    };
    let mut fresh = CoverRec {
        digital: Some("d.jpg".into()),
        chosen: "digital".into(),
        existing: None,
        ..Default::default()
    };
    keep_manual(&old, &mut fresh);
    assert!(
        fresh.existing.is_none(),
        "ผลเทียบของรอบเก่าไม่ถูกยกมา (คิดใหม่ใน covers.rs)"
    );
}

/// ดึงซ้ำได้รูปเดียวกันที่ใหญ่กว่า ใช้รูปใหญ่กับกรอบที่ยืนยันไว้ · รูปใหญ่ที่มีให้เลือกอยู่ก่อนแล้วไม่เปลี่ยนให้ (BUGS ข้อ 758)
#[test]
fn refetch_uses_new_bigger_same_picture() {
    use super::covers::CoverRec;
    use super::covers_cands::CoverCand;
    use super::covers_keep::use_new_bigger;
    let dir = std::env::temp_dir().join(format!("medikammer-bigger-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let save = |name: &str, w: u32, h: u32, flip: bool| {
        let img = image::RgbImage::from_fn(w, h, |x, y| {
            let (fx, fy) = (f64::from(x) / f64::from(w), f64::from(y) / f64::from(h));
            let v = if flip { 1.0 - fx } else { fx };
            image::Rgb([
                (v * 255.0) as u8,
                (fy * 255.0) as u8,
                if ((v * 5.0) as u32).is_multiple_of(2) {
                    30
                } else {
                    220
                },
            ])
        });
        let p = dir.join(name);
        img.save(&p).unwrap();
        p.to_string_lossy().to_string()
    };
    let cand = |id: &str, path: &str, w: u32, h: u32| CoverCand {
        id: id.into(),
        path: path.into(),
        w,
        h,
        ..Default::default()
    };
    let (small, big, other) = (
        save("s.png", 800, 538, false),
        save("b.png", 1600, 1076, false),
        save("o.png", 1600, 1076, true),
    );
    let old = CoverRec {
        dvd: Some(small.clone()),
        chosen: "dvd".into(),
        x: 0.52,
        w: 0.47,
        confirmed: true,
        linked: true,
        cands: vec![cand("s", &small, 800, 538)],
        ..Default::default()
    };
    let run = |old: &CoverRec, c: CoverCand| {
        let mut r = old.clone();
        r.cands.push(c);
        use_new_bigger(old, &mut r);
        (r.chosen, r.x, r.confirmed, r.linked)
    };
    assert_eq!(
        run(&old, cand("b", &big, 1600, 1076)),
        ("cand:b".into(), 0.52, true, false)
    );
    assert_eq!(
        run(&old, cand("o", &other, 1600, 1076)),
        ("dvd".into(), 0.52, true, true),
        "คนละรูปไม่เปลี่ยน"
    );
    let knew = CoverRec {
        cands: vec![cand("s", &small, 800, 538), cand("b", &big, 1600, 1076)],
        ..old
    };
    assert_eq!(
        run(&knew, cand("b", &big, 1600, 1076)),
        ("dvd".into(), 0.52, true, true),
        "เคยมีให้เลือกแล้วคนเลือกรูปเล็ก"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// ปกที่ใช้เป็นไฟล์ใหม่ต้องจับคู่ใหม่ ไฟล์เดิมคงสถานะ · รู้ว่าปกที่ใช้มีลายน้ำไหม (BUGS ข้อ 759 760)
#[test]
fn relink_only_when_file_changed_and_marked() {
    use super::covers::CoverRec;
    use super::covers_cands::CoverCand;
    use super::covers_keep::{marked, relink_if_new_file};
    let cand = |id: &str, path: &str, wm: &str| CoverCand {
        id: id.into(),
        path: path.into(),
        watermark: wm.into(),
        ..Default::default()
    };
    let old = CoverRec {
        dvd: Some("d.jpg".into()),
        chosen: "dvd".into(),
        linked: true,
        cands: vec![cand("a", "d.jpg", "")],
        ..Default::default()
    };
    let linked = |mut r: CoverRec| {
        relink_if_new_file(&old, &mut r);
        r.linked
    };
    assert!(linked(old.clone()));
    assert!(
        !linked(CoverRec {
            cands: vec![cand("b", "d.jpg", "")],
            ..old.clone()
        }),
        "ชื่อไฟล์เดิมแต่เนื้อใหม่"
    );
    assert!(!linked(CoverRec {
        chosen: "cand:c".into(),
        cands: vec![cand("c", "c.jpg", "")],
        ..old.clone()
    }));
    assert!(!marked(&old));
    assert!(marked(&CoverRec {
        chosen: "digital".into(),
        watermark: "javdb.com".into(),
        ..Default::default()
    }));
    assert!(marked(&CoverRec {
        chosen: "cand:w".into(),
        cands: vec![cand("w", "w.jpg", "javdb.com")],
        ..Default::default()
    }));
}

/// มีสันมาก่อนขนาด ใบมีสันเล็กกว่าก็ชนะ แล้วไม่มีลายน้ำ แล้วใบใหญ่ · ไม่มีใบไหนมีสัน ปกมาก่อนรูปปกติ (BUGS ข้อ 785.1)
#[test]
fn best_cand_wants_a_spine_first() {
    use super::covers::CoverRec;
    use super::covers_cands::CoverCand;
    use super::covers_keep::best_cand;
    use super::jacket::{Kind, Look};
    let cand = |id: &str, kind: Kind, w: u32, mark: &str| CoverCand {
        id: id.into(),
        path: format!("ไม่มีไฟล์-{id}.jpg"),
        w,
        h: w * 2 / 3,
        watermark: mark.into(),
        look: Some(Look {
            kind,
            ..Default::default()
        }),
        ..Default::default()
    };
    let pick = |cands: Vec<CoverCand>| {
        best_cand(&CoverRec {
            cands,
            ..Default::default()
        })
        .map(|c| c.id)
        .unwrap_or_default()
    };
    let big_flat = cand("ใหญ่ไม่มีสัน", Kind::NoSpine, 2184, "");
    let small = cand("เล็กมีสัน", Kind::Spine, 800, "");
    let big = cand("ใหญ่มีสัน", Kind::Spine, 1600, "");
    let marked = cand("ใหญ่มีสันลายน้ำ", Kind::Spine, 2000, "javdb.com");
    let photo = cand("รูปปกติ", Kind::NotCover, 3000, "");
    assert_eq!(pick(vec![big_flat.clone(), small.clone()]), "เล็กมีสัน");
    assert_eq!(
        pick(vec![small.clone(), big, marked.clone(), big_flat.clone()]),
        "ใหญ่มีสัน"
    );
    assert_eq!(pick(vec![marked.clone(), small]), "เล็กมีสัน");
    assert_eq!(pick(vec![marked, big_flat.clone()]), "ใหญ่มีสันลายน้ำ");
    assert_eq!(pick(vec![photo, big_flat]), "ใหญ่ไม่มีสัน");
    assert_eq!(pick(vec![]), "");
}
