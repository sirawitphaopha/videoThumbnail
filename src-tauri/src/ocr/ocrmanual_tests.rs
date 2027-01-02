//! เทสของ ocrmanual.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;
use std::path::PathBuf;

fn dirs(tag: &str) -> Dirs {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let tmp = std::env::temp_dir().join(format!("movie-shelf-ocrmanual-{tag}"));
    let _ = std::fs::remove_dir_all(&tmp);
    std::fs::create_dir_all(&tmp).unwrap();
    Dirs {
        ocr: root.join("ocr"),
        tools: root,
        user: tmp.join("user"),
        work: tmp.join("work"),
    }
}

/// ฝึกฐานใหม่จากฟอนต์ Arial ตัวอักษรไม่กี่ตัว ได้ไฟล์ของผู้ใช้ ชื่อซ้ำไม่ทับเว้นสั่งทับ · ขนาดฟอนต์จากข้อความ · ย่อฐานสำรองไฟล์เดิม
#[test]
fn train_and_optimize_small_db() {
    let d = dirs("train");
    if !d.tools.join("ffmpeg.exe").exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มี ffmpeg"
        );
        return;
    }
    assert_eq!(
        parse_sizes("30, 40;40 5 300 x 24.5"),
        vec![30.0, 40.0, 24.5]
    );
    let req = TrainReq {
        kind: "nocr".into(),
        name: "ฝึก".into(),
        base: String::new(),
        overwrite: false,
        fonts: vec!["Arial".into()],
        sizes: vec![30.0],
        bold: false,
        italic: false,
        lines: 30,
        chars: "abcXYZ1".into(),
        merged: String::new(),
    };
    let ticks = std::cell::Cell::new(0);
    let r = train(&d, &req, &|_| ticks.set(ticks.get() + 1)).unwrap();
    assert!(
        r.learned >= 5 && r.total == r.learned && !r.stopped && ticks.get() >= 7,
        "{r:?} {}",
        ticks.get()
    );
    assert!(d.user.join("nocr").join("ฝึก.nocr").is_file());
    assert!(train(&d, &req, &|_| {}).unwrap_err().contains("อยู่แล้ว"));
    assert!(
        train(
            &d,
            &TrainReq {
                fonts: vec![],
                ..req.clone()
            },
            &|_| {}
        )
        .is_err()
    );
    assert!(
        train(
            &d,
            &TrainReq {
                kind: "binary".into(),
                ..req.clone()
            },
            &|_| {}
        )
        .is_err()
    );
    // ต่อจากฐานเดิม ตัวที่อ่านได้แล้วไม่ฝึกซ้ำ
    let r2 = train(
        &d,
        &TrainReq {
            base: "ฝึก".into(),
            ..req.clone()
        },
        &|_| {},
    )
    .unwrap();
    assert!(r2.learned < r.learned, "{r2:?}");
    assert!(
        train_preview(&d, "Arial", 30.0, false, false, "abc")
            .unwrap()
            .starts_with("data:image/png")
    );
    let (o, backup) = optimize(&d, "ฝึก", 25, &|_, _| {}).unwrap();
    assert!(
        o.lines_after <= o.lines_before && backup.ends_with(".bak"),
        "{o:?} {backup}"
    );
    assert!(d.user.join("nocr").join(&backup).is_file());
    let _ = std::fs::remove_dir_all(d.user.parent().unwrap());
}

/// ฐานใหม่ ชื่อซ้ำ ชื่อพาออกนอกโฟลเดอร์ เปลี่ยนชื่อ ฐานที่แนบมาเปลี่ยนชื่อไม่ได้
#[test]
fn new_and_rename() {
    let d = dirs("new");
    let none = db_chars(&d, "own", "ยังไม่มี").unwrap();
    assert!(
        !none.bundled && !none.saved && none.total == 0,
        "ฐานที่ยังไม่มีไฟล์ไม่ใช่ฐานที่แนบมา"
    );
    db_new(&d, "nocr", "ทดสอบ").unwrap();
    assert!(d.user.join("nocr").join("ทดสอบ.nocr").is_file());
    assert!(db_chars(&d, "nocr", "ทดสอบ").unwrap().saved);
    assert!(db_new(&d, "nocr", "ทดสอบ").unwrap_err().contains("อยู่แล้ว"));
    assert!(
        db_new(&d, "nocr", "Latin").unwrap_err().contains("อยู่แล้ว"),
        "ชื่อเดียวกับฐานที่แนบมา"
    );
    assert!(db_new(&d, "nocr", "../x").is_err());
    assert!(db_new(&d, "nocr", "  ").is_err());
    db_new(&d, "binary", "ทดสอบ").unwrap();
    assert!(d.user.join("binary").join("ทดสอบ.db").is_file());
    db_rename(&d, "nocr", "ทดสอบ", "ใหม่").unwrap();
    assert!(
        !d.user.join("nocr").join("ทดสอบ.nocr").exists()
            && d.user.join("nocr").join("ใหม่.nocr").is_file()
    );
    assert!(
        db_rename(&d, "nocr", "Latin", "อื่น")
            .unwrap_err()
            .contains("แนบมา")
    );
    db_new(&d, "nocr", "สอง").unwrap();
    assert!(
        db_rename(&d, "nocr", "ใหม่", "สอง")
            .unwrap_err()
            .contains("อยู่แล้ว")
    );
    let _ = std::fs::remove_dir_all(d.user.parent().unwrap());
}

