//! เทสว่าแผนที่ภาพที่ทำไม่จบเพราะไดรฟ์ไม่ถูกจำว่าครบ (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::TempDir;

#[test]
fn only_outside_trouble_stops_the_map() {
    let t = TempDir::new("map-outside");
    let film = t.path().join("หนัง.mkv");
    std::fs::write(&film, b"film").unwrap();
    let why = |film: &Path, log: &[&str]| {
        let log = log.iter().map(ToString::to_string).collect();
        outside(film, t.path(), &log)
    };
    assert_eq!(
        why(&film, &["[h264] error while decoding"]),
        None,
        "ไฟล์เสียเอง ทำใหม่ก็ได้เท่าเดิม"
    );
    assert!(why(&film, &["Error during demuxing: Input/output error"]).is_some());
    assert!(why(&t.path().join("ไม่อยู่แล้ว.mkv"), &[]).is_some());
}
