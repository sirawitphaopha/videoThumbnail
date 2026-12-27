//! เทสตั้งเวลาเริ่มกับจุดพัก (BUGS ข้อ 1171) · นาฬิกาเป็นของปลอม เลื่อนเอง ไม่รอเวลาจริง
use std::sync::atomic::Ordering;

use super::super::EncodeState;
use super::super::testkit::*;

const SOON: i64 = 60_000;

/// ก่อนถึงเวลาไม่แตะอะไร ถึงแล้วเริ่มเอง กันเครื่องหลับไว้ตลอดที่รอ
#[test]
fn it_starts_when_the_clock_gets_there() {
    let b = bench("venc-q-at");
    b.add(&["a"]);
    b.queue.start_at(Some(SOON)).unwrap();
    b.until("ถือตัวกันหลับ", |_| {
        b.world.held.load(Ordering::SeqCst) == 1
    });
    assert_eq!(b.queue.view().start_at, Some(SOON));
    b.world.clock.store(SOON - 1, Ordering::SeqCst);
    std::thread::sleep(std::time::Duration::from_millis(50));
    assert_eq!(b.states(), "a wait");
    b.world.clock.store(SOON, Ordering::SeqCst);
    b.until("ทำเสร็จ", |q| {
        q.items.iter().all(is(EncodeState::Done))
    });
    assert_eq!(b.until_idle().start_at, None);
}

#[test]
fn a_time_already_gone_is_refused() {
    let b = bench("venc-q-past");
    b.world.clock.store(SOON, Ordering::SeqCst);
    assert_eq!(b.queue.start_at(Some(SOON)).unwrap_err().kind, "time");
    assert_eq!(b.queue.view().start_at, None);
}

/// ยกเลิกหรือกดเริ่มเองก่อน ถึงเวลาเดิมแล้วต้องไม่มีอะไรเริ่มซ้ำ
#[test]
fn cancelling_or_starting_by_hand_forgets_the_time() {
    let b = bench("venc-q-cancel");
    b.add(&["a"]);
    b.queue.start_at(Some(SOON)).unwrap();
    b.queue.start_at(None).unwrap();
    b.world.clock.store(SOON, Ordering::SeqCst);
    b.until("เลิกรอ", |_| {
        b.world.held.load(Ordering::SeqCst) == 0
    });
    assert_eq!(b.states(), "a wait");
    b.queue.start_at(Some(2 * SOON)).unwrap();
    b.queue.start(None).unwrap();
    assert_eq!(b.queue.view().start_at, None);
    assert_eq!(b.until_idle().start_at, None);
    assert_eq!(b.states(), "a done");
}

/// เริ่มไม่ได้ตอนตีสองไม่มีใครเห็น เหตุผลต้องค้างไว้บนจอและแจ้งเตือน
#[test]
fn a_start_that_failed_stays_on_screen() {
    let b = bench("venc-q-missed");
    b.queue.start_at(Some(SOON)).unwrap();
    b.world.clock.store(SOON, Ordering::SeqCst);
    let view = b.until("บอกเหตุผล", |q| q.missed.is_some());
    assert_eq!(view.missed.unwrap().kind, "empty");
    assert_eq!(b.world.notes.lock().unwrap().len(), 1);
    b.queue.forget_missed().unwrap();
    assert_eq!(b.queue.view().missed, None);
}

/// ตัวเฝ้าโฟลเดอร์เริ่มเองไม่ได้ทับที่ผู้ใช้สั่งไว้
#[test]
fn a_quiet_start_respects_a_pause_and_a_timer() {
    let b = bench("venc-q-quiet");
    let ids = b.add(&["a"]);
    b.queue.start_at(Some(SOON)).unwrap();
    b.queue.start_quietly(&ids);
    assert_eq!(b.states(), "a wait");
    b.queue.start_at(None).unwrap();
    b.queue.start_quietly(&ids);
    b.until("ทำเสร็จ", |q| {
        q.items.iter().all(is(EncodeState::Done))
    });
    b.until_idle();
}

/// คำสั่งของผู้ใช้ถูกเรียกทีละเรื่องแล้วปิดท้ายตอนหมดคิว · ล้มแล้วเรื่องนั้นยังนับว่าเสร็จ แต่บอกไว้
#[test]
fn the_users_command_runs_after_each_and_at_the_end() {
    let b = bench("venc-q-command");
    let ids = b.add(&["a", "b"]);
    b.world.bad_command.store(true, Ordering::SeqCst);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(*b.world.commands.lock().unwrap(), ["a", "b", "หมดคิว 2 0"]);
    assert_eq!(b.states(), "a done b done");
    let notes = b.item(&ids[0]).result.unwrap().notes;
    assert!(notes.iter().any(|n| n.contains("รหัส 3")), "{notes:?}");
}

