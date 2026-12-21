//! เทสของ imgstop.rs (AUDIT-2026-12-12 ข้อ 22 · BUGS ข้อ 438.5)
use super::*;

/// ยกเลิกแทร็กหนึ่งไม่กระทบงานของอีกแทร็ก · คำขอใหม่หลังยกเลิกไม่ทำให้งานที่ยกเลิกแล้ววิ่งต่อ
#[test]
fn cancel_is_per_track_and_sticks() {
    let a = key(Path::new("D:\\หนัง\\A.mkv"), 3);
    let b = key(Path::new("D:\\หนัง\\B.mkv"), 3);
    let (tx, rx) = std::sync::mpsc::channel();
    let ka = a.clone();
    let job_a = std::thread::spawn(move || {
        let _s = begin(&ka);
        tx.send(()).ok();
        std::thread::sleep(std::time::Duration::from_millis(200));
        stopped()
    });
    let kb = b.clone();
    let job_b = std::thread::spawn(move || {
        let _s = begin(&kb);
        std::thread::sleep(std::time::Duration::from_millis(300));
        stopped()
    });
    rx.recv().ok();
    std::thread::sleep(std::time::Duration::from_millis(50));
    cancel(Some(&a));
    // คำขอใหม่ของแทร็กเดียวกันหลังยกเลิก ได้ตัวหยุดใหม่ ไม่ล้างของงานที่ยกเลิก
    let fresh = {
        let _s = begin(&a);
        stopped()
    };
    assert!(job_a.join().unwrap_or(false), "งาน A ที่ยกเลิกต้องหยุด");
    assert!(!job_b.join().unwrap_or(true), "งาน B อีกแทร็กต้องไม่หยุด");
    assert!(!fresh, "คำขอใหม่หลังยกเลิกเริ่มได้");
    assert!(!stopped(), "เธรดที่ไม่ได้เริ่มงานตอบว่าไม่หยุด");
}
