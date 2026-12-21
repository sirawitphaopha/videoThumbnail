//! เทสงานรวมไฟล์ของรอบแก้สีเหลืองระบบเสียง (AUDIT 2026-12-12 ข้อ 53 56 · BUGS ข้อ 453.3 453.6) · แยกจาก tests.rs ที่ยาวเกินแล้ว
use super::*;
use crate::audio::encode::EncodeSpec;
use serde_json::json;

fn sp(codec: &str, enc: &str) -> EncodeSpec {
    EncodeSpec {
        codec: codec.into(),
        encoder: enc.into(),
        ..Default::default()
    }
}

/// AUDIT ข้อ 53 · ธง forced กับป้ายพิเศษส่งให้ตัวเขียน MP4
#[test]
fn mp4_keeps_forced_and_labels() {
    let mut t = Track::default();
    assert_eq!(mp4_disposition(&t), "0");
    t.default = true;
    assert_eq!(mp4_disposition(&t), "default");
    t.forced = true;
    t.hearing_impaired = true;
    assert_eq!(mp4_disposition(&t), "default+forced+hearing_impaired");
    let t2 = Track {
        visual_impaired: true,
        text_descriptions: true,
        commentary: true,
        original: true,
        ..Default::default()
    };
    assert_eq!(
        mp4_disposition(&t2),
        "visual_impaired+descriptions+comment",
        "ป้ายภาษาต้นฉบับ MP4 เก็บไม่ได้ ไม่ส่ง"
    );
}

/// AUDIT ข้อ 56 · ขนาดที่ลองแปลงได้มาก่อนสูตร · สูตรใช้บิตจริงของต้นทาง
#[test]
fn conv_estimate_uses_probe_and_real_depth() {
    let base = Track {
        codec: "flac".into(),
        duration: Some(100.0),
        channels: Some(2),
        rate: Some(48000),
        convert: Some(sp("flac", "")),
        ..Default::default()
    };
    let t16 = Track {
        bits: Some(16),
        ..base.clone()
    };
    assert_eq!(
        conv_estimate(&t16),
        Some((100.0 * 48000.0 * 2.0 * 2.0 * 0.6) as u64),
        "ต้นทาง 16 บิต คิด 2 ไบต์"
    );
    let t24 = Track {
        bits: Some(24),
        ..base.clone()
    };
    assert_eq!(
        conv_estimate(&t24),
        Some((100.0 * 48000.0 * 2.0 * 3.0 * 0.6) as u64)
    );
    let g16 = Track {
        bits: Some(16),
        convert: Some(EncodeSpec {
            gain: 2.0,
            ..sp("flac", "")
        }),
        ..base.clone()
    };
    assert_eq!(
        conv_estimate(&g16),
        Some((100.0 * 48000.0 * 2.0 * 3.0 * 0.6) as u64),
        "แต่งเสียงแล้วส่ง 24 บิต"
    );
    let same_ch = Track {
        bits: Some(16),
        convert: Some(EncodeSpec {
            channels: Some(2),
            ..sp("flac", "")
        }),
        ..base.clone()
    };
    assert_eq!(
        conv_estimate(&same_ch),
        conv_estimate(&t16),
        "ช่องเท่าต้นทางไม่นับว่าลดช่อง"
    );
    let pr = Track {
        conv_est: Some(12345),
        ..t16.clone()
    };
    assert_eq!(conv_estimate(&pr), Some(12345));
    let opus = Track {
        convert: Some(EncodeSpec {
            p: json!({"bitrate": 128})
                .as_object()
                .cloned()
                .unwrap_or_default(),
            ..sp("opus", "")
        }),
        ..base
    };
    assert_eq!(conv_estimate(&opus), Some((100.0 * 128_000.0 / 8.0) as u64));
}
