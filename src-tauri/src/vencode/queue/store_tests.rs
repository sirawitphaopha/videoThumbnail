use super::super::testkit::*;
use super::*;
use crate::vencode::spec::EncodeSpec;

/// ไฟล์คิวเสียทั้งไฟล์หลักและไฟล์สำรอง บอกเหตุผล ไม่ถือว่าคิวว่าง ไม่เขียนทับแม้ไบต์เดียว
#[test]
fn a_broken_file_is_reported_and_kept() {
    let b = bench("venc-q-broken");
    b.add(&["a", "b"]);
    let bak = b.queue_file().with_extension("json.bak");
    for text in ["{ \"items\": [ {\"id\": \"x\"", "{}", "[]"] {
        std::fs::write(b.queue_file(), text).unwrap();
        std::fs::write(&bak, "เสีย").unwrap();
        let world = Fake(Arc::default());
        let queue = Queue::open(b.dir.path(), Box::new(world));
        let view = queue.view();
        assert!(view.items.is_empty() && view.broken.is_some(), "{text}");
        let why = queue
            .add(vec![file("D:\\หนัง\\ใหม่.mkv")], &recipe("crf"))
            .unwrap_err();
        assert_eq!(why.kind, "broken");
        assert_eq!(queue.clear_done().unwrap_err().kind, "broken");
        assert_eq!(queue.start(None).unwrap_err().kind, "empty");
        assert_eq!(std::fs::read_to_string(b.queue_file()).unwrap(), text);
        assert_eq!(std::fs::read_to_string(&bak).unwrap(), "เสีย");
    }
}

/// ไฟล์หลักเสียแต่ไฟล์สำรองดี ใช้ไฟล์สำรอง และไฟล์สำรองไม่ถูกไฟล์ที่เสียทับ
#[test]
fn a_good_backup_brings_the_queue_back() {
    let b = bench("venc-q-bak");
    let ids = b.add(&["a", "b"]);
    b.queue.move_to(&ids[1], 0).unwrap();
    std::fs::write(b.queue_file(), "{ ครึ่งไฟล์").unwrap();
    let b = b.reopen();
    assert_eq!(b.queue.view().broken, None);
    assert_eq!(b.states(), "a wait b wait", "ไฟล์สำรองช้ากว่าหนึ่งก้าว");
    b.queue.remove(&ids[..1]).unwrap();
    let bak = b.queue_file().with_extension("json.bak");
    let bak: serde_json::Value = serde_json::from_slice(&std::fs::read(bak).unwrap()).unwrap();
    assert_eq!(bak["items"].as_array().unwrap().len(), 2);
    assert_eq!(b.saved()["items"].as_array().unwrap().len(), 1);
}

#[test]
fn no_file_is_an_empty_queue() {
    let b = bench("venc-q-new");
    let view = b.queue.view();
    assert!(view.items.is_empty() && view.broken.is_none() && !view.running);
    assert!(!b.queue_file().exists(), "แค่เปิดยังไม่เขียนอะไร");
}

/// ไฟล์จากรุ่นที่ยังไม่มีช่องใหม่ และมีช่องที่รุ่นนี้ไม่รู้จัก
#[test]
fn an_old_file_opens_with_defaults() {
    let b = bench("venc-q-old");
    let old = r#"{"items":[{"id":"enc-1","title":"เก่า","state":"wait","source":{"size":1},"ช่องของรุ่นหน้า":7,
        "job":{"src":"D:\\a.mkv","spec":{"container":"mp4","video":{"encoder":"x265","params":{}}}}}]}"#;
    std::fs::write(b.queue_file(), old).unwrap();
    let b = b.reopen();
    let item = b.item("enc-1");
    assert_eq!(item.job.spec.container, "mp4");
    assert_eq!(item.job.spec.video, EncodeSpec::default().video);
    assert!(!item.own_tracks && item.finished.is_none() && item.job.crop.is_none());
    assert!(item.job.zones.is_empty() && item.job.spec.video.device.is_empty());
}

/// ไฟล์คิวเสียทั้งตัวหลักและตัวสำรอง ไปต่อได้โดยไฟล์เดิมไม่หาย
#[test]
fn a_broken_queue_can_be_set_aside() {
    let b = bench("venc-q-aside");
    std::fs::write(b.queue_file(), "ไม่ใช่ JSON").unwrap();
    let b = b.reopen();
    assert!(b.queue.view().broken.is_some());
    b.queue.reopen(false).unwrap();
    assert!(b.queue.view().broken.is_some(), "ยังเสียอยู่ อ่านใหม่เฉย ๆ ไม่หาย");
    assert_eq!(
        std::fs::read_to_string(b.queue_file()).unwrap(),
        "ไม่ใช่ JSON"
    );
    b.queue.reopen(true).unwrap();
    assert!(b.queue.view().broken.is_none());
    b.add(&["ใหม่"]);
    assert_eq!(b.saved()["items"][0]["title"], "ใหม่");
    let kept = std::fs::read_dir(b.queue_file().parent().unwrap())
        .unwrap()
        .flatten()
        .find(|e| e.file_name().to_string_lossy().contains(".broken-"))
        .expect("ไฟล์เดิมต้องยังอยู่");
    assert_eq!(std::fs::read_to_string(kept.path()).unwrap(), "ไม่ใช่ JSON");
}

