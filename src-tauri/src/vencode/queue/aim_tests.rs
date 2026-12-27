use super::super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::compare::score::ScoreKind;
use crate::vencode::history;
use crate::vencode::picture::Borders;
use crate::vencode::queue::edit::Change;
use crate::vencode::queue::intake::Recipe;
use crate::vencode::queue::{EncodeQueue, EncodeState};
use crate::vencode::spec::{ScoreAim, TrackPick, Zone};

fn scored() -> Recipe {
    let mut recipe = recipe("score");
    recipe.spec.video.rate.score = Some(ScoreAim {
        kind: ScoreKind::Vmaf,
        value: 90.0,
    });
    recipe
}

/// ใส่เรื่องที่ตั้งคะแนน รอจนอ่านไฟล์กับหาขอบดำครบ
fn add(b: &Bench, names: &[&str]) -> Vec<String> {
    let ids = b.add_as(names, &scored()).unwrap();
    b.add(&[]);
    ids
}

fn hunts(b: &Bench) -> Vec<String> {
    let log = b.world.log();
    let found = log.iter().filter_map(|l| l.strip_prefix("หา "));
    found.map(String::from).collect()
}

/// หาเป็นขั้นแรก แปลงด้วย crf ที่ได้ แถบเดินต่อจากที่หา · จดผลกับไฟล์ ค่าในคิวไม่ถูกแก้
#[test]
fn a_scored_item_is_aimed_before_it_is_encoded() {
    let b = bench("venc-aim");
    let ids = add(&b, &["a"]);
    b.add(&["b"]);
    let before = b.item(&ids[0]).job;
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    assert_eq!(b.world.log(), ["หา a", "เริ่ม a", "จบ a", "เริ่ม b", "จบ b"]);
    let coded = b.world.coded.lock().unwrap().clone();
    assert_eq!(coded[0].1.video.rate.crf, FOUND);
    assert_eq!(coded[0].0.bar, [SHARE, 100.0]);
    assert_eq!(coded[0].0.expect, Some(700), "ขนาดที่คาดจากการหา");
    assert_eq!(coded[1].0, Before::default());
    let item = b.item(&ids[0]);
    let found = item.found.clone().unwrap();
    assert_eq!(item.job, before, "ค่าในคิวเป็นของผู้ใช้");
    assert_eq!(item.estimate, found.estimate);
    let made = item.result.unwrap().found;
    assert_eq!((made, made.unwrap().crf), (found.aimed(), FOUND));
    let all = history::all(&b.queue.history()).unwrap();
    let rate = &all[0].spec.video.rate;
    assert_eq!((rate.mode.as_str(), rate.crf), ("score", FOUND));
    assert_eq!(all[0].result.found, made);
    assert_eq!((all[0].score.clone(), all[1].result.found), (None, None));
}

/// หาไว้ก่อนแล้วไม่หาซ้ำ แถบเริ่มที่ศูนย์
#[test]
fn a_known_answer_is_not_hunted_again() {
    let b = bench("venc-aim-known");
    let ids = add(&b, &["a"]);
    let job = b.item(&ids[0]).job;
    b.queue.aimed(&ids[0], &job, &answer(Some(17.3)));
    assert_eq!(b.queue.known_aim(&ids[0], &job).unwrap().crf, Some(17.3));
    assert_eq!(b.saved()["items"][0]["found"]["crf"], 17.3);
    let b = b.reopen();
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(hunts(&b), Vec::<String>::new());
    let coded = b.world.coded.lock().unwrap().clone();
    assert_eq!(
        (coded[0].0.bar, coded[0].1.video.rate.crf),
        ([0.0, 100.0], 17.3)
    );
}