/// โค้ดหลังแปลงเสร็จล้ม ไฟล์ใหม่มีแล้ว เรื่องนั้นต้องไม่ค้างว่ากำลังทำ และคิวเดินต่อ (AUDIT encode ข้อ 76)
#[test]
fn a_crash_after_the_film_is_made_does_not_hold_the_queue() {
    let b = bench("venc-q-after");
    let ids = b.add(&["a", "b"]);
    b.world.panic_after.store(true, Ordering::SeqCst);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    let end = b.world.ends.lock().unwrap()[0];
    assert_eq!((end.done, end.failed), (2, 0));
    let made = b.item(&ids[0]).result.unwrap();
    assert!(
        made.notes.iter().any(|n| n.contains("ผิดพลาด")),
        "{:?}",
        made.notes
    );
}

/// พักหลังเรื่องที่สอง เรื่องที่สามไม่เริ่ม ไม่นับว่าจบคิว จึงไม่ปิดเครื่อง · กดเริ่มอีกครั้งทำต่อโดยไม่ติดจุดพักเดิม
#[test]
fn the_queue_rests_after_the_marked_item() {
    let b = bench("venc-q-halt");
    let ids = b.add(&["a", "b", "c"]);
    b.queue.set_halt(&ids[1], true).unwrap();
    assert_eq!(b.saved()["items"][1]["halt"], true);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done c wait");
    assert!(b.world.ends.lock().unwrap().is_empty());
    assert!(!b.item(&ids[1]).halt);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done b done c done");
}

/// ทำพร้อมกันสองเรื่อง เรื่องหลังจุดพักต้องไม่แซงขึ้นมาระหว่างที่เรื่องก่อนจุดพักยังทำอยู่
#[test]
fn nothing_after_the_mark_slips_in_beside_it() {
    let b = bench("venc-q-halt-two");
    b.world.jobs(2);
    b.world.act("a", Act::Hold);
    let ids = b.add(&["a", "b"]);
    b.queue.set_halt(&ids[0], true).unwrap();
    b.queue.start(None).unwrap();
    b.until("a ทำอยู่", |q| {
        is(EncodeState::Work)(&q.items[0])
    });
    std::thread::sleep(std::time::Duration::from_millis(50));
    assert_eq!(b.states(), "a work b wait");
    b.world.act("a", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b wait");
}

/// เรื่องที่มีจุดพักล้ม ก็ยังพักตามที่ตั้งไว้
#[test]
fn a_failed_item_still_rests() {
    let b = bench("venc-q-halt-fail");
    b.world.act("a", Act::Fail);
    let ids = b.add(&["a", "b"]);
    b.queue.set_halt(&ids[0], true).unwrap();
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a fail b wait");
}

/// ตอนคำสั่งของผู้ใช้ถูกเรียก จดไว้แล้วว่าได้ไฟล์ไหน · ปิดโปรแกรมระหว่างนั้น เปิดใหม่ต้องไม่แปลงซ้ำ (BUGS ข้อ 1217)
#[test]
fn a_finished_film_is_noted_before_the_users_command() {
    let b = bench("venc-q-command-close");
    let id = b.add(&["a"]).remove(0);
    b.queue.start(None).unwrap();
    b.until_idle();
    let at = b.world.at_command.lock().unwrap().remove(0);
    let item = &at.items[0];
    assert_eq!(item.state, EncodeState::Work);
    let path = item.result.as_ref().unwrap().path.clone();

    let mut cut = b.saved();
    cut["items"][0] = serde_json::to_value(item).unwrap();
    std::fs::write(b.queue_file(), cut.to_string()).unwrap();
    let b = b.reopen();
    assert_eq!(b.item(&id).state, EncodeState::Done);
    assert_eq!(b.item(&id).result.unwrap().path, path);
}

/// คำสั่งหลังเสร็จไม่ยอมจบ กดหยุดแล้วต้องหยุดจริง เรื่องที่แปลงเสร็จแล้วยังเสร็จ (AUDIT encode ข้อ 79)
#[test]
fn a_stuck_command_ends_when_asked() {
    let b = bench("venc-q-stuck");
    b.add(&["a"]);
    b.world.slow_command.store(true, Ordering::SeqCst);
    b.queue.start(None).unwrap();
    b.until("เรียกคำสั่ง", |_| {
        !b.world.commands.lock().unwrap().is_empty()
    });
    assert!(b.saved()["items"][0]["result"].is_object(), "จดก่อนเรียกคำสั่ง");
    b.queue.stop(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done");
}