/// ฐาน Latin ที่แนบมา แก้ตัวแรกแล้วได้สำเนาในโฟลเดอร์ของผู้ใช้ ฐานที่แนบมาไม่ถูกแตะ · ลบแล้วจำนวนลดหนึ่ง
#[test]
fn edit_bundled_db_writes_user_copy() {
    let d = dirs("edit");
    let bundled = d.ocr.join("Ocr").join("Latin.nocr");
    if !bundled.is_file() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มีฐาน Latin"
        );
        return;
    }
    let before = std::fs::read(&bundled).unwrap();
    let a = db_chars(&d, "nocr", "Latin").unwrap();
    assert!(a.bundled && !a.saved && a.total > 100);
    let first = a.items[0].clone();
    assert!(
        !first.fg.is_empty() || !first.bg.is_empty(),
        "nOCR มีเส้นเทียบ"
    );
    assert!(db_char_update(&d, "nocr", "Latin", 0, "ไม่ใช่ข้อความเดิม", "Q", false).is_err());
    assert!(db_char_update(&d, "nocr", "Latin", 0, &first.text, " ", false).is_err());
    db_char_update(&d, "nocr", "Latin", 0, &first.text, "Q", true).unwrap();
    let b = db_chars(&d, "nocr", "Latin").unwrap();
    assert!(
        !b.bundled && b.saved && b.items[0].text == "Q" && b.items[0].italic && b.total == a.total
    );
    assert_eq!(
        std::fs::read(&bundled).unwrap(),
        before,
        "ฐานที่แนบมาต้องไม่ถูกเขียนทับ"
    );
    db_char_delete(&d, "nocr", "Latin", 0, "Q").unwrap();
    assert_eq!(db_chars(&d, "nocr", "Latin").unwrap().total, a.total - 1);
    // Binary OCR ฐาน Latin มีภาพ
    let bi = db_chars(&d, "binary", "Latin").unwrap();
    assert!(
        bi.total > 100
            && bi.items[0]
                .png
                .as_deref()
                .is_some_and(|p| p.starts_with("data:image/png"))
    );
    let _ = std::fs::remove_dir_all(d.user.parent().unwrap());
}

/// งานเปิดฐานชื่อ Thai ค้างไว้แบบว่าง แล้วเปลี่ยนชื่อฐานที่ฝึกมาเป็น Thai · สอนต่อหนึ่งตัว ของที่ฝึกไว้ต้องอยู่ครบ (BUGS ข้อ 1525)
#[test]
fn a_renamed_db_is_not_replaced_by_an_empty_one_in_memory() {
    use crate::ocr::ocrjob::{OcrCfg, Session};
    for (kind, ext) in [("own", "nocr"), ("nocr", "nocr"), ("binary", "db")] {
        let d = dirs(&format!("rename-{kind}"));
        let cfg = OcrCfg {
            engine: kind.into(),
            own_db: "Thai".into(),
            nocr_db: "Thai".into(),
            bin_db: "Thai".into(),
            fix: false,
            fallback: false,
            ..Default::default()
        };
        let mut open = Session::with_items(vec![]);
        open.ensure(&d, &cfg).unwrap();
        db_new(&d, kind, "Thai-ฝึก").unwrap();
        db_rename(&d, kind, "Thai-ฝึก", "Thai").unwrap();
        let file = d.user.join(kind).join(format!("Thai.{ext}"));
        let trained = std::fs::read(&file).unwrap();
        // ฐานว่างที่ค้างอยู่บันทึกทับไม่ได้
        let refused = match kind {
            "own" => open.own.as_ref().unwrap().1.save(),
            "nocr" => open.nocr.as_ref().unwrap().1.save(),
            _ => open.bin.as_ref().unwrap().1.save(),
        };
        assert!(refused.unwrap_err().contains("ไม่บันทึกทับ"), "{kind}");
        assert_eq!(std::fs::read(&file).unwrap(), trained, "{kind}");
        // อ่านบรรทัดถัดไป โหลดฐานจริงขึ้นมาเอง แล้วบันทึกได้ตามปกติ ซ้ำกี่ครั้งก็ได้
        open.ensure(&d, &cfg).unwrap();
        for _ in 0..2 {
            match kind {
                "own" => open.own.as_ref().unwrap().1.save(),
                "nocr" => open.nocr.as_ref().unwrap().1.save(),
                _ => open.bin.as_ref().unwrap().1.save(),
            }
            .unwrap();
        }
        let _ = std::fs::remove_dir_all(d.user.parent().unwrap());
    }
}

