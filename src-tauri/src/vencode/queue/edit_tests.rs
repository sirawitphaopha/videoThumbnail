use super::super::testkit::*;
use super::*;
use crate::vencode::spec::EncodeResult;

fn spec_of(mode: &str) -> Change {
    Change {
        spec: Some(recipe(mode).spec),
        ..Change::default()
    }
}

/// เรื่องที่กำลังทำแก้ไม่ได้ เอาออกไม่ได้ เลือกปนกับเรื่องอื่นก็ไม่ทำเลยทั้งชุด
#[test]
fn a_working_item_is_locked() {
    let b = bench("venc-q-lock");
    b.world.act("a", Act::Hold);
    let ids = b.add(&["a", "b"]);
    b.queue.start(None).unwrap();
    b.until("a เริ่ม", |q| is(EncodeState::Work)(&q.items[0]));
    let before = b.queue.view().items;
    let jpn = ["jpn".to_string()];
    for (what, r) in [
        ("แก้ค่า", b.queue.set(&ids, &spec_of("size"))),
        ("เอาออก", b.queue.remove(&ids)),
        ("ลองใหม่", b.queue.retry(&ids)),
        ("กฎภาษา", b.queue.langs(&ids, &jpn, &[]).map(|_| ())),
    ] {
        assert_eq!(r.unwrap_err().kind, "busy", "{what}");
    }
    assert_eq!(b.queue.view().items, before, "เรื่องที่สองต้องไม่ถูกแก้ด้วย");
    b.queue.set(&ids[1..], &spec_of("size")).unwrap();
    b.queue.stop(None).unwrap();
    b.until_idle();
    b.queue.remove(&ids).unwrap();
    assert!(b.queue.view().items.is_empty());
}

