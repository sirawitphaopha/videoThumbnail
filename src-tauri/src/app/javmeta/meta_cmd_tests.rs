use super::*;

/// ชื่อไม่มีขีด คำนำหน้าที่คลังมีแล้วขึ้นว่าแม่นยำ ที่ยังไม่มีคงเป็นเดา (BUGS ข้อ 1396.8)
#[test]
fn known_label_turns_a_guess_into_a_sure_code() {
    let dir = std::env::temp_dir().join(format!("jav-settle-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์เทส");
    let store = JavMetaStore::load(dir.join("jav_meta.json"));
    store
        .upsert(JavMeta {
            movie_id: "m1".into(),
            code: "MIDE-100".into(),
            ..Default::default()
        })
        .expect("บันทึกเรื่องตั้งต้น");
    let sure = |file: &str| settle(parse_name(file), &store).parsed;
    let known = sure("mide472.mp4");
    let new = sure("wanz711.mp4");
    let none = sure("holiday.mp4");
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(known.code, "MIDE-472");
    assert_eq!(known.confidence, Confidence::Exact);
    assert_eq!(new.code, "WANZ-711");
    assert_eq!(new.confidence, Confidence::Guess);
    assert_eq!(none.confidence, Confidence::None);
}

/// ข้อมูลเสียเรื่องเดียว เรื่องอื่นต้องอยู่ครบ และของที่เสียต้องไม่หายจากไฟล์ตอนบันทึกเรื่องอื่น (BUGS ข้อ 1526)
#[test]
fn one_torn_row_does_not_hide_the_whole_library() {
    let t = crate::app::testkit::TempDir::new("meta-torn");
    let file = t.path().join("jav_meta.json");
    let text = r#"{"1":{"movieId":"1","code":"ABC-001"},"2":{"movieId":"2","code":77,"actresses":"เสีย"},"3":{"movieId":"3","code":"ABC-003"}}"#;
    std::fs::write(&file, text).expect("เขียนไฟล์");
    let store = JavMetaStore::load(file.clone());
    let codes: Vec<String> = store
        .list_or_why()
        .expect("อ่านได้")
        .into_iter()
        .map(|m| m.code)
        .collect();
    assert_eq!(codes, ["ABC-001", "ABC-003"]);
    let add = |id: &str, code: &str| {
        store.upsert(JavMeta {
            movie_id: id.into(),
            code: code.into(),
            ..Default::default()
        })
    };
    add("4", "ABC-004").expect("บันทึกได้");
    let raw = |id: &str| -> serde_json::Value {
        let all: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&file).expect("อ่านไฟล์")).expect("เป็น JSON");
        all[id].clone()
    };
    assert_eq!(raw("2")["code"], 77, "ของเดิมต้องอยู่ครบ");
    add("2", "ABC-002").expect("ดึงใหม่ทับได้");
    assert_eq!(raw("2")["code"], "ABC-002");
}

/// ไฟล์เสียทั้งไฟล์หลักและสำรอง ต้องตอบเหตุผล ไม่ใช่รายการว่าง
#[test]
fn an_unreadable_library_says_why() {
    let t = crate::app::testkit::TempDir::new("meta-bad");
    let file = t.path().join("jav_meta.json");
    std::fs::write(&file, "{ พัง").expect("เขียนไฟล์");
    let why = JavMetaStore::load(file).list_or_why();
    assert!(why.is_err_and(|e| e.contains("jav_meta.json")));
}

/// ตัวแก้ทั้งคลังล้มกลางทาง ครึ่งที่แก้แล้วต้องไม่ติดไปกับการบันทึกครั้งถัดไป (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 111)
#[test]
fn a_change_that_dies_halfway_changes_nothing() {
    let t = crate::app::testkit::TempDir::new("meta-half");
    let file = t.path().join("jav_meta.json");
    let store = JavMetaStore::load(file.clone());
    for id in ["a", "b"] {
        let one = JavMeta {
            movie_id: id.into(),
            code: format!("ABC-00{id}"),
            studio: "เดิม".into(),
            ..Default::default()
        };
        store.upsert(one).expect("บันทึก");
    }
    let died = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let mut seen = 0;
        store.edit_all(|m| {
            seen += 1;
            assert!(seen < 2, "ล้มที่เรื่องที่สอง");
            m.studio = "ใหม่".into();
            true
        })
    }));
    assert!(died.is_err());
    assert!(store.list().iter().all(|m| m.studio == "เดิม"));
    let late = JavMeta {
        movie_id: "c".into(),
        ..Default::default()
    };
    assert!(store.upsert(late).is_err(), "ไม่บันทึกต่อจนกว่าจะเปิดใหม่");
    assert!(
        JavMetaStore::load(file)
            .list()
            .iter()
            .all(|m| m.studio == "เดิม")
    );
}
