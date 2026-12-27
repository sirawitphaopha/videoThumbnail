use super::*;

/// หน้าจอกำลังลองคาดขนาดเรื่องนี้ แล้วคิวถึงเรื่องนี้พอดี · ตัวลองหยุด คิวได้ทำต่อ ไม่ล้มว่างานนี้กำลังทำอยู่
#[test]
fn the_queue_takes_over_a_running_trial() {
    let trial = Slot::take("venc-slot").unwrap();
    assert!(Slot::take("venc-slot").is_none());
    let worker = std::thread::spawn(move || {
        while !trial.stop.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(1));
        }
    });
    let queue = Slot::take_over("venc-slot").unwrap();
    worker.join().unwrap();
    assert!(!queue.stop.load(Ordering::SeqCst), "ธงหยุดของตัวเก่าห้ามติดมา");
    assert!(Slot::take("venc-slot").is_none());
    drop(queue);
    assert!(Slot::take("venc-slot").is_some());
}

/// ขอภาพถี่ ๆ ตัวใหม่แทนตัวเก่า และตัวเก่าที่ยังรออยู่ต้องไม่ได้ทำทีหลังแล้วทับคำตอบใหม่
#[test]
fn only_the_newest_request_gets_to_work() {
    let first = Ticket::new("venc-turn", SHOT);
    let working = first.take().unwrap();
    let second = Ticket::new("venc-turn", SHOT);
    let third = Ticket::new("venc-turn", SHOT);
    assert!(second.take().is_none(), "มีตัวใหม่กว่ามาแล้ว");
    let worker = std::thread::spawn(move || {
        while !working.stop.load(Ordering::SeqCst) {
            std::thread::sleep(Duration::from_millis(1));
        }
    });
    let slot = third.take().unwrap();
    worker.join().unwrap();
    assert!(!slot.stop.load(Ordering::SeqCst));
    // งานเข้ารหัสของเลขเดียวกันไม่ถูกแย่ง แต่สั่งหยุดเลขงานแล้วหยุดทั้งหมด
    let encode = Slot::take("venc-turn").unwrap();
    stop("venc-tur");
    assert!(
        !encode.stop.load(Ordering::SeqCst) && !slot.stop.load(Ordering::SeqCst),
        "เลขงานที่ขึ้นต้นเหมือนกันไม่เกี่ยว"
    );
    stop("venc-turn");
    assert!(encode.stop.load(Ordering::SeqCst) && slot.stop.load(Ordering::SeqCst));
    drop((first, second, third));
    assert!(
        LATEST
            .lock_or_recover()
            .keys()
            .all(|k| !k.starts_with("venc-turn")),
        "จำเลขงานเก่าไว้ไม่มีที่สิ้นสุด"
    );
}
