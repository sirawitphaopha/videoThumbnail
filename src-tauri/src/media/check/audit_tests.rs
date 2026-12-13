//! เทสรอบแก้สีเหลืองกลุ่มภาพ วิดีโอ ไฟล์ (AUDIT 2026-12-12 ข้อ 46 50 · BUGS ข้อ 458.2 458.6) · ไม่ใช้ ffmpeg
use super::*;

/// ข้อ 50 · กล่อง MP4 ที่ขนาดเพี้ยนจนบวกตำแหน่งแล้วล้น นับว่าโครงไฟล์เสีย ไม่วนหรือได้ผลผิด
#[test]
fn mp4_box_size_overflow_is_broken() {
    let p = std::env::temp_dir().join(format!("ms-box-{}.mp4", std::process::id()));
    let mut b = Vec::new();
    b.extend_from_slice(&16u32.to_be_bytes());
    b.extend_from_slice(b"ftypisom");
    b.extend_from_slice(&[0, 0, 0, 0]);
    // กล่องที่สองบอกขนาด 64 บิตเกือบเต็ม บวกตำแหน่ง 16 แล้วล้น
    b.extend_from_slice(&1u32.to_be_bytes());
    b.extend_from_slice(b"moov");
    b.extend_from_slice(&(u64::MAX - 4).to_be_bytes());
    b.extend_from_slice(&[0u8; 32]);
    std::fs::write(&p, &b).unwrap();
    let r = structure(&p);
    let _ = std::fs::remove_file(&p);
    assert!(matches!(r, Ok(Structure::Broken(_))), "{r:?}");
}

/// ข้อ 46 · เวลาของ ffprobe ลบเวลาเริ่มของไฟล์แล้วเป็นเวลานับจากต้นเรื่อง · ไม่ติดลบ
#[test]
fn ffprobe_time_is_made_relative() {
    assert_eq!(rel_time(41.4, 11.4), 30.0);
    assert_eq!(rel_time(5.0, 0.0), 5.0);
    assert_eq!(rel_time(3.0, 11.4), 0.0);
    // รอบสองต้องส่งเวลาเริ่มให้ ffprobe ทุกจุด ตรวจที่ซอร์ส แก้กลับแบบเดิมแล้วแดง
    let src = include_str!("scan.rs");
    assert!(src.contains("exact_pass(tools, path, (sp.start - 5.0).max(0.0), end + 15.0, offset)")); // end คือปลายช่วงที่ยืดถึงจุดเสียต้นไฟล์ (BUGS ข้อ 500.7.6)
    assert!(src.contains("last_t = rel_time(t, offset)"));
    assert!(src.contains("let (a, b) = (from + offset, to + offset);"));
}

/// ข้อ 50 · ธงกำลังตรวจคืนเองตอนตัวตรวจพัง
#[test]
fn check_flag_uses_running_guard() {
    let src = include_str!("mod.rs");
    assert!(src.contains("crate::app::lock::Running::take(&RUNNING)") && !src.contains("RUNNING.store(false"));
}
