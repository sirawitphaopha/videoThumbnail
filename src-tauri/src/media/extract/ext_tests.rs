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
    for (e, f) in [
        ("mp2", "mp2"),
        ("wv", "wv"),
        ("tta", "tta"),
        ("m4a", "ipod"),
        ("caf", "caf"),
    ] {
        assert_eq!(ff_format(e), Some(f), "{e}");
    }
}

/// ไฟล์ MKV ไฟล์เดียวใช้ตารางนามสกุลเดียวกับแยกหลายไฟล์ · เดิมเทสนี้ค้นข้อความในซอร์ส ตอนนี้ตรวจผลจริง (BUGS ข้อ 601.9.1)
#[test]
fn single_mkv_uses_codec_extension() {
    let j = serde_json::json!({ "tracks": [{ "id": 1, "type": "audio", "properties": { "codec_id": "A_ALAC", "language": "tha" } }] });
    let info = info_of(&j);
    // หน้าจอส่งนามสกุลจาก Format ของ MediaInfo มาผิด
    let it = Item {
        kind: "audio".into(),
        nth: 1,
        ext: "mka".into(),
        lang: Some("en".into()),
        name: None,
        of: None,
    };
    let one = ready_item(Some(&j), &info, &it, false, true).unwrap();
    assert_eq!(
        (one.ext.as_str(), one.lang.as_deref()),
        ("caf", Some("en")),
        "นามสกุลตาม codec ภาษาคงที่หน้าจอส่งมา"
    );
    let many = ready_item(Some(&j), &info, &it, true, true).unwrap();
    assert_eq!(
        (many.ext.as_str(), many.lang.as_deref()),
        ("caf", Some("th")),
        "แยกหลายไฟล์ใช้ภาษาของไฟล์นั้น"
    );
    // บั๊กเดิม MediaInfo ส่ง German มา ไฟล์เดียวได้ .german. หลายไฟล์ได้ .de. (BUGS ข้อ 601.9.2 ①)
    let de = Item {
        lang: Some("German".into()),
        ..it.clone()
    };
    assert_eq!(
        ready_item(Some(&j), &info, &de, false, true)
            .unwrap()
            .lang
            .as_deref(),
        Some("de")
    );
    let gone = Item {
        nth: 2,
        ..it.clone()
    };
    assert!(
        ready_item(Some(&j), &info, &gone, true, true).is_none(),
        "แยกหลายไฟล์ ไฟล์นี้ไม่มีชิ้นนั้น"
    );
    assert_eq!(
        ready_item(Some(&j), &info, &gone, false, true).unwrap().ext,
        "mka",
        "ไฟล์เดียวปล่อยให้ตัวแยกบอกว่าไม่เจอแทร็ก"
    );
    assert_eq!(
        ready_item(
            None,
            &info,
            &Item {
                kind: "text".into(),
                ext: "sub".into(),
                ..it
            },
            false,
            false
        )
        .unwrap()
        .ext,
        "mks",
        "ไฟล์ที่ไม่ใช่ MKV แยกด้วย ffmpeg"
    );
}