/// ทำคะแนนไม่ได้ เรื่องนั้นล้มพร้อมเหตุผล เรื่องอื่นทำต่อ · สั่งลองใหม่แล้วหาให้ใหม่จริง
#[test]
fn an_impossible_score_fails_one_item() {
    let b = bench("venc-aim-cannot");
    b.world.cannot("a");
    let ids = add(&b, &["a", "b"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a fail b done");
    let item = b.item(&ids[0]);
    let problem = item.problem.unwrap();
    assert_eq!(
        (problem.kind.as_str(), problem.title.as_str()),
        ("score", "ทำคะแนนที่ตั้งไว้ไม่ได้")
    );
    assert_eq!(problem.detail, ["ได้สูงสุด 82.4", "ไฟล์ต้นฉบับ a.mkv ไม่ถูกแตะ"]);
    assert_eq!((item.found.unwrap().crf, item.result), (None, None));
    assert!(
        !b.world.log().contains(&"เริ่ม a".to_string()),
        "ต้องไม่เริ่มแปลง"
    );
    b.queue.retry(&ids[..1]).unwrap();
    assert_eq!(b.item(&ids[0]).found, None);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(hunts(&b), ["a", "b", "a"]);
}

/// ผลเป็นของค่าชุดที่ลอง แก้อะไรที่เปลี่ยนภาพหรือขนาดแล้วล้าง · ผลของค่าเก่าที่มาช้าทิ้ง
#[test]
fn an_answer_belongs_to_its_settings() {
    let b = bench("venc-aim-old");
    let ids = add(&b, &["a"]);
    let job = b.item(&ids[0]).job;
    let keeps = |change: Change| {
        b.queue
            .set(
                &ids,
                &Change {
                    spec: Some(job.spec.clone()),
                    tracks: Some(vec![]),
                    crop: Some(None),
                    burn: Some(None),
                    zones: Some(vec![]),
                    ..Change::default()
                },
            )
            .unwrap();
        let now = b.item(&ids[0]).job;
        b.queue.aimed(&ids[0], &now, &answer(Some(20.0)));
        assert!(b.item(&ids[0]).found.is_some());
        b.queue.set(&ids, &change).unwrap();
        let item = b.item(&ids[0]);
        assert_eq!(item.found.is_some(), item.estimate.is_some());
        item.found.is_some()
    };
    let name = Change {
        name: Some("ชื่อใหม่".into()),
        ..Change::default()
    };
    assert!(keeps(name), "เปลี่ยนชื่อ ผลยังใช้ได้");
    let crop = Borders {
        top: 2,
        ..Borders::default()
    };
    let zone = Zone {
        to: 5.0,
        mode: "qp".into(),
        value: 20.0,
        ..Zone::default()
    };
    let track = TrackPick {
        stream: 1,
        keep: true,
        ..TrackPick::default()
    };
    let mut higher = job.spec.clone();
    higher.video.rate.score = Some(ScoreAim::default());
    for (what, change) in [
        (
            "คะแนน",
            Change {
                spec: Some(higher.clone()),
                ..Change::default()
            },
        ),
        (
            "ขอบ",
            Change {
                crop: Some(Some(crop)),
                ..Change::default()
            },
        ),
        (
            "ช่วง",
            Change {
                zones: Some(vec![zone]),
                ..Change::default()
            },
        ),
        (
            "แทร็ก",
            Change {
                tracks: Some(vec![track]),
                ..Change::default()
            },
        ),
    ] {
        assert!(!keeps(change), "{what}");
    }
    let now = b.item(&ids[0]).job;
    b.queue.aimed(&ids[0], &now, &answer(Some(20.0)));
    b.queue.langs(&ids, &["jpn".to_string()], &[]).unwrap();
    assert_eq!(b.item(&ids[0]).found, None, "กฎภาษาเปลี่ยนแทร็ก");
    let mut old = job.clone();
    old.spec = higher;
    b.queue.aimed(&ids[0], &old, &answer(Some(20.0)));
    assert_eq!(b.item(&ids[0]).found, None, "ผลของค่าอื่น");
}

/// หยุดระหว่างหา เป็นหยุด ไม่ใช่พัง และไม่ได้แปลง
#[test]
fn stopping_while_aiming_is_a_stop() {
    let b = bench("venc-aim-stop");
    b.world.act("a", Act::Hold);
    let ids = add(&b, &["a"]);
    b.queue.start(None).unwrap();
    b.until("กำลังหา", |_: &EncodeQueue| {
        !hunts(&b).is_empty()
    });
    b.queue.stop(None).unwrap();
    b.until_idle();
    let item = b.item(&ids[0]);
    assert_eq!((item.state, item.found), (EncodeState::Stop, None));
    assert_eq!(b.world.log(), ["หา a"]);
}

/// ไดรฟ์ตึงต้องรู้ขนาดก่อนเริ่ม หาตอนนั้นแล้วจำไว้ ไม่หาอีกตอนแปลง · ทำคะแนนไม่ได้ไม่กินที่
#[test]
fn a_tight_drive_aims_once_before_starting() {
    let b = bench("venc-aim-space");
    b.world.cannot("b");
    add(&b, &["a", "b"]);
    b.world
        .free
        .store(100 << 20, std::sync::atomic::Ordering::SeqCst);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b fail");
    assert_eq!(hunts(&b), ["a", "b"]);
    assert!(
        b.world.tried.lock().unwrap().is_empty(),
        "ห้ามคาดด้วย crf ที่ค้างอยู่"
    );
}

/// คิวรุ่นก่อนไม่มีช่อง score กับ found เปิดได้และบันทึกกลับได้หน้าตาเดิม
#[test]
fn a_queue_from_before_this_opens_unchanged() {
    let dir = TempDir::new("venc-aim-before");
    let file = dir.path().join("encode-queue.json");
    let old = r#"{"items":[{"id":"enc-1","job":{"src":"D:\\a.mkv","spec":{"video":{"encoder":"x264","rate":{"mode":"crf","crf":18.0,"kbps":0,"passes":2,"sizeMb":0.0,"maxKbps":0,"bufKbps":0}}}},"state":"wait"}]}"#;
    std::fs::write(&file, old).unwrap();
    let read = super::super::file::load(&file);
    assert_eq!(read.broken, None);
    let item = &read.items[0];
    let rate = &item.job.spec.video.rate;
    assert_eq!(
        (rate.by(), rate.crf, rate.aim(), item.job.aims()),
        ("crf".into(), 18.0, None, false)
    );
    assert_eq!(item.found, None);
    let saved = serde_json::to_value(rate).unwrap();
    let before: serde_json::Value = serde_json::from_str(old).unwrap();
    assert_eq!(saved, before["items"][0]["job"]["spec"]["video"]["rate"]);
}
