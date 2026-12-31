//! เทสรอบแก้สีเหลืองกลุ่มภาพ วิดีโอ ไฟล์ (AUDIT 2026-12-12 ข้อ 46 50 · BUGS ข้อ 458.2 458.6) · ไม่ใช้ ffmpeg
use super::*;

/// ข้อ 50 · กล่อง MP4 ที่ขนาดเพี้ยนจนบวกตำแหน่งแล้วล้น นับว่าโครงไฟล์เสีย ไม่วนหรือได้ผลผิด
#[test]
fn mp4_box_size_overflow_is_broken() {
    // ลบไฟล์ตอนจบแม้เทสล้ม (BUGS ข้อ 601.8)
    struct Gone(std::path::PathBuf);
    impl Drop for Gone {
        fn drop(&mut self) {
            let _ = std::fs::remove_file(&self.0);
        }
    }
    let p = std::env::temp_dir().join(format!("ms-box-{}.mp4", std::process::id()));
    let _gone = Gone(p.clone());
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
    assert!(matches!(r, Ok(Structure::Broken(_))), "{r:?}");
}

/// ข้อ 46 · เวลาของ ffprobe ลบเวลาเริ่มของไฟล์แล้วเป็นเวลานับจากต้นเรื่อง · ไม่ติดลบ
#[test]
fn ffprobe_time_is_made_relative() {
    assert_eq!(rel_time(41.4, 11.4), 30.0);
    assert_eq!(rel_time(5.0, 0.0), 5.0);
    assert_eq!(rel_time(3.0, 11.4), 0.0);
    // รอบสองส่งเวลาเริ่มให้ ffprobe ตรวจด้วยผลจริงที่ deep_check_times_early_errors_in_offset_ts (tests.rs) ไม่ค้นข้อความในซอร์สแล้ว (BUGS ข้อ 601.8)
}

/// กดหยุดระหว่างรอบสอง ffprobe ถูกปิดทันที คืน None ไม่รอจบช่วง (BUGS ข้อ 601.8 · เดิมรอได้ถึง 10 นาที)
#[test]
fn exact_pass_stops_at_once() {
    let tools = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let f = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง")
        .join("ดาวเหนือ (2023).mkv");
    if !f.exists() {
        return;
    }
    let t0 = std::time::Instant::now();
    assert_eq!(
        exact_pass_with(&tools, &f, 0.0, 60.0, 0.0, true, &|| true),
        Ok(None)
    );
    assert!(
        t0.elapsed() < std::time::Duration::from_secs(5),
        "{:?}",
        t0.elapsed()
    );
}

/// ข้อ 50 · ธงกำลังตรวจคืนเองตอนตัวตรวจพัง
#[test]
fn check_flag_uses_running_guard() {
    let src = include_str!("mod.rs");
    assert!(
        src.contains("crate::app::lock::Running::take(&RUNNING)")
            && !src.contains("RUNNING.store(false")
    );
}

/// ไฟล์ดีที่ตั้งนามสกุลผิดต้องไม่ขึ้นว่าเสีย และบอกว่าข้างในเป็นอะไร (BUGS ข้อ 1506)
#[test]
fn a_good_file_with_the_wrong_name_is_not_broken() {
    let dir = crate::app::testkit::TempDir::new("wrong-name");
    let mp4 = |name: &str| {
        let mut b = vec![0, 0, 0, 16];
        b.extend(b"ftypisom\0\0\0\0");
        b.extend([0, 0, 0, 8]);
        b.extend(b"moov");
        let f = dir.path().join(name);
        std::fs::write(&f, b).unwrap();
        f
    };
    let (odd, right) = (mp4("หนัง.mkv"), mp4("หนัง.mov"));
    assert_eq!(structure(&odd).unwrap(), Structure::Complete);
    assert!(wrong_name(&odd).unwrap().contains("ข้างในซึ่งเป็น MP4"));
    assert_eq!(wrong_name(&right), None, "mov กับ mp4 ข้างในแบบเดียวกัน");
    let junk = dir.path().join("ขยะ.mkv");
    std::fs::write(&junk, [7u8; 400]).unwrap();
    assert!(matches!(structure(&junk).unwrap(), Structure::Broken(_)));
    let o = quick(&odd, None, false, &|_| {}, &|| false)
        .unwrap()
        .unwrap();
    assert_eq!(o.result, "ok");
    assert!(o.summary.contains(".mkv ไม่ตรง"), "{}", o.summary);
}
