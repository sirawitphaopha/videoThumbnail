//! เทสการเดินคิว เริ่ม พัก หยุด พัง ปิดโปรแกรม (BUGS ข้อ 1069) · ใช้ของปลอมทั้งหมด ไม่เรียก ffmpeg
use std::sync::atomic::Ordering;

use super::edit::Change;
use super::testkit::*;
use super::{EncodeState, Finished};
use crate::scene::SceneJob;
use crate::scene::coded::JoinJob;
use crate::vencode::history;
use crate::vencode::power::After;
use crate::vencode::spec::EncodeJob;

/// ทีละเรื่องตามลำดับในคิว จดลงไฟล์ บอกผลรวมครั้งเดียวตอนจบ
#[test]
fn one_at_a_time_in_order() {
    let b = bench("venc-q-order");
    let ids = b.add(&["a", "b", "c"]);
    b.queue.move_to(&ids[2], 0).unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "c done a done b done");
    assert_eq!(
        b.world.log(),
        ["เริ่ม c", "จบ c", "เริ่ม a", "จบ a", "เริ่ม b", "จบ b"]
    );
    assert_eq!(b.world.most_at_once.load(Ordering::SeqCst), 1);
    let end = Finished {
        done: 3,
        failed: 0,
        damaged: 0,
        saved: 900_000_000,
        after: After::Nothing,
    };
    assert_eq!(*b.world.ends.lock().unwrap(), [end]);
    let toasts = b.world.toasts.lock().unwrap().clone();
    assert_eq!(toasts, [("c".into(), 2), ("a".into(), 1), ("b".into(), 0)]);
    assert_eq!(b.saved()["items"][0]["state"], "done");
    assert_eq!(
        b.saved()["items"][0]["job"]["outDir"],
        "",
        "ไม่ตรึงโฟลเดอร์ไว้กับเรื่อง"
    );
    let done = b.item(&ids[0]);
    assert!(done.finished.is_some() && done.result.unwrap().path.contains("แปลงแล้ว"));
}

/// สองเรื่องพร้อมกัน แล้วเพิ่มเป็นสามกลางทาง คิวหยิบเพิ่มเองโดยไม่ต้องกดอะไร
#[test]
fn several_at_once_follow_the_setting() {
    let b = bench("venc-q-two");
    for name in ["a", "b", "c", "d"] {
        b.world.act(name, Act::Hold);
    }
    b.world.jobs(2);
    b.add(&["a", "b", "c", "d"]);
    b.queue.start(None).unwrap();
    b.until("ทำสองเรื่อง", |q| {
        q.items.iter().filter(|i| is(EncodeState::Work)(i)).count() == 2
    });
    std::thread::sleep(std::time::Duration::from_millis(30));
    assert_eq!(b.states(), "a work b work c wait d wait");
    b.world.jobs(3);
    b.until("ทำสามเรื่อง", |_| {
        b.world.log().contains(&"เริ่ม c".into())
    });
    b.world.act("b", Act::Done);
    b.until("เรื่องที่สี่เริ่ม", |q| {
        is(EncodeState::Work)(&q.items[3])
    });
    assert_eq!(b.states(), "a work b done c work d work");
    for name in ["a", "c", "d"] {
        b.world.act(name, Act::Done);
    }
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done d done");
    assert_eq!(b.world.most_at_once.load(Ordering::SeqCst), 3);
}

