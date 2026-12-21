//! เทสที่ว่างก่อนแตกเฟรม (BUGS ข้อ 170.5 ③) · ไม่ใช้ ffmpeg
use super::*;

#[test]
fn need_counts_frames_and_reserve() {
    // 1080p ภาพธรรมดา ราว 4.1 MB ต่อภาพ · 4K 16 บิต ราว 33.2 MB (2 ไบต์ต่อจุด BUGS ข้อ 174.3)
    assert_eq!(est_png(1920, 1080, false), 4_147_200);
    assert_eq!(est_png(3840, 2160, true), 33_177_600);
    // ต้องไม่ต่ำกว่าขนาด PNG จริงที่วัดในโปรแกรมจริง 30 พ.ย. 2569 (ภาพมีเกรน 1080p 3.16 MB 4K 14.05 MB)
    assert!(est_png(1920, 1080, false) >= 3_313_500 && est_png(3840, 2160, false) >= 14_732_300);
    assert_eq!(need_of(0, 1920, 1080, false), RESERVE);
    assert_eq!(need_of(49, 1920, 1080, false), 49 * 4_147_200 + RESERVE);
    // หนัง 4K 60 เฟรม ±1 วินาที 121 ภาพ 16 บิต ต้องใช้ราว 6.2 GB รวมสำรอง
    let n = need_of(121, 3840, 2160, true);
    assert!(n > 6_100_000_000 && n < 6_200_000_000, "{n}");
}

#[test]
fn judge_uses_reserve() {
    let d = Path::new("C:\\Users\\a\\grab");
    let need = need_of(49, 1920, 1080, false);
    assert!(judge(need, need, d).ok, "พอดีเป๊ะ ผ่าน");
    assert!(!judge(need, need - 1, d).ok, "ขาดไบต์เดียว ไม่ผ่าน");
    assert!(!judge(need, RESERVE, d).ok, "เหลือแค่สำรอง ไม่ผ่าน");
    assert!(judge(need, u64::MAX, d).ok, "อ่านที่ว่างไม่ได้ นับว่าพอ");
}

#[test]
fn nearest_existing_folder() {
    let base = std::env::temp_dir().join(format!("grab-space-{}", std::process::id()));
    std::fs::create_dir_all(&base).unwrap();
    assert_eq!(existing_dir(&base.join("ยังไม่มี").join("frames")), base);
    assert_eq!(existing_dir(&base), base);
    let _ = std::fs::remove_dir_all(&base);
}

#[test]
fn cache_dir_must_be_full_path() {
    let f = |d: &str| {
        crate::grab::FrameImg {
            cache_dir: d.into(),
            ..Default::default()
        }
        .sanitized()
        .cache_dir
    };
    assert_eq!(f("D:\\แคช"), "D:\\แคช");
    assert_eq!(f(" E:/cache "), "E:/cache");
    assert_eq!(f("\\\\nas\\share"), "\\\\nas\\share");
    assert_eq!(f("cache"), "");
    assert_eq!(f("D:"), "");
    assert_eq!(f("D:\\a\\..\\b"), "");
    // ค่าตั้งเก่าไม่มีช่องนี้ อ่านได้เป็นว่าง
    let old: crate::grab::FrameImg =
        serde_json::from_str(r#"{"format":"png","quality":92,"dirMode":"beside","dir":""}"#)
            .unwrap();
    assert_eq!(old.cache_dir, "");
    assert!(old.hdr_pick.is_empty());
    // คำตอบ HDR รับแค่ heic กับ sdr
    let f = crate::grab::FrameImg {
        hdr_pick: [
            ("m1".to_string(), "heic".to_string()),
            ("m2".to_string(), "sdr".to_string()),
            ("m3".to_string(), "x".to_string()),
        ]
        .into(),
        ..Default::default()
    }
    .sanitized();
    assert_eq!(f.hdr_pick.len(), 2);
    assert!(
        !serde_json::to_string(&crate::grab::FrameImg::default())
            .unwrap()
            .contains("hdrPick"),
        "ไม่มีคำตอบไม่เขียนช่องนี้"
    );
}