/// เปิดสวิตช์เอียงไว้ตามที่ตั้งมาให้ ฐานของตัวสอนเองต้องมีทั้งตัวตรงและตัวเอียง (BUGS ข้อ 1525)
#[test]
fn training_thai_always_learns_upright_letters() {
    let d = dirs("own-styles");
    let req = |italic| TrainReq {
        kind: "own".into(),
        name: format!("ไทย{italic}"),
        base: String::new(),
        overwrite: false,
        fonts: vec!["Leelawadee UI".into()],
        sizes: vec![40.0],
        bold: false,
        italic,
        lines: 20,
        chars: String::new(),
        merged: String::new(),
    };
    let count = |italic| {
        let last = std::cell::Cell::new(0.0);
        train(&d, &req(italic), &|t| {
            assert!(t.percent >= last.get() && t.percent < 100.0);
            last.set(t.percent);
        })
        .unwrap();
        let db = load_nocr(&d, "own", &format!("ไทย{italic}")).unwrap();
        let all = || db.chars.iter().chain(&db.expanded);
        (
            all().filter(|c| !c.italic).count(),
            all().filter(|c| c.italic).count(),
        )
    };
    let (plain, none) = count(false);
    assert!(plain > 50 && none == 0, "{plain} {none}");
    let (upright, slanted) = count(true);
    assert!(upright > 50 && slanted > 0, "ตรง {upright} เอียง {slanted}");
    let _ = std::fs::remove_dir_all(d.user.parent().unwrap());
}

/// ฟอนต์ที่ไม่มีอักษรไทย ตัววาดเอาฟอนต์อื่นมาแทนเงียบ ๆ ต้องไม่ใช้ฝึกและบอกชื่อ (BUGS ข้อ 1526)
#[test]
fn fonts_without_thai_are_left_out_of_thai_training() {
    let (used, left) = with_thai(&["Tahoma".into(), "Consolas".into(), "ไม่มีฟอนต์นี้".into()]);
    assert_eq!(used, ["Tahoma", "ไม่มีฟอนต์นี้"]);
    assert_eq!(left, ["Consolas"]);
}

/// ฟอนต์หนึ่งล้ม ผลของฟอนต์อื่นต้องอยู่และบอกชื่อที่ล้มครั้งเดียว · ล้มหมดเป็นข้อผิดพลาด · กดหยุดแล้วไม่เริ่มฟอนต์ถัดไป (AUDIT รอบ 2 ข้อ 60 · BUGS ข้อ 1533)
#[test]
fn one_bad_font_does_not_throw_the_others_away() {
    let steps = |names: &[&str]| {
        names
            .iter()
            .map(|n| (n.to_string(), ()))
            .collect::<Vec<_>>()
    };
    let one = |font: &str, (): (), _: &Tally| match font {
        "เสีย" => Err("วาดไม่ได้".to_string()),
        _ => Ok((10, 1)),
    };
    let got = each_font(steps(&["ก", "เสีย", "ข", "เสีย"]), &|| false, one).unwrap();
    let bad = FontFail {
        font: "เสีย".into(),
        why: "วาดไม่ได้".into(),
    };
    let want = Tally {
        learned: 20,
        skipped: 2,
        failed: vec![bad],
    };
    assert_eq!(got, want);
    let all_bad = each_font(steps(&["เสีย"]), &|| false, one).unwrap_err();
    assert!(all_bad.contains("เสีย") && all_bad.contains("วาดไม่ได้"));
    let ran = std::cell::Cell::new(0);
    let count = |_: &str, (): (), _: &Tally| {
        ran.set(ran.get() + 1);
        Ok((1, 0))
    };
    each_font(steps(&["ก", "ข", "ค"]), &|| ran.get() == 2, count).unwrap();
    assert_eq!(ran.get(), 2);
}

/// กดหยุดตอนย่อฐานกำลังวาดตัวเทียบ ฐานเดิมไม่เปลี่ยน และไม่มีไฟล์สำรองค้าง
#[test]
fn stopping_an_optimize_leaves_no_backup() {
    // ไม่มีเครื่องมือให้เรียก ถ้ายังไปวาดต่อจะได้ข้อผิดพลาดอื่นแทนคำว่าหยุด
    let d = Dirs {
        tools: std::env::temp_dir().join("movie-shelf-no-tools"),
        ..dirs("opt-stop")
    };
    let mut db = crate::ocr::nocr::NOcrDb::empty(&d.user.join("nocr").join("หยุด.nocr"));
    ensure_parent(&db.file).unwrap();
    let one = crate::ocr::nocr::NChar {
        text: "ก".into(),
        width: 10,
        height: 10,
        ..Default::default()
    };
    db.add(one).unwrap();
    db.save().unwrap();
    let was = std::fs::read(&db.file).unwrap();
    let why = optimize_until(&d, "หยุด", 0, &|| true, &|_, _| {}).unwrap_err();
    assert!(why.contains("หยุด"), "{why}");
    assert_eq!(std::fs::read(&db.file).unwrap(), was);
    let files = std::fs::read_dir(db.file.parent().unwrap()).unwrap();
    assert_eq!(files.count(), 1);
}
