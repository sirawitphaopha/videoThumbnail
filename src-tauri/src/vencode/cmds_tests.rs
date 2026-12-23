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
