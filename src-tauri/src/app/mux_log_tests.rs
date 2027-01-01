//! คำเตือนของตัวรวมไฟล์ต้องขึ้นจอ และไฟล์เดิมต้องยังอยู่ให้เทียบ (BUGS ข้อ 1526)
use super::*;

#[test]
fn reads_progress_of_both_tools() {
    let mut log = MuxLog::default();
    assert_eq!(log.read("#GUI#progress 42%", 0.0), Some(42.0));
    assert_eq!(log.read("out_time_us=30000000", 60.0), Some(50.0));
    assert_eq!(log.read("out_time_us=N/A", 60.0), None);
    assert_eq!(log.read("frame=10", 60.0), None);
    assert_eq!(log.warned(""), None);
}

#[test]
fn warnings_are_told_once_each_and_counted() {
    let mut log = MuxLog::default();
    for _ in 0..3 {
        log.read("#GUI#warning เสียงขาดที่ 00:10", 0.0);
    }
    for n in 0..30 {
        log.read(&format!("#GUI#warning จุด {n}"), 0.0);
    }
    let said = log.warned("").unwrap();
    assert!(
        said.contains("31 เรื่อง") && said.contains("เสียงขาดที่ 00:10"),
        "{said}"
    );
}

/// ffmpeg จบสำเร็จแต่บ่นไว้ ก็ต้องบอก ยกเว้นเรื่องลำดับเวลาที่ไม่มีผลกับไฟล์
#[test]
fn ffmpeg_grumbling_counts_but_time_notes_do_not() {
    let bad = "[matroska @ 0x1] Packet corrupt (stream = 1, dts = 9)\n";
    assert!(
        MuxLog::default()
            .warned(bad)
            .unwrap()
            .contains("Packet corrupt")
    );
    let note = "[mp4 @ 0x1] Application provided invalid, non monotonically increasing dts to muxer in stream 0: 57 >= 57\n";
    assert_eq!(MuxLog::default().warned(note), None);
}

#[test]
fn a_warned_job_never_trashes_the_original() {
    assert_eq!(original_after("trash", true), "keep");
    assert_eq!(original_after("trash", false), "trash");
    assert_eq!(original_after("keep", true), "keep");
}

#[test]
fn a_failure_names_the_first_error() {
    let mut log = MuxLog::default();
    log.read("Error: เปิดไฟล์ไม่ได้", 0.0);
    log.read("Error: เรื่องที่สอง", 0.0);
    assert_eq!(log.why_failed("อื่น"), "Error: เปิดไฟล์ไม่ได้");
    assert_eq!(MuxLog::default().why_failed("\n  บรรทัดแรก\n"), "  บรรทัดแรก");
}
