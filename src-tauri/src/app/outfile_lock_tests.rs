//! เทสตัวเช็กไฟล์ถูกใช้อยู่ (AUDIT 2026-12-12 ข้อ 41 · BUGS ข้อ 456.4) · ต้องรันบน Windows เพราะใช้โหมดแบ่งไฟล์ของ Windows
use super::*;

/// ตัวเฝ้าโฟลเดอร์ใช้ no_writer · มีโปรแกรมถือสิทธิ์เขียน = ไม่ว่าง · มีแค่โปรแกรมเปิดอ่าน = ว่าง และตัวเช็กเองไม่ขวางคนอ่าน
#[test]
fn watcher_check_does_not_block_readers() {
    let p = std::env::temp_dir().join(format!("ms-nowriter-{}.mkv", std::process::id()));
    std::fs::write(&p, b"x").unwrap();
    {
        let _w = std::fs::OpenOptions::new().write(true).open(&p).unwrap();
        assert!(!no_writer(&p), "มีคนถือสิทธิ์เขียน ต้องบอกว่าไม่ว่าง");
    }
    {
        let _r = std::fs::File::open(&p).unwrap();
        assert!(no_writer(&p), "มีแค่คนอ่าน ไฟล์ไม่ได้กำลังเขียน");
        assert!(!not_in_use(&p), "ตัวเช็กแบบห้ามทุกคนแตะยังเห็นว่ามีคนเปิด");
    }
    // ระหว่างตัวเช็กถือไฟล์อยู่ โปรแกรมอื่นเปิดอ่านได้ (แบบเดิม share_mode 0 เปิดไม่ได้)
    {
        use std::os::windows::fs::OpenOptionsExt;
        let _probe = std::fs::OpenOptions::new()
            .read(true)
            .share_mode(0x1 | 0x4)
            .open(&p)
            .unwrap();
        assert!(
            std::fs::File::open(&p).is_ok(),
            "โปรแกรมอื่นเปิดอ่านได้ระหว่างตัวเช็กถือไฟล์"
        );
    }
    let _ = std::fs::remove_file(&p);
}
