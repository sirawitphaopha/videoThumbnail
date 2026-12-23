use serde_json::json;

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::shelf::testkit::{encoded, text};
use crate::vencode::testkit::{clip, full};

#[test]
fn a_queue_source_becomes_facts() {
    let source = json!({
        "path": "D:\\ก.mkv", "size": 9_000_000, "duration": 60.0,
        "video": { "codec": "h264", "width": 1920, "height": 1080, "rotation": 90, "bits": 8, "hdr": "hlg", "fps": 23.976 },
        "audio": [ { "codec": "flac", "profile": "", "channels": 6 }, { "codec": "aac", "profile": "LC", "channels": 2 } ]
    });
    let facts = Facts::of(&source).unwrap();
    let want = Facts {
        container: "MKV".into(),
        codec: "h264".into(),
        width: 1080,
        height: 1920,
        bits: 8,
        hdr: "hlg".into(),
        fps: 23.976,
        kbps: 1200,
        audio: "2 แทร็ก FLAC 5.1 ch".into(),
        size: 9_000_000,
    };
    assert_eq!(facts, want);
    assert_eq!(audio(&[]), "ไม่มีเสียง");
    assert_eq!(
        audio(&[json!({ "codec": "opus", "channels": 1 })]),
        "Opus 1.0 ch"
    );
    assert_eq!(
        audio(&[json!({ "codec": "pcm_s16le", "channels": 4 })]),
        "PCM 4 ช่อง"
    );
    assert_eq!(Facts::of(&json!({ "size": 1 })), None, "ผลอ่านที่ไม่ครบไม่เดา");
}

/// ไฟล์ขนาดเปลี่ยนไปแล้วไม่ใช่ไฟล์ตอนแปลง อ่านมาจดจะได้ข้อมูลของไฟล์อื่น
#[test]
fn missing_facts_are_read_from_the_same_file_only() {
    let dir = TempDir::new("shelf-facts");
    let (src, new) = (
        full(dir.path(), "ต้น.mkv", 0.0),
        clip(dir.path(), "ใหม่.mkv", "yuv420p10le"),
    );
    let mut e = encoded("1", &text(&src), &text(&new));
    e.src_size = std::fs::metadata(&src).unwrap().len();
    e.result.size = std::fs::metadata(&new).unwrap().len() + 1;
    assert!(e.learn(&tools(), true, true));
    let before = e.before.clone().unwrap();
    assert_eq!(
        (before.codec.as_str(), before.width, before.height),
        ("h264", 320, 180)
    );
    assert_eq!(before.audio, "2 แทร็ก AC-3 1.0 ch");
    assert_eq!(e.after, None);
    e.result.size -= 1;
    assert!(!e.learn(&tools(), true, false), "ไดรฟ์ไม่ตอบ ไม่ไปแตะไฟล์");
    assert!(e.learn(&tools(), true, true));
    let after = e.after.clone().unwrap();
    assert_eq!((after.codec.as_str(), after.bits), ("ffv1", 10));
    assert!((after.fps - 23.976).abs() < 0.01 && after.kbps > 0);
    assert!(!e.learn(&tools(), true, true), "รู้ครบแล้วไม่อ่านซ้ำ");
}

#[test]
fn without_the_files_it_says_what_was_recorded() {
    let mut e = encoded("1", "D:\\ก.ts", "E:\\ก.mkv");
    e.src_size = 1_000_000;
    e.result.size = 500_000;
    e.result.duration = 10.0;
    e.spec.video.bits = 10;
    let (before, after) = (Facts::hint_before(&e), Facts::hint_after(&e));
    assert_eq!(
        (before.container.as_str(), before.kbps, before.size),
        ("TS", 800, 1_000_000)
    );
    assert_eq!(
        (after.codec.as_str(), after.bits, after.kbps),
        ("hevc", 10, 400)
    );
    assert_eq!((after.width, after.audio.as_str()), (0, ""));
    e.cut = Some([0.0, 5.0]);
    assert_eq!(
        Facts::hint_before(&e).kbps,
        0,
        "ตัดมาช่วงเดียว ไม่รู้ความยาวของต้นฉบับ"
    );
}
