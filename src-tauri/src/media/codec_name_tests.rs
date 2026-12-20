//! เทสของ codec_name.rs (แยกจาก fileinfo_tests.rs BUGS ข้อ 730) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn codec_detail_reads_mediainfo_fields() {
    let mp3 = serde_json::json!({ "Format": "MPEG Audio", "Format_Version": "1", "Format_Profile": "Layer 3", "Encoded_Library": "LAME3.99r" });
    assert_eq!(
        codec_detail(&mp3).as_deref(),
        Some("MPEG-1 Layer 3 (LAME 3.99r)")
    );
    let lame4 = serde_json::json!({ "Format": "MPEG Audio", "Format_Version": "1", "Format_Profile": "Layer 3", "Encoded_Library": "LAME4.0 " });
    assert_eq!(
        codec_detail(&lame4).as_deref(),
        Some("MPEG-1 Layer 3 (LAME 4.0)")
    );
    let flac = serde_json::json!({ "Format": "FLAC", "Encoded_Library": "Lavf63.1.102" });
    assert_eq!(codec_detail(&flac).as_deref(), Some("FLAC (Lavf 63.1.102)"));
    let dot = serde_json::json!({ "Format": "MPEG Audio", "Format_Version": "1", "Format_Profile": "Layer 3", "Encoded_Library": "Lavc63.1." });
    assert_eq!(
        codec_detail(&dot).as_deref(),
        Some("MPEG-1 Layer 3 (Lavc 63.1)")
    );
    let aac = serde_json::json!({ "Format": "AAC", "Format_AdditionalFeatures": "LC" });
    assert_eq!(codec_detail(&aac).as_deref(), Some("AAC LC"));
    assert_eq!(codec_detail(&serde_json::json!({})), None);
}