/// แก้ค่าเรื่องที่เสร็จแล้วกลับไปรอ · เรื่องที่พังแก้แล้วยังพังอยู่จนกว่ากดลองใหม่
#[test]
fn editing_a_finished_item_queues_it_again() {
    let b = bench("venc-q-again");
    b.world.act("b", Act::Fail);
    let ids = b.add(&["a", "b"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    let change = Change {
        name: Some("ชื่อใหม่".into()),
        preset: Some(String::new()),
        preset_name: Some("ตั้งเอง".into()),
        ..Change::default()
    };
    b.queue.set(&ids, &change).unwrap();
    let a = b.item(&ids[0]);
    assert_eq!(b.states(), "a wait b fail");
    assert_eq!((a.result, a.finished), (None, None));
    assert_eq!(a.job.name, "ชื่อใหม่");
    assert_eq!((a.preset.as_str(), a.preset_name.as_str()), ("", "ตั้งเอง"));
    assert_eq!(a.job.spec, recipe("crf").spec, "ช่องที่ไม่ได้ส่งคงเดิม");
}

/// ต้นฉบับอยู่ในถังขยะแล้ว แปลงใหม่ไม่ได้ · เลือกปนกับเรื่องอื่น เรื่องอื่นยังแก้ได้
#[test]
fn a_trashed_source_cannot_be_redone() {
    let b = bench("venc-q-gone");
    let ids = b.add(&["a", "b"]);
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until_idle();
    b.queue
        .record(|g| g.item(&ids[0]).unwrap().trashed = true)
        .unwrap();
    assert_eq!(b.queue.retry(&ids[..1]).unwrap_err().kind, "trash");
    b.queue.set(&ids, &spec_of("size")).unwrap();
    assert_eq!(b.states(), "a done b wait");
    assert_eq!(b.item(&ids[1]).job.spec.video.rate.mode, "size");
}

/// ขนาดที่คาดไว้ใช้ได้กับค่าชุดเดิมเท่านั้น
#[test]
fn an_estimate_belongs_to_its_settings() {
    let b = bench("venc-q-est");
    let ids = b.add(&["a"]);
    let made = Estimate {
        bytes: 5,
        ..Estimate::default()
    };
    let job = b.item(&ids[0]).job;
    b.queue.estimated(&ids[0], &job, &made);
    assert_eq!(b.item(&ids[0]).estimate, Some(made.clone()));
    assert_eq!(b.saved()["items"][0]["estimate"]["bytes"], 5);

    let name = Change {
        name: Some("x".into()),
        ..Change::default()
    };
    b.queue.set(&ids, &name).unwrap();
    assert!(b.item(&ids[0]).estimate.is_some(), "เปลี่ยนชื่อขนาดไม่เปลี่ยน");
    b.queue.set(&ids, &spec_of("size")).unwrap();
    assert_eq!(b.item(&ids[0]).estimate, None);
    b.queue.estimated(&ids[0], &job, &made);
    assert_eq!(b.item(&ids[0]).estimate, None, "ผลของค่าเก่ามาช้า ต้องทิ้ง");
}

#[test]
fn moving_and_clearing() {
    let b = bench("venc-q-move");
    let ids = b.add(&["a", "b", "c"]);
    for (id, to, want) in [
        (0, 1, "b wait a wait c wait"),
        (0, 99, "b wait c wait a wait"),
        (2, 0, "c wait b wait a wait"),
    ] {
        b.queue.move_to(&ids[id], to).unwrap();
        assert_eq!(b.states(), want);
    }
    b.queue.move_to("ไม่มีเลขนี้", 0).unwrap();
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until_idle();
    b.queue.clear_done().unwrap();
    assert_eq!(b.states(), "c wait b wait");
}

/// ไดรฟ์ที่ถอดออกเสียบกลับแล้ว กดลองใหม่ต้องอ่านไฟล์ใหม่
#[test]
fn retry_reads_a_bad_file_again() {
    let b = bench("venc-q-reread");
    let ids = b.add(&["อ่านไม่ได้"]);
    let reads = || b.world.reads.lock().unwrap().len();
    let before = reads();
    b.queue.retry(&ids).unwrap();
    b.until("อ่านใหม่", |q| {
        !q.items[0].unread() && reads() > before
    });
    assert!(b.item(&ids[0]).bad.is_some());
}

/// ผลที่ล้างแล้วต้องไม่ค้างในไฟล์
#[test]
fn going_back_to_wait_forgets_the_old_result() {
    let mut item = EncodeItem {
        state: EncodeState::Done,
        result: Some(EncodeResult::default()),
        problem: Some(QueueProblem::default()),
        finished: Some(1),
        trashed: true,
        ..EncodeItem::default()
    };
    item.back_to_wait();
    assert_eq!(item, EncodeItem::default());
}

/// ไม่ส่งช่องคือคงเดิม ส่ง null คือเลิกใช้ · ตัดขอบหรือฝังซับแล้วขนาดที่คาดไว้ใช้ไม่ได้
#[test]
fn borders_and_burned_subtitles_can_be_set_and_cleared() {
    let read = |json: &str| serde_json::from_str::<Change>(json).unwrap();
    let b = bench("edit-crop");
    let ids = b.add(&["a"]);
    let guess = || {
        let item = b.item(&ids[0]);
        b.queue.estimated(
            &ids[0],
            &item.job,
            &Estimate {
                bytes: 9,
                ..Estimate::default()
            },
        );
        assert!(b.item(&ids[0]).estimate.is_some());
    };
    guess();
    let both = r#"{ "ids": ["x"], "crop": { "top": 138, "bottom": 134, "left": 6, "right": 10 }, "burn": { "kind": "track", "stream": 3 } }"#;
    b.queue.set(&ids, &read(both)).unwrap();
    let item = b.item(&ids[0]);
    assert_eq!(item.job.crop.map(|c| (c.top, c.right)), Some((138, 10)));
    assert_eq!(item.job.burn, Some(Burn::Track { stream: 3 }));
    assert!(item.estimate.is_none());
    guess();
    b.queue.set(&ids, &read(r#"{ "name": "ใหม่" }"#)).unwrap();
    let item = b.item(&ids[0]);
    assert!(
        item.job.crop.is_some() && item.job.burn.is_some() && item.estimate.is_some(),
        "ไม่ส่งต้องคงเดิม"
    );
    b.queue.set(&ids, &read(r#"{ "crop": null }"#)).unwrap();
    let item = b.item(&ids[0]);
    assert!(item.job.crop.is_none() && item.job.burn.is_some());
    b.queue.set(&ids, &read(r#"{ "burn": null }"#)).unwrap();
    assert!(b.item(&ids[0]).job.burn.is_none());
}

/// ช่วงเวลาเป็นของเรื่องนั้นเรื่องเดียว จำข้ามการปิดโปรแกรม · เปลี่ยนแล้วขนาดที่คาดไว้ใช้ไม่ได้ ผลที่มาช้าก็ต้องทิ้ง
/// ป้ายภาพเป็นของเรื่องที่เลือก ไม่ทำให้ขนาดที่คาดไว้ใช้ไม่ได้ · ว่างคือกลับไปตามต้นฉบับ
#[test]
fn a_view_label_belongs_to_one_movie() {
    let read = |json: &str| serde_json::from_str::<Change>(json).unwrap();
    let b = bench("edit-view");
    let ids = b.add(&["a", "b"]);
    let made = Estimate {
        bytes: 9,
        ..Estimate::default()
    };
    b.queue.estimated(&ids[0], &b.item(&ids[0]).job, &made);
    b.queue
        .set(&ids[..1], &read(r#"{ "view": "360" }"#))
        .unwrap();
    assert_eq!(b.item(&ids[0]).job.view, "360");
    assert_eq!(b.item(&ids[1]).job.view, "");
    assert!(b.item(&ids[0]).estimate.is_some());
    b.queue.set(&ids, &read(r#"{ "name": "ใหม่" }"#)).unwrap();
    assert_eq!(b.item(&ids[0]).job.view, "360", "ไม่ส่งมาคือคงเดิม");
    b.queue.set(&ids, &read(r#"{ "view": "" }"#)).unwrap();
    assert_eq!(b.item(&ids[0]).job.view, "");
}

#[test]
fn zones_belong_to_one_movie() {
    let read = |json: &str| serde_json::from_str::<Change>(json).unwrap();
    let b = bench("edit-zones");
    let ids = b.add(&["a", "b"]);
    let old = b.item(&ids[0]).job;
    let made = Estimate {
        bytes: 9,
        ..Estimate::default()
    };
    b.queue.estimated(&ids[0], &old, &made);
    let one = r#"{ "zones": [{ "from": 1.5, "to": 60, "mode": "qp", "value": 28 }] }"#;
    b.queue.set(&ids[..1], &read(one)).unwrap();
    let want = Zone {
        from: 1.5,
        to: 60.0,
        mode: "qp".into(),
        value: 28.0,
    };
    let item = b.item(&ids[0]);
    assert_eq!(item.job.zones, std::slice::from_ref(&want));
    assert_eq!(item.estimate, None);
    b.queue.estimated(&ids[0], &old, &made);
    assert_eq!(b.item(&ids[0]).estimate, None, "ผลของตอนยังไม่แยกช่วง");
    b.queue.set(&ids, &read(r#"{ "name": "ใหม่" }"#)).unwrap();
    assert!(b.item(&ids[1]).job.zones.is_empty());
    let b = b.reopen();
    assert_eq!(b.item(&ids[0]).job.zones, [want]);
    b.queue.set(&ids, &read(r#"{ "zones": [] }"#)).unwrap();
    assert!(b.item(&ids[0]).job.zones.is_empty());
}
