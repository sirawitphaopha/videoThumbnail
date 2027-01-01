//! เทสการนับจุดเสียของเสียงต้นฉบับ (BUGS ข้อ 1235)
use super::*;

fn flaws(said: &str) -> Option<(u64, String)> {
    match finished(said) {
        Done::Flawed(f) => Some((f.count, f.first)),
        _ => None,
    }
}

#[test]
fn a_clean_run_is_ok() {
    assert_eq!(flaws(""), None);
    assert_eq!(flaws("\n  \n"), None);
    let late = "[null @ 0] Application provided invalid, non monotonically increasing dts to muxer";
    assert_eq!(flaws(late), None, "เรื่องลำดับเวลาไม่ใช่เสียงเสีย");
}

#[test]
fn internal_numbers_are_not_shown() {
    let shown = |line: &str| flaws(line).unwrap().1;
    assert_eq!(
        shown("[aist#0:1/ac3 @ 01] [dec:ac3 @ 02] Decoding error"),
        "Decoding error"
    );
    assert_eq!(shown("[เสียง] ไม่ใช่ป้าย"), "[เสียง] ไม่ใช่ป้าย");
}

#[test]
fn skipped_parts_are_counted_with_the_first_reason() {
    let said = "[ac3 @ 0] frame sync error\n    Last message repeated 3 times\n[aist#0:1/ac3 @ 0] Error submitting packet to decoder";
    assert_eq!(flaws(said), Some((5, "frame sync error".into())));
}

/// ไดรฟ์หลุดกลางทาง ffmpeg จบว่าสำเร็จ ต้องไม่นับว่าได้ไฟล์ครบ (BUGS ข้อ 1526)
#[test]
fn a_lost_drive_is_a_failure() {
    let said = "[in#0/matroska @ 01] Error during demuxing: Input/output error";
    assert!(matches!(finished(said), Done::Failed(why) if why.contains("ไดรฟ์")));
}
