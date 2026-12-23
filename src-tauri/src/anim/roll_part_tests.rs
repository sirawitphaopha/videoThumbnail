use super::*;

fn log(lines: &[&str]) -> Log {
    Log {
        head: lines.iter().map(ToString::to_string).collect(),
        ..Log::default()
    }
}

/// ไดรฟ์หลุดกลางทาง ffmpeg ออกรหัสสำเร็จ รู้ได้จากข้อความเท่านั้น · เนื้อหนังเสียเป็นจุดไม่นับ
#[test]
fn torn_reading_is_noticed() {
    let gone = "[in#0/matroska @ 01] [error] Error during demuxing: I/O error";
    assert!(torn(&log(&["[info] frame", gone])));
    let hurt = "[in#0/mpegts @ 01] [error] Error during demuxing: Invalid data found when processing input";
    assert!(!torn(&log(&[hurt])));
    assert!(!torn(&log(&["[error] decode error", "[info] done"])));
    // ข้อความอยู่เลยช่วงต้นที่เก็บไว้ ยังเหลือในรายการข้อผิดพลาด
    let mut late = log(&[]);
    late.errors.push(gone.into());
    assert!(torn(&late));
}

/// เริ่มอ่านก่อนนิดเดียว ไม่ติดลบ
#[test]
fn opens_just_before_the_first_frame() {
    assert!((opening(10.0, 25.0) - 9.99).abs() < 1e-9);
    assert_eq!(opening(0.0, 24.0), 0.0);
    // ไฟล์ที่ไม่บอกเฟรมเรต
    assert_eq!(opening(0.1, 0.0), 0.0);
}

/// ขนาดภาพดิบต้องตรงกับที่ ffmpeg ส่งมา ผิดแล้วทุกเฟรมเลื่อน
#[test]
fn raw_sizes_match_the_format() {
    let size = Size { w: 640, h: 360 };
    let dots = 640 * 360;
    for (pix, bytes) in [
        ("yuv444p", dots * 3),
        ("rgb24", dots * 3),
        ("bgra", dots * 4),
        ("yuv420p", dots * 3 / 2),
        ("yuv420p10le", dots * 3),
    ] {
        assert_eq!(raw_bytes(size, pix), bytes, "{pix}");
    }
}
