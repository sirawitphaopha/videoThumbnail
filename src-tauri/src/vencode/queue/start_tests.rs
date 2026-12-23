use super::super::edit::Change;
use super::super::testkit::*;
use super::*;

#[test]
fn nothing_to_do_says_so() {
    let b = bench("venc-q-empty");
    assert_eq!(b.queue.start(None).unwrap_err().kind, "empty");
    let ids = b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.queue.start(None).unwrap_err().kind, "empty", "เสร็จหมดแล้ว");
    assert_eq!(b.queue.start(Some(&ids)).unwrap_err().kind, "empty");
}

/// พักตอนทำเรื่องสุดท้ายแล้วกดเริ่ม คือเลิกพัก ไม่ใช่ข้อผิดพลาด
#[test]
fn starting_again_only_resumes() {
    let b = bench("venc-q-restart");
    b.world.act("a", Act::Hold);
    b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until("เริ่ม", |q| q.items[0].state == EncodeState::Work);
    b.queue.pause(true).unwrap();
    b.queue.start(None).unwrap();
    assert!(!b.queue.view().pausing);
    b.world.act("a", Act::Done);
    b.until_idle();
    assert_eq!(b.world.ends.lock().unwrap().len(), 1);
}

/// ยังไม่ได้เลือกโฟลเดอร์ หรือโฟลเดอร์เปิดไม่ได้ บอกก่อนเริ่ม ไม่ล้มทีละเรื่อง · เรื่องที่มีโฟลเดอร์ของตัวเองไม่ต้องใช้ค่าตั้ง
#[test]
fn a_folder_is_needed_first() {
    let b = bench("venc-q-folder");
    b.add(&["a"]);
    let set = |dir: &str| b.world.set.lock().unwrap().dir = dir.into();
    set("");
    assert_eq!(
        b.queue.start(None).unwrap_err().title,
        "ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์"
    );
    let blocked = b.dir.path().join("เป็นไฟล์");
    std::fs::write(&blocked, "x").unwrap();
    set(&blocked.join("ข้างใน").to_string_lossy());
    let why = b.queue.start(None).unwrap_err();
    assert_eq!(
        (why.kind.as_str(), why.detail.len()),
        ("folder", 2),
        "{why:?}"
    );
    assert!(b.world.log().is_empty());

    set("");
    let own = b.dir.path().join("ของตัวเอง").to_string_lossy().to_string();
    b.queue
        .record(|g| g.items[0].job.out_dir.clone_from(&own))
        .unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    let made = b.queue.view().items[0].result.clone().unwrap();
    assert!(made.path.starts_with(&own));
}

/// ค่าที่ใช้ด้วยกันไม่ได้เรื่องเดียว ไม่เริ่มทั้งคิว บอกชื่อเรื่องกับเหตุผล · หลายเรื่องรวมบอกไม่ยาวเกินจอ
#[test]
fn conflicting_settings_stop_the_start() {
    let b = bench("venc-q-conflict");
    let names: Vec<String> = (0..12).map(|n| format!("n{n}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    let ids = b.add(&names);
    let mut spec = recipe("crf").spec;
    spec.container = "webm".into();
    let change = Change {
        spec: Some(spec),
        ..Change::default()
    };
    b.queue.set(&ids[1..2], &change).unwrap();
    let why = b.queue.start(None).unwrap_err();
    assert_eq!(why.kind, "settings");
    assert!(
        why.title.starts_with("n1 ") && !why.detail.is_empty(),
        "{why:?}"
    );
    assert!(!b.queue.view().running && b.world.log().is_empty());

    b.queue.set(&ids, &change).unwrap();
    let why = b.queue.start(None).unwrap_err();
    assert!(why.title.contains("12 เรื่อง"), "{why:?}");
    assert_eq!(why.detail.len(), MOST_LINES + 1);
    assert!(why.detail[0].starts_with("n0 ") && why.detail[MOST_LINES].contains("และอีก"));
    // เลือกเฉพาะเรื่องที่ใช้ได้ เริ่มได้
    b.queue
        .set(
            &ids[..1],
            &Change {
                spec: Some(recipe("crf").spec),
                ..Change::default()
            },
        )
        .unwrap();
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until_idle();
    assert_eq!(b.item(&ids[0]).state, EncodeState::Done);
}
