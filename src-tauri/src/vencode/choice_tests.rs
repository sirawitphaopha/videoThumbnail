use super::{RateMode, Scan};

/// คำในไฟล์ไม่เปลี่ยน ไฟล์คิวกับชุดรุ่นเก่าเปิดได้ คำที่ไม่รู้จักไม่ทำให้ทั้งไฟล์เปิดไม่ได้และเขียนกลับเหมือนเดิม
#[test]
fn words_in_the_file_stay_the_same() {
    for word in [
        "crf", "score", "bitrate", "size", "lossless", "fixed", "vbr2",
    ] {
        let json = format!("{word:?}");
        let mode: RateMode = serde_json::from_str(&json).unwrap();
        assert_eq!(serde_json::to_string(&mode).unwrap(), json);
        assert_eq!(mode.unknown(), (word == "vbr2").then_some(word));
    }
    let scan: Scan = serde_json::from_str("\"ivtcAnime\"").unwrap();
    assert_eq!(scan, Scan::IvtcAnime);
    assert_eq!(serde_json::to_string(&Scan::Off).unwrap(), "\"\"");
}
