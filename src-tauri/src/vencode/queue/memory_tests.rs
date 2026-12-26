//! เทสแรมของเรื่องที่ทำพร้อมกัน (BUGS ข้อ 1235)
use std::sync::atomic::Ordering;
use std::time::Duration;

use super::super::EncodeState;
use super::super::testkit::*;

fn two(free: Option<u64>) -> (Bench, usize) {
    let b = bench("venc-q-memory");
    b.world.jobs(2);
    *b.world.memory.lock().unwrap() = free;
    b.world.act("a", Act::Hold);
    b.world.act("b", Act::Hold);
    b.add(&["a", "b"]);
    b.queue.start(None).unwrap();
    b.until("เริ่มเรื่องแรก", |q| {
        q.items[0].state == EncodeState::Work
    });
    std::thread::sleep(Duration::from_millis(900));
    let working = b.queue.view().items;
    let working = working.iter().filter(|i| i.state == EncodeState::Work);
    let count = working.count();
    (b, count)
}

#[test]
fn a_second_film_starts_only_when_memory_allows() {
    let (b, working) = two(Some(64 << 30));
    assert_eq!(working, 2);
    b.queue.stop(None).unwrap();
    b.until_idle();
    let (b, working) = two(None);
    assert_eq!(working, 2, "ไม่รู้ว่าแรมว่างเท่าไร ทำตามที่ตั้ง");
    b.queue.stop(None).unwrap();
    b.until_idle();
}

/// แรมไม่พอ รอเรื่องแรกจบแล้วทำต่อเอง ไม่ล้ม และไม่ถามแรมทุกก้าว
#[test]
fn a_film_without_memory_waits_its_turn() {
    let (b, working) = two(Some(1 << 30));
    assert_eq!(working, 1);
    assert_eq!(b.world.memory_asked.load(Ordering::SeqCst), 1);
    b.world.act("b", Act::Done);
    b.world.act("a", Act::Done);
    b.until_idle();
    assert_eq!(b.states(), "a done b done");
    assert_eq!(b.world.most_at_once.load(Ordering::SeqCst), 1);
}
