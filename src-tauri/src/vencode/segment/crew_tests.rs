use super::*;
use crate::app::testkit::TempDir;

#[test]
fn running_out_of_memory_is_told_apart_from_other_failures() {
    let failed = |line: &str| Failure {
        why: crate::app::tools::ToolFail {
            why: "ล้ม".into(),
            detail: None,
            known: false,
        },
        lines: vec![line.into()],
        warned: vec![],
        code: Some(1),
    };
    for line in [
        "x265: malloc of size 4915200 failed",
        "Error while opening encoder: Cannot allocate memory",
        "Svt: Out of memory",
    ] {
        assert!(short_of_memory(&failed(line)), "{line}");
    }
    assert!(!short_of_memory(&failed("No space left on device")));
}

/// ท่อนที่เสร็จแทนที่ไฟล์เก่าชื่อเดียวกัน ไม่เหลือไฟล์ที่กำลังเขียน
#[test]
fn a_finished_piece_takes_its_real_name() {
    let dir = TempDir::new("venc-seg-settle");
    let (draft, file) = (
        dir.path().join("0001.partial.mkv"),
        dir.path().join("0001.mkv"),
    );
    std::fs::write(&draft, "ภาพใหม่").unwrap();
    std::fs::write(&file, "เก่า").unwrap();
    assert_eq!(settle(&draft, &file).unwrap(), "ภาพใหม่".len() as u64);
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "ภาพใหม่");
    assert!(!draft.exists());
}
