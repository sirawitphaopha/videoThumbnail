use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::time::Duration;

use super::super::edit::Change;
use super::super::testkit::*;
use super::super::{EncodeItem, EncodeQueue};
use super::*;
use crate::vencode::segment::testkit::{assert_every_number, numbered};
use crate::vencode::spec::{EncodeSpec, ScoreAim, TrackPick, VideoSpec};
use crate::vencode::testkit::listing;

/// หนังสิบวินาทีหนึ่งเรื่องในคิว ใช้เครื่องยนต์จริง แบ่งท่อนละสองวินาที ช้าพอให้หยุดกลางท่อนได้
fn ready(tag: &str, mode: &str) -> (Bench, String) {
    let b = bench(tag);
    b.world.engine.store(true, Ordering::SeqCst);
    b.world.long.store(2, Ordering::SeqCst);
    let dir = b.dir.path().join("หนัง");
    std::fs::create_dir_all(&dir).unwrap();
    let film = numbered(&dir, "ก.mkv", 240, "1280x720");
    let mut recipe = recipe(mode);
    recipe.spec.video = VideoSpec {
        encoder: "x264".into(),
        params: [("preset".into(), "veryslow".into())].into(),
        ..recipe.spec.video
    };
    recipe.spec.video.rate.score = (mode == "score").then(ScoreAim::default);
    let files = vec![file(&film.to_string_lossy())];
    let id = b.queue.add(files, &recipe).unwrap().remove(0);
    b.until("อ่านไฟล์", |q| q.items[0].look.is_some());
    set(&b, &id, r#"{ "segments": "on" }"#);
    (b, id)
}

fn set(b: &Bench, id: &str, change: &str) {
    let change: Change = serde_json::from_str(change).unwrap();
    b.queue.set(&[id.into()], &change).unwrap();
}

fn home(dir: &str) -> Home {
    Home {
        id: "enc-1".into(),
        dir: dir.into(),
        asked: dir.into(),
        job: None,
    }
}

fn out(b: &Bench) -> PathBuf {
    PathBuf::from(b.world.set.lock().unwrap().dir.clone())
}

/// โฟลเดอร์ท่อนที่ยังเหลือในปลายทาง
fn folders(b: &Bench) -> usize {
    let all = listing(&out(b));
    all.iter()
        .filter(|n| n.starts_with(".encode.partial-"))
        .count()
}

/// เริ่มแล้วรอจนท่อนแรกเสร็จ
fn run_until_one_piece(b: &Bench, id: &str) {
    b.queue.start(None).unwrap();
    let dir = out(b);
    b.until("ท่อนแรกเสร็จ", |_| {
        std::thread::sleep(Duration::from_millis(20));
        segment::kept(&dir, id).is_some()
    });
}

/// ทำต่อจากท่อนที่ค้างไว้ ไม่ได้เริ่มใหม่ · เรื่องปกติไม่ขึ้นเป็นคำเตือนในแถวที่เสร็จ
fn assert_went_on(notes: &[String]) {
    assert!(
        notes
            .iter()
            .all(|n| !n.contains("ท่อน") && !n.contains("ทำใหม่")),
        "{notes:?}"
    );
}

fn stopped(b: &Bench, id: &str) -> EncodeItem {
    run_until_one_piece(b, id);
    b.queue.stop(Some(id)).unwrap();
    b.until_idle();
    b.item(id)
}

/// แก้ค่าพอดีกับที่คิวหยิบเรื่องนั้นไป ท่อนที่กำลังทำต้องไม่ถูกลบ · กำลังลบท่อนเก่าอยู่ คิวรอก่อน (AUDIT encode ข้อ 75)
#[test]
fn clearing_old_pieces_never_meets_a_running_film() {
    let (b, id) = ready("venc-q-race", "crf");
    run_until_one_piece(&b, &id);
    let ids = [id.clone()];
    assert_eq!(b.queue.clear_parts(&ids), Vec::<String>::new());
    assert!(segment::kept(&out(&b), &id).is_some(), "ท่อนที่กำลังทำหาย");
    b.queue.stop(Some(&id)).unwrap();
    b.until_idle();

    b.queue.steer(|g| g.clearing.push(id.clone())).unwrap();
    b.queue.retry(&ids).unwrap();
    b.queue.start(None).unwrap();
    std::thread::sleep(Duration::from_millis(700));
    assert_eq!(b.states(), "ก wait");
    assert!(b.queue.view().running, "รอลบท่อน ไม่ใช่จบคิว");
    b.queue.steer(|g| g.clearing.clear()).unwrap();
    b.until("เริ่มทำ", |q| {
        q.items[0].state == EncodeState::Work
    });
    b.queue.stop(None).unwrap();
    b.until_idle();
    b.queue.forget_segments(&id).unwrap();
    assert_eq!(folders(&b), 0);
}

/// หยุดแล้วบอกว่าเก็บอะไรไว้ กดทำต่อได้ไฟล์ครบ แล้วไม่เหลือท่อนค้าง
#[test]
fn a_stopped_film_shows_its_pieces_and_goes_on() {
    let (b, id) = ready("venc-q-seg", "crf");
    let item = stopped(&b, &id);
    let kept = item.segments.clone().unwrap();
    assert_eq!((item.state, kept.total), (EncodeState::Stop, 5));
    assert!((1..5).contains(&kept.done) && kept.bytes > 0, "{kept:?}");
    let seen = b.saved()["items"][0]["segments"].clone();
    assert_eq!(seen["done"], kept.done);
    assert!(kept.next.is_some_and(|n| (1..=5).contains(&n)), "{kept:?}");
    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    assert_eq!(b.item(&id).segments, Some(kept), "ยังบอกอยู่ระหว่างรอ");
    b.queue.start(None).unwrap();
    b.until_idle();
    let item = b.item(&id);
    let made = item.result.clone().unwrap();
    assert_went_on(&made.notes);
    assert_every_number(Path::new(&made.path), 240, "ทำต่อในคิว");
    assert_eq!((item.segments, folders(&b)), (None, 0));
    assert_eq!(b.saved()["parts"], serde_json::json!([]));
    let working = |q: &EncodeQueue| q.items[0].state == EncodeState::Work;
    let said = b.world.said.lock().unwrap();
    assert!(
        said.iter()
            .filter(|q| working(q))
            .all(|q| q.items[0].segments.is_none())
    );
}

/// ปิดโปรแกรมกลางท่อนแล้วเปิดใหม่ · ไดรฟ์ที่ยังไม่เสียบไม่ใช่ท่อนหาย
#[test]
fn closing_the_program_keeps_the_pieces() {
    let (b, id) = ready("venc-q-seg-close", "crf");
    run_until_one_piece(&b, &id);
    let b = b.reopen();
    let item = b.item(&id);
    assert!(
        item.state == EncodeState::Wait && item.segments.is_some(),
        "{item:?}"
    );

    // ไฟดับ ไฟล์คิวยังบอกว่ากำลังทำ และไม่ได้จดว่ามีท่อน
    let mut dead = b.saved();
    dead["items"][0]["state"] = "work".into();
    dead["items"][0].as_object_mut().unwrap().remove("segments");
    std::fs::write(b.queue_file(), dead.to_string()).unwrap();
    let b = b.reopen();
    let found = |q: &EncodeQueue| q.items[0].segments.is_some();
    b.until("เจอท่อนเดิม", found);
    let kept = b.item(&id).segments;
    assert_eq!(b.item(&id).state, EncodeState::Wait);

    // ย้ายโฟลเดอร์ปลายทางไปไดรฟ์ที่ไม่มีจริง แล้วเปิดใหม่
    let away = ('A'..='Z').map(|c| format!("{c}:\\แปลงแล้ว"));
    let away = away.into_iter().find(|d| is_away(Path::new(d))).unwrap();
    let home = out(&b).to_string_lossy().to_string();
    let _ = b.queue.record(|g| g.parts[0].dir.clone_from(&away));
    b.world.set.lock().unwrap().dir.clone_from(&away);
    let b = b.reopen();
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(b.item(&id).segments, kept, "ไดรฟ์ถอดออกอยู่");

    let _ = b.queue.record(|g| g.parts[0].dir.clone_from(&home));
    b.world.set.lock().unwrap().dir = home;
    b.world.engine.store(true, Ordering::SeqCst);
    b.world.long.store(2, Ordering::SeqCst);
    b.queue.start(None).unwrap();
    b.until_idle();
    let made = b.item(&id).result.unwrap();
    assert_went_on(&made.notes);
    assert_every_number(Path::new(&made.path), 240, "ปิดเปิดโปรแกรม");
    assert_eq!(folders(&b), 0);
}

/// แก้เสียง ชื่อ หรือกฎแบ่งท่อน ท่อนยังใช้ได้ · แก้ค่าของภาพ ท่อนยังอยู่แต่บอกว่าทำต่อไม่ได้ แก้กลับแล้วใช้ได้อีก (AUDIT encode ข้อ 106)
/// ลบเองเพื่อเอาที่คืนได้ เอาเรื่องออกแล้วลบให้
#[test]
fn pieces_stay_until_nobody_can_need_them() {
    let (b, id) = ready("venc-q-seg-drop", "crf");
    let kept = stopped(&b, &id).segments;
    set(
        &b,
        &id,
        r#"{ "name": "ชื่อใหม่", "tracks": [{ "stream": 1, "keep": false }], "segments": "auto" }"#,
    );
    assert_eq!((b.item(&id).segments, folders(&b)), (kept.clone(), 1));
    let picked = b.item(&id).job.tracks;
    assert_eq!(
        picked,
        [TrackPick {
            stream: 1,
            ..TrackPick::default()
        }]
    );
    b.queue.forget_segments(&id).unwrap();
    assert_eq!((b.item(&id).segments, folders(&b)), (None, 0));

    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    set(&b, &id, r#"{ "segments": "on" }"#);
    let kept = stopped(&b, &id).segments;
    let was: EncodeSpec = b.item(&id).job.spec;
    let spec = |crf: f64| {
        let mut spec = was.clone();
        spec.video.rate.crf = crf;
        serde_json::json!({ "spec": spec }).to_string()
    };
    set(&b, &id, &spec(31.0));
    let edited = b.item(&id).segments.unwrap();
    assert_eq!(edited.stale.as_deref(), Some(EDITED));
    assert_eq!((edited.done, folders(&b)), (kept.clone().unwrap().done, 1));
    let known = b.queue.known_of(&b.item(&id).job);
    assert!(!known.kept, "ไม่ใช่เหตุให้แบ่งท่อนอีก");
    set(&b, &id, &spec(was.video.rate.crf));
    assert_eq!(b.item(&id).segments, kept, "แก้กลับเป็นค่าเดิม");

    // เริ่มด้วยค่าใหม่ ท่อนเก่าอยู่ข้าง ๆ จนไฟล์ใหม่ผ่าน แล้วหายไปพร้อมกัน
    set(&b, &id, &spec(31.0));
    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    b.queue.start(None).unwrap();
    b.until("เริ่มชุดใหม่", |_| folders(&b) == 2);
    b.until_idle();
    let made = b.item(&id).result.unwrap();
    assert!(made.notes[0].contains("เริ่มทำใหม่ทั้งเรื่อง"), "{:?}", made.notes);
    assert_eq!((b.item(&id).segments, folders(&b)), (None, 0));

    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    run_until_one_piece(&b, &id);
    assert_eq!(b.queue.forget_segments(&id).unwrap_err().kind, "busy");
    b.queue.stop(None).unwrap();
    b.until_idle();
    b.queue.remove(std::slice::from_ref(&id)).unwrap();
    assert_eq!(folders(&b), 0, "เอาออกจากคิว");
    assert_eq!(b.saved()["parts"], serde_json::json!([]));
}

/// หน้าจอถามว่าจะแบ่งไหม ใช้เวลาที่คาดไว้ของเรื่องเดียวกัน สลับกฎแบ่งท่อนแล้วผลที่คาดไว้ยังใช้ได้
#[test]
fn the_switch_does_not_forget_the_estimate() {
    let b = bench("venc-q-seg-known");
    let id = b.add(&["a"]).remove(0);
    let job = b.item(&id).job;
    assert_eq!(b.queue.known_of(&job), Known::default());
    let made = crate::vencode::size::Estimate {
        seconds: 5000.0,
        ..Default::default()
    };
    b.queue.estimated(&id, &job, &made);
    set(&b, &id, r#"{ "segments": "on" }"#);
    assert_eq!(b.item(&id).estimate, Some(made));
    let known = b.queue.known_of(&job);
    assert_eq!((known.seconds, known.kept), (Some(5000.0), false));
}

/// เรื่องที่ตั้งคะแนน หา crf ครั้งเดียว ทำต่อแล้วใช้เลขเดิม ไม่หาซ้ำและไม่เริ่มใหม่
#[test]
fn a_scored_film_goes_on_without_hunting_again() {
    let (b, id) = ready("venc-q-seg-score", "score");
    stopped(&b, &id);
    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    let made = b.item(&id).result.unwrap();
    assert_went_on(&made.notes);
    let hunts = b
        .world
        .log()
        .iter()
        .filter(|l| l.starts_with("หา "))
        .count();
    assert_eq!(hunts, 1);
}

/// เอาเรื่องออกตอนไดรฟ์ถอดอยู่ ยังจำว่ามีท่อนค้าง เปิดโปรแกรมครั้งที่ไดรฟ์กลับมาจึงลบให้
#[test]
fn pieces_on_an_unplugged_drive_are_remembered() {
    let b = bench("venc-q-seg-away");
    let away = ('A'..='Z').map(|c| format!("{c}:\\แปลงแล้ว"));
    let away = away.into_iter().find(|d| is_away(Path::new(d))).unwrap();
    let _ = b.queue.record(|g| g.remember_parts(home(&away)));
    let left = b.queue.drop_parts(&["enc-1".into()]);
    assert!(left[0].contains("ไม่ได้ต่ออยู่"), "{left:?}");
    let b = b.reopen();
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(b.saved()["parts"][0]["id"], "enc-1");
    let here = b.dir.path().to_string_lossy().to_string();
    let _ = b.queue.record(|g| g.parts[0].dir = here);
    let b = b.reopen();
    b.until("ลบให้แล้ว", |_| {
        b.saved()["parts"] == serde_json::json!([])
    });
}

/// ไฟล์คิวรุ่นก่อนไม่มีช่องของท่อนและกฎแบ่งท่อน เปิดได้ ได้ค่าอัตโนมัติ
#[test]
fn an_older_queue_file_opens() {
    let b = bench("venc-q-seg-old");
    b.add(&["a"]);
    let mut old = b.saved();
    old.as_object_mut().unwrap().remove("parts");
    old["items"][0]["job"]
        .as_object_mut()
        .unwrap()
        .remove("segments");
    let path = b.queue_file();
    let text = old.to_string();
    std::fs::write(&path, &text).unwrap();
    let _ = std::fs::remove_file(path.with_extension("json.bak"));
    let b = b.reopen();
    let view = b.queue.view();
    assert_eq!((view.items.len(), view.broken), (1, None));
    assert_eq!(
        serde_json::to_value(&view.items[0].job).unwrap()["segments"],
        "auto"
    );
    assert!(
        serde_json::to_value(&view.items[0])
            .unwrap()
            .get("segments")
            .is_none()
    );
}

/// แม่แบบแยกโฟลเดอร์ตามวัน หยุดไว้เมื่อวานแล้วทำต่อวันนี้ กลับไปทำต่อในโฟลเดอร์ของเมื่อวาน (BUGS ข้อ 1217)
#[test]
fn yesterdays_folder_is_gone_back_to() {
    let (b, id) = ready("venc-q-seg-date", "crf");
    let (all, rule) = (out(&b), "{date}\\{name}");
    b.world.set.lock().unwrap().name_rule = rule.into();
    let asked = format!("{}|{rule}", all.display());
    b.queue.start(None).unwrap();
    b.until("ท่อนแรกเสร็จ", |_| {
        std::thread::sleep(Duration::from_millis(20));
        b.queue.unfinished(&id, &asked).is_some()
    });
    b.queue.stop(Some(&id)).unwrap();
    b.until_idle();
    let (today, kept) = b.queue.unfinished(&id, &asked).unwrap();
    assert_eq!(b.item(&id).segments.as_ref(), Some(&kept));
    let before = all.join("2026-01-02");
    std::fs::rename(&today, &before).unwrap();
    let old = before.to_string_lossy().to_string();
    let _ = b.queue.record(|g| {
        g.parts[0].dir.clone_from(&old);
        g.items[0].segments = None;
    });

    let b = b.reopen();
    b.until(
        "เจอท่อนในโฟลเดอร์ย่อย",
        |q| q.items[0].segments.as_ref() == Some(&kept),
    );
    b.world.engine.store(true, Ordering::SeqCst);
    b.world.long.store(2, Ordering::SeqCst);
    b.queue.retry(std::slice::from_ref(&id)).unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    let made = b.item(&id).result.unwrap();
    assert_went_on(&made.notes);
    assert_eq!(Path::new(&made.path), before.join("ก.mkv"));
    assert_every_number(Path::new(&made.path), 240, "ข้ามวัน");
    assert_eq!(listing(&before), ["ก.mkv"]);
}