/// การ์ด AMD ทำสองงานพร้อมกันแล้วค้าง คิวทำทีละเรื่อง · เรื่องที่ใช้ตัวอื่นไม่ต้องรอ
#[test]
fn amd_cards_work_one_movie_at_a_time() {
    let b = bench("venc-q-amd");
    for name in ["a", "b", "c"] {
        b.world.act(name, Act::Hold);
    }
    b.world.jobs(3);
    let ids = b.add(&["a", "b", "c"]);
    for (id, encoder) in ids.iter().zip(["hevc_amf", "av1_amf", "x265"]) {
        let mut spec = recipe("crf").spec;
        spec.video.encoder = encoder.into();
        let change = Change {
            spec: Some(spec),
            ..Change::default()
        };
        b.queue.set(std::slice::from_ref(id), &change).unwrap();
    }
    b.queue.start(None).unwrap();
    b.until("เรื่องที่ไม่ได้ใช้การ์ดเริ่ม", |q| is(EncodeState::Work)(&q.items[2]));
    std::thread::sleep(std::time::Duration::from_millis(30));
    assert_eq!(b.states(), "a work b wait c work");
    b.world.act("a", Act::Done);
    b.until("การ์ดว่างแล้วหยิบต่อเอง", |q| is(EncodeState::Work)(&q.items[1]));
    b.world.act("b", Act::Done);
    b.world.act("c", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done");
}

/// พัง ล้มกลางโค้ด และอ่านไฟล์ไม่ได้ ไม่หยุดคิว ทุกเรื่องมีเหตุผล กดลองใหม่แล้วทำต่อได้
#[test]
fn a_failure_never_stops_the_queue() {
    let b = bench("venc-q-fail");
    b.world.act("a", Act::Fail);
    b.world.act("b", Act::Panic);
    let ids = b.add(&["a", "b", "อ่านไม่ได้", "d"]);
    assert_eq!(b.item(&ids[2]).bad.as_deref(), Some("อ่านไฟล์นี้ไม่ได้"));
    b.world.act("อ่านไม่ได้", Act::Fail);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a fail b fail อ่านไม่ได้ fail d done");
    for id in &ids[..3] {
        let why = b.item(id).problem.unwrap();
        assert!(!why.title.is_empty() && !why.detail.is_empty(), "{why:?}");
    }
    let end = b.world.ends.lock().unwrap()[0];
    assert_eq!((end.done, end.failed), (1, 3));

    b.world.act("a", Act::Done);
    b.queue.retry(&ids[..1]).unwrap();
    assert_eq!(b.item(&ids[0]).problem, None);
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b fail อ่านไม่ได้ fail d done");
}

/// พักแล้วเรื่องที่ทำอยู่ทำจนจบ ไม่หยิบเรื่องถัดไป ไม่ถือว่าคิวจบ · กดทำต่อระหว่างพักก็ได้ กดเริ่มใหม่ก็ได้
#[test]
fn pausing_finishes_the_current_one() {
    let b = bench("venc-q-pause");
    b.queue.set_after(After::Shutdown).unwrap();
    b.world.act("a", Act::Hold);
    b.add(&["a", "b", "c"]);
    b.queue.start(None).unwrap();
    b.until("a เริ่ม", |q| is(EncodeState::Work)(&q.items[0]));
    b.queue.pause(true).unwrap();
    assert!(b.queue.view().pausing);
    b.world.act("a", Act::Done);
    b.world.act("b", Act::Hold);
    let end = b.until_idle();
    assert_eq!(b.states(), "a done b wait c wait");
    assert!(!end.pausing && end.after == After::Shutdown);
    assert!(b.world.ends.lock().unwrap().is_empty(), "พักแล้วห้ามสั่งปิดเครื่อง");

    b.queue.start(None).unwrap();
    b.until("b เริ่ม", |q| is(EncodeState::Work)(&q.items[1]));
    b.queue.pause(true).unwrap();
    b.queue.pause(false).unwrap();
    b.world.act("b", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done");
    let ends = b.world.ends.lock().unwrap().clone();
    assert_eq!(
        (ends.len(), ends[0].done, ends[0].after),
        (1, 2, After::Shutdown)
    );
}

#[test]
fn pausing_an_idle_queue_does_nothing() {
    let b = bench("venc-q-pause-idle");
    b.queue.pause(true).unwrap();
    assert!(!b.queue.view().pausing);
}

/// หยุดเรื่องเดียว อีกเรื่องที่ทำพร้อมกันกับเรื่องที่รอทำต่อ
#[test]
fn stopping_one_leaves_the_others() {
    let b = bench("venc-q-stop-one");
    b.world.act("a", Act::Hold);
    b.world.act("b", Act::Hold);
    b.world.jobs(2);
    let ids = b.add(&["a", "b", "c"]);
    b.queue.start(None).unwrap();
    b.until("ทำสองเรื่อง", |q| {
        q.items[..2].iter().all(is(EncodeState::Work))
    });
    b.queue.stop(Some(&ids[2])).unwrap();
    assert!(
        is(EncodeState::Wait)(&b.item(&ids[2])),
        "เรื่องที่ยังไม่ทำ ไม่มีอะไรให้หยุด"
    );
    b.queue.stop(Some(&ids[0])).unwrap();
    b.until("c เสร็จ", |q| is(EncodeState::Done)(&q.items[2]));
    assert_eq!(b.states(), "a stop b work c done");
    assert_eq!(b.item(&ids[0]).problem.unwrap().title, "หยุดแล้ว");
    b.world.act("b", Act::Done);
    b.until_idle();
    let end = b.world.ends.lock().unwrap()[0];
    assert_eq!((end.done, end.failed), (2, 0), "หยุดเองไม่นับว่าพัง");
}

/// หยุดทั้งคิวตอนทำพร้อมกันหลายเรื่อง ทุกเรื่องที่ทำอยู่หยุด เรื่องที่รอยังรอ ไม่ถือว่าคิวจบ
#[test]
fn stopping_all_stops_every_worker() {
    let b = bench("venc-q-stop-all");
    for name in ["a", "b", "c"] {
        b.world.act(name, Act::Hold);
    }
    b.world.jobs(2);
    b.queue.set_after(After::Sleep).unwrap();
    b.add(&["a", "b", "c"]);
    b.queue.start(None).unwrap();
    b.until("ทำสองเรื่อง", |q| {
        q.items[..2].iter().all(is(EncodeState::Work))
    });
    b.queue.stop(None).unwrap();
    let end = b.until_idle();
    assert_eq!(b.states(), "a stop b stop c wait");
    assert!(!end.stopping);
    assert!(
        b.world.ends.lock().unwrap().is_empty(),
        "หยุดเองแล้วห้ามสั่งให้เครื่องหลับ"
    );
}

/// หยุดเรื่องสุดท้ายเอง คิวจบตามปกติ แต่ไม่ปิดเครื่องใส่คนที่ยังนั่งอยู่
#[test]
fn stopping_the_only_one_never_powers_off() {
    let b = bench("venc-q-stop-last");
    b.queue.set_after(After::Shutdown).unwrap();
    b.world.act("a", Act::Hold);
    let ids = b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until("เริ่ม", |q| is(EncodeState::Work)(&q.items[0]));
    b.queue.stop(Some(&ids[0])).unwrap();
    b.until_idle();
    let end = b.world.ends.lock().unwrap()[0];
    assert_eq!((end.done, end.failed, end.after), (0, 0, After::Nothing));
}

/// ปิดโปรแกรมกลางคิว เรื่องที่ทำอยู่เป็นรอในไฟล์ ถือตัวกันปิดไว้จนจดเสร็จ · เปิดใหม่คิวครบ ไม่เริ่มเอง กดเริ่มทำต่อได้
#[test]
fn the_ai_queue_that_started_first_goes_first() {
    let b = bench("venc-q-ai");
    b.add(&["a", "b"]);
    b.world.ai.store(true, Ordering::SeqCst);
    b.queue.start(None).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(60));
    assert_eq!(b.states(), "a wait b wait", "รอ AI อยู่ ยังไม่หยิบ");
    b.queue.stop(None).unwrap();
    b.until_idle();
    assert!(b.world.log().is_empty(), "หยุดระหว่างรอได้");
    b.queue.start(None).unwrap();
    b.world.ai.store(false, Ordering::SeqCst);
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
}

/// ปิดโปรแกรมกลางทาง
#[test]
fn closing_puts_the_current_one_back() {
    let b = bench("venc-q-close");
    b.world.act("b", Act::Hold);
    b.queue.set_after(After::Shutdown).unwrap();
    b.add(&["a", "b", "c"]);
    b.queue.start(None).unwrap();
    b.until("b เริ่ม", |q| is(EncodeState::Work)(&q.items[1]));
    assert_eq!(
        b.world.held.load(Ordering::SeqCst),
        1,
        "มีงานอยู่ ปิดโปรแกรมต้องถามก่อน"
    );
    b.world.closing.store(true, Ordering::SeqCst);
    b.until("ปล่อยตัวกันปิด", |_| {
        b.world.held.load(Ordering::SeqCst) == 0
    });
    let states: Vec<_> = (0..3)
        .map(|i| b.saved()["items"][i]["state"].clone())
        .collect();
    assert_eq!(states, ["done", "wait", "wait"]);
    assert_eq!(b.saved()["items"][1]["problem"], serde_json::Value::Null);
    assert!(b.world.ends.lock().unwrap().is_empty());

    let b = b.reopen();
    let view = b.queue.view();
    assert!(!view.running && view.after == After::Nothing);
    std::thread::sleep(std::time::Duration::from_millis(30));
    assert_eq!(b.states(), "a done b wait c wait");
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done");
}

/// ไฟดับกลางเรื่อง ในไฟล์ยังเป็นกำลังทำ เปิดมาเป็นรอ
#[test]
fn a_power_cut_leaves_it_waiting() {
    let b = bench("venc-q-power");
    b.add(&["a", "b"]);
    let text = std::fs::read_to_string(b.queue_file()).unwrap();
    let cut = text.replacen("\"state\": \"wait\"", "\"state\": \"work\"", 1);
    assert_ne!(text, cut);
    std::fs::write(b.queue_file(), cut).unwrap();
    let b = b.reopen();
    assert_eq!(b.states(), "a wait b wait");
    assert!(!b.queue.view().running);
}

/// ใส่ไฟล์เพิ่มระหว่างเดิน ทำต่อเองเมื่อเริ่มทั้งคิว · เริ่มเฉพาะบางเรื่องทำแค่เรื่องนั้น จนกว่าจะกดเริ่มเพิ่ม
#[test]
fn late_files_join_only_a_whole_queue_run() {
    let b = bench("venc-q-late");
    b.world.act("a", Act::Hold);
    b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.add(&["b"]);
    b.world.act("a", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done");

    b.world.act("c", Act::Hold);
    let ids = b.add(&["c", "d", "e"]);
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until("c เริ่ม", |q| is(EncodeState::Work)(&q.items[2]));
    b.queue.start(Some(&ids[2..])).unwrap();
    b.world.act("c", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done d wait e done");
}

/// ไฟล์ที่ยังอ่านไม่เสร็จยังไม่ถูกหยิบ แทร็กยังไม่ได้เลือกให้ตามชุด
#[test]
fn a_size_preset_waits_for_its_tracks() {
    let b = bench("venc-q-unread");
    b.world.act("a", Act::Hold);
    b.add(&["a"]);
    b.queue.start(None).unwrap();
    let ids = b.add_as(&["b"], &recipe("size")).unwrap();
    b.world.act("a", Act::Done);
    b.until_idle();
    let item = b.item(&ids[0]);
    assert_eq!(item.state, EncodeState::Done);
    assert_eq!(item.job.tracks.iter().filter(|t| t.keep).count(), 1);
}

/// ทุกครั้งที่คิวเปลี่ยนหน้าจอได้ก้อนใหม่ ก้อนหลังสุดตรงกับของจริงเสมอ
#[test]
fn the_last_message_is_the_truth() {
    let b = bench("venc-q-say");
    b.world.jobs(4);
    let names: Vec<String> = (0..12).map(|n| format!("n{n}")).collect();
    let names: Vec<&str> = names.iter().map(String::as_str).collect();
    b.add(&names);
    b.queue.start(None).unwrap();
    let end = b.until_idle();
    let said = b.world.said.lock().unwrap();
    let last = said.last().unwrap();
    assert_eq!(last.items, end.items);
    assert!(!last.running);
    let done = |q: &super::EncodeQueue| q.items.iter().filter(|i| is(EncodeState::Done)(i)).count();
    assert!(
        said.windows(2).all(|w| done(&w[0]) <= done(&w[1])),
        "เรื่องที่เสร็จแล้วห้ามกลับเป็นยังไม่เสร็จ"
    );
}

/// งานจากหน้าฉากเข้าคิวทั้งก้อน กดซ้ำไม่ได้สองเรื่อง ไม่กันหนังเรื่องเดียวกัน · คลิปไม่ขึ้นชั้นไฟล์ที่แปลง ไฟล์รวมขึ้น (แผน encode ชั้น 2.5)
#[test]
fn scenes_go_through_the_queue_as_they_are() {
    let b = bench("venc-q-scene");
    let job = |scene, cut| EncodeJob {
        src: "D:\\หนัง\\a.mkv".into(),
        out_dir: "D:\\คลิป".into(),
        name: "ชื่อฉาก".into(),
        scene: Some(scene),
        cut,
        ..EncodeJob::default()
    };
    let clip = SceneJob::Clip {
        id: "s1".into(),
        frames: [24, 47],
    };
    let clip = job(clip, Some([1.0, 2.0]));
    let join = job(SceneJob::Join(JoinJob::default()), None);
    let about = |title: &str| (title.to_string(), Some("m1".to_string()), true);
    for (one, title) in [(&clip, "คลิป"), (&clip, "คลิป"), (&join, "รวม")] {
        b.queue.add_job(one.clone(), about(title)).unwrap();
    }
    b.add(&["a"]);
    let items = b.queue.view().items;
    let titles: Vec<_> = items.iter().map(|i| i.title.as_str()).collect();
    assert_eq!(titles, ["คลิป", "รวม", "a"]);
    assert_eq!((&items[0].job, items[0].adult), (&clip, true));
    // ปิดแล้วเปิดโปรแกรม งานยังเป็นของฉากเดิม
    let b = b.reopen();
    assert_eq!(b.queue.view().items[1].job.scene, join.scene);
    b.queue.start(None).unwrap();
    b.until_idle();
    let shelf = history::all(&b.dir.path().join("encodes.json")).unwrap();
    let shelf: Vec<_> = shelf.iter().map(|e| (e.title.as_str(), e.joined)).collect();
    assert_eq!(shelf, [("รวม", true), ("a", false)]);
}
