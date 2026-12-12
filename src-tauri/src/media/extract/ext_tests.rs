//! เทสนามสกุลของไฟล์ที่แยก (AUDIT 2026-12-12 ข้อ 45 · BUGS ข้อ 458.1) · แยกจาก tests.rs ที่ใกล้ 450 บรรทัด
use super::*;

/// ไฟล์ MKV ใช้ codec id · ALAC เป็น CAF แบบที่ mkvextract เขียน · ไฟล์อื่นที่ ffmpeg แยกได้นามสกุลจริง
#[test]
fn extension_matches_content() {
    assert_eq!(ext_of_codec("audio", "A_MPEG/L2", None), "mp2");
    assert_eq!(ext_of_codec("audio", "A_WAVPACK4", None), "wv");
    assert_eq!(ext_of_codec("audio", "A_TTA1", None), "tta");
    assert_eq!(ext_of_codec("audio", "A_ALAC", None), "caf");
    assert_eq!(ext_of_codec("subtitles", "S_DVBSUB", None), "mks");
    for (e, f) in [("mp2", "mp2"), ("wv", "wv"), ("tta", "tta"), ("m4a", "ipod"), ("caf", "caf")] {
        assert_eq!(ff_format(e), Some(f), "{e}");
    }
    // ไฟล์ MKV ไฟล์เดียวใช้ตารางเดียวกับแยกหลายไฟล์ ตรวจที่ซอร์ส
    assert!(include_str!("mod.rs").contains("} else if let Some(x) = j.as_ref().and_then(|j| fit_item(j, &info, it0)) {"));
}
