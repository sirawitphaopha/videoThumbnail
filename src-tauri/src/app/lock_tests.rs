//! เทสของ lock.rs · ล็อกของข้อมูลที่ห้ามล้างพิษกับธงกำลังทำงาน (AUDIT 2026-12-12 ข้อ 39 40 · BUGS ข้อ 456.2 456.3)
use super::*;

fn poisoned() -> Mutex<Vec<u8>> {
    let m = Mutex::new(vec![1]);
    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let mut g = m.lock().unwrap();
        g.push(2);
        panic!("งานแก้คลังพังกลางทาง");
    }));
    m
}

/// ข้อ 40 · ตัวเฝ้าโฟลเดอร์อ่านคลังที่ล็อกเป็นพิษได้ แต่พิษยังอยู่ ตัวบันทึกยังล้มตามเดิม
#[test]
fn peek_reads_but_keeps_poison() {
    let m = poisoned();
    assert_eq!(*m.lock_peek(), vec![1, 2], "อ่านข้อมูลได้");
    assert!(m.is_poisoned(), "ห้ามล้างพิษ");
    assert!(m.lock().is_err(), "ตัวบันทึกที่ใช้ .lock().unwrap() ยังล้ม");
    assert!(m.lock_strict().is_err(), "แก้ข้อมูลแบบเข้มคืนข้อความผิดพลาด");
    let ok = Mutex::new(3);
    assert_eq!(*ok.lock_strict().unwrap(), 3);
}

/// กดซ้ำกี่ครั้งก็โดนกันจนกว่างานแรกจบ · ครั้งที่จองไม่ได้ห้ามปลดธงของงานแรก (BUGS ข้อ 1071)
#[test]
fn a_refused_take_keeps_the_first_job_guarded() {
    let flag = AtomicBool::new(false);
    let first = Running::take(&flag).unwrap();
    for _ in 0..3 {
        assert!(Running::take(&flag).is_none());
    }
    drop(first);
    assert!(Running::take(&flag).is_some());
}

/// ข้อ 39 · ธงกำลังใส่โปสเตอร์คืนเองแม้งานพังกลางทาง งานถัดไปจองได้
#[test]
fn running_flag_released_on_panic() {
    let flag = AtomicBool::new(false);
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let _g = Running::take(&flag).unwrap();
        assert!(Running::take(&flag).is_none(), "ระหว่างทำงานจองซ้ำไม่ได้");
        panic!("งานใส่ปกพัง");
    }));
    assert!(r.is_err());
    assert!(Running::take(&flag).is_some(), "พังแล้วธงต้องคืน");
}
