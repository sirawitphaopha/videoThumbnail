//! คิวหาขอบดำเองเบื้องหลัง (BUGS ข้อ 1074)
use std::sync::atomic::Ordering;

use super::super::testkit::{bench, found};
use crate::app::lock::LockExt;

fn looks(b: &super::super::testkit::Bench) -> Vec<String> {
    b.world.looks.lock().unwrap().clone()
}

/// หาทีละเรื่องตามลำดับ และผลลงไฟล์คิว
#[test]
fn every_new_file_is_looked_at_one_by_one() {
    let b = bench("look-one");
    b.add(&["a", "b", "ดูไม่ได้", "c"]);
    let q = b.until("หาครบ", |q| {
        q.items.iter().filter(|i| i.look.is_some()).count() == 3
    });
    assert_eq!(
        looks(&b),
        [
            "เริ่ม a",
            "จบ a",
            "เริ่ม b",
            "จบ b",
            "เริ่ม ดูไม่ได้",
            "จบ ดูไม่ได้",
            "เริ่ม c",
            "จบ c"
        ]
    );
    assert_eq!(q.items[0].look, Some(found()));
    assert_eq!(q.items[2].look, None);
    assert_eq!(b.saved()["items"][0]["look"]["crop"]["top"], 138);
    // ใส่ไฟล์เพิ่ม เรื่องที่หาไม่ได้ไม่ถูกลองซ้ำ เรื่องที่หาแล้วไม่หาใหม่
    b.add(&["d"]);
    b.until("หา d", |q| q.items[4].look.is_some());
    assert_eq!(looks(&b)[8..], ["เริ่ม d", "จบ d"]);
}

/// ไฟล์เดียวกันคนละช่วง หาครั้งเดียว
#[test]
fn the_same_file_is_looked_at_once() {
    let b = bench("look-twin");
    let part = |cut| super::super::intake::AddFile {
        cut: Some(cut),
        ..super::super::testkit::file("D:\\หนัง\\a.mkv")
    };
    b.queue
        .add(
            vec![part([0.0, 5.0]), part([9.0, 12.0])],
            &super::super::testkit::recipe("crf"),
        )
        .unwrap();
    b.until("ได้ทั้งคู่", |q| {
        q.items.len() == 2 && q.items.iter().all(|i| i.look.is_some())
    });
    assert_eq!(looks(&b), ["เริ่ม a", "จบ a"]);
}

/// กดเริ่มเข้ารหัสระหว่างหา ตัวหาเลิกทันที ไม่แย่งเครื่อง แล้วหาต่อเองเมื่อคิวจบ
#[test]
fn encoding_comes_first() {
    let b = bench("look-busy");
    b.world.slow_looks.store(true, Ordering::SeqCst);
    b.world.act("a", super::super::testkit::Act::Hold);
    let ids = b.add(&["a", "b"]);
    b.until("เริ่มหา", |_| looks(&b).len() == 1);
    b.queue.start(Some(&ids[..1])).unwrap();
    b.until("เข้ารหัสแล้ว", |_| {
        b.world.log().contains(&"เริ่ม a".to_string())
    });
    b.until("ตัวหาเลิก", |_| looks(&b).len() == 2);
    std::thread::sleep(std::time::Duration::from_millis(50));
    assert_eq!(looks(&b), ["เริ่ม a", "จบ a"], "ระหว่างเข้ารหัสต้องไม่หาเรื่องอื่น");
    b.world.slow_looks.store(false, Ordering::SeqCst);
    b.world.act("a", super::super::testkit::Act::Done);
    b.until_idle();
    let q = b.until("หาต่อเอง", |q| q.items[1].look.is_some());
    assert_eq!(q.items[0].look, None, "แปลงเสร็จไปแล้วไม่ต้องหา");
}

/// ปิดโปรแกรมกลางการหา เปิดใหม่หาต่อเอง
#[test]
fn an_interrupted_look_starts_again_next_time() {
    let b = bench("look-close");
    b.world.slow_looks.store(true, Ordering::SeqCst);
    b.add(&["a"]);
    b.until("เริ่มหา", |_| looks(&b).len() == 1);
    let b = b.reopen();
    b.until("หาเสร็จหลังเปิดใหม่", |q| q.items[0].look.is_some());
    assert_eq!(looks(&b), ["เริ่ม a", "จบ a"]);
}

/// เอาเรื่องที่กำลังหาออก ตัวหาไปทำเรื่องถัดไป
#[test]
fn removing_the_film_ends_its_look() {
    let b = bench("look-gone");
    b.world.slow_looks.store(true, Ordering::SeqCst);
    let ids = b.add(&["a", "b"]);
    b.until("เริ่มหา", |_| looks(&b).len() == 1);
    b.queue.remove(&ids[..1]).unwrap();
    b.world.slow_looks.store(false, Ordering::SeqCst);
    let q = b.until("ได้ b", |q| q.items.iter().all(|i| i.look.is_some()));
    assert_eq!(q.items.len(), 1);
    assert!(
        b.queue.unlookable.lock_or_recover().is_empty(),
        "ถูกสั่งเลิกไม่นับว่าหาไม่ได้"
    );
}