/// ตอนเปิดโปรแกรมไฟล์อ่านไม่ได้ชั่วคราว อ่านใหม่แล้วคิวเดิมกลับมา · คิวที่ดีอยู่ สั่งเริ่มใหม่ก็ไม่ล้าง
#[test]
fn rereading_brings_the_old_queue_back() {
    let b = bench("venc-q-reread");
    b.add(&["เดิม"]);
    let good = std::fs::read(b.queue_file()).unwrap();
    std::fs::write(b.queue_file(), "เสีย").unwrap();
    let _ = std::fs::remove_file(b.queue_file().with_extension("json.bak"));
    let b = b.reopen();
    assert!(b.queue.view().broken.is_some());
    std::fs::write(b.queue_file(), good).unwrap();
    b.queue.reopen(true).unwrap();
    assert_eq!(b.states(), "เดิม wait");
    b.queue.reopen(true).unwrap();
    assert_eq!(b.states(), "เดิม wait");
}

/// บันทึกลงไฟล์ไม่ได้ คำสั่งบอกว่าไม่สำเร็จ และหน้าจอไม่เห็นของที่ไม่ได้บันทึก
#[test]
fn an_unsaved_change_is_undone() {
    let b = bench("venc-q-undo");
    let ids = b.add(&["a", "b"]);
    // โฟลเดอร์ขวางชื่อไฟล์ชั่วคราว เขียนไม่ได้
    let block = b.queue_file().with_extension("json.tmp");
    std::fs::create_dir(&block).unwrap();
    let why = b.queue.remove(&ids).unwrap_err();
    assert!(why.title.contains("บันทึกคิวไม่ได้"), "{why:?}");
    assert!(b.add_as(&["c"], &recipe("crf")).is_err());
    assert_eq!(b.states(), "a wait b wait");
    // เรื่องที่แปลงเสร็จแล้วเป็นความจริง ไม่ย้อนกลับแม้จดไม่ได้
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    std::fs::remove_dir(&block).unwrap();
    b.queue.remove(&ids[..1]).unwrap();
    assert_eq!(b.saved()["items"][0]["state"], "done");
}

/// ช่องที่หน้าจอใช้ ชื่อตรงกับข้อตกลง
#[test]
fn the_screen_gets_the_agreed_names() {
    let b = bench("venc-q-names");
    b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    let view = serde_json::to_value(b.queue.view()).unwrap();
    for key in ["items", "running", "pausing", "stopping", "after", "broken"] {
        assert!(view.get(key).is_some(), "คิวไม่มีช่อง {key}");
    }
    assert_eq!(view["after"], "");
    for key in [
        "id",
        "job",
        "preset",
        "presetName",
        "title",
        "movie",
        "adult",
        "state",
        "source",
        "bad",
        "problem",
        "result",
        "estimate",
        "trashed",
        "added",
        "finished",
    ] {
        assert!(view["items"][0].get(key).is_some(), "เรื่องในคิวไม่มีช่อง {key}");
    }
    assert_eq!(view["items"][0]["source"]["video"]["avgFps"], 24.0);
    let end = serde_json::to_value(b.world.ends.lock().unwrap()[0]).unwrap();
    assert_eq!(
        end,
        serde_json::json!({ "done": 1, "failed": 0, "damaged": 0, "saved": 300_000_000, "after": "" })
    );
}

/// ไดรฟ์เต็มตอนจดว่าเสร็จ เรื่องยังเสร็จบนจอแต่ต้องบอกว่ายังไม่ได้จด · จดได้เมื่อไหร่เลิกบอก (AUDIT encode ข้อ 72)
#[test]
fn a_result_that_cannot_be_written_is_told() {
    let b = bench("venc-q-full");
    let ids = b.add(&["a"]);
    b.until("อ่าน", |q| !q.items[0].unread());
    b.queue.settle().unwrap();
    assert_eq!(b.queue.view().unwritten, None);
    // เขียนไฟล์พักไม่ได้ เหมือนไดรฟ์เต็ม
    let tmp = b.queue_file().with_extension("json.tmp");
    std::fs::create_dir(&tmp).unwrap();
    let done = |g: &mut Inner| g.items[0].state = crate::vencode::queue::EncodeState::Done;
    b.queue.record(done).unwrap();
    assert_eq!(b.states(), "a done");
    assert_eq!(b.saved()["items"][0]["state"], "wait");
    assert!(b.queue.view().unwritten.is_some());
    let told = b.world.said.lock().unwrap().last().cloned().unwrap();
    assert!(told.unwritten.is_some(), "หน้าจอต้องรู้ด้วย");
    assert!(b.queue.write_again().is_err());
    assert!(b.queue.view().unwritten.is_some());
    // คำสั่งของผู้ใช้ที่จดไม่ได้ถูกคืนอยู่แล้ว ไม่ล้างคำเตือนเดิม
    assert!(b.queue.remove(&ids).is_err());
    assert!(b.queue.view().unwritten.is_some());
    std::fs::remove_dir(&tmp).unwrap();
    b.queue.write_again().unwrap();
    assert_eq!(b.queue.view().unwritten, None);
    assert_eq!(b.saved()["items"][0]["state"], "done");
}
