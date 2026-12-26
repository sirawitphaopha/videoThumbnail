use super::*;
use crate::vencode::source::VideoTrack;

fn film() -> (SourceInfo, Parts) {
    let sound = |stream, codec: &str, channels| AudioTrack {
        stream,
        codec: codec.into(),
        channels,
        rate: 48_000,
        ..AudioTrack::default()
    };
    let info = SourceInfo {
        video: VideoTrack {
            codec: "h264".into(),
            profile: "High".into(),
            width: 1920,
            height: 1080,
            sar: "1:1".into(),
            chroma: "420".into(),
            fps: 24_000.0 / 1001.0,
            bits: 8,
            ..VideoTrack::default()
        },
        audio: vec![sound(1, "flac", 6), sound(2, "aac", 2)],
        subs: vec![SubTrack {
            stream: 3,
            codec: "ass".into(),
            ..SubTrack::default()
        }],
        ..SourceInfo::default()
    };
    let heads = [(0, "ภาพ"), (1, "flac"), (2, "aac"), (3, "ass")];
    let parts = Parts {
        heads: heads.map(|(n, head)| (n, head.to_string())).into(),
        blocks: [(1, [4096, 4096])].into(),
        ..Parts::default()
    };
    (info, parts)
}

fn differ(change: impl FnOnce(&mut SourceInfo, &mut Parts)) -> Vec<String> {
    let (info, parts) = film();
    let first = Traits::of(&info, &parts);
    let (mut info, mut parts) = film();
    change(&mut info, &mut parts);
    Traits::of(&info, &parts).differ(&first)
}

#[test]
fn films_that_match_have_nothing_to_say() {
    assert_eq!(differ(|_, _| {}), [""; 0]);
    // FLAC จดจำนวนตัวอย่างไว้ในหัว ต่างกันเสมอ ไม่ใช่เหตุ
    assert_eq!(differ(|_, p| drop(p.heads.insert(1, "อื่น".into()))), [""; 0]);
    // ไม่บอกอัตราส่วนจุดภาพคือ 1:1
    assert_eq!(differ(|i, _| i.video.sar.clear()), [""; 0]);
}

#[test]
fn each_thing_is_said_in_words_with_both_values() {
    let one = |change: fn(&mut SourceInfo, &mut Parts)| differ(change).join(" | ");
    assert_eq!(
        one(|i, _| i.video.codec = "hevc".into()),
        "ชนิดภาพเป็น H.265 ฉากแรกเป็น H.264"
    );
    assert_eq!(
        one(|i, _| i.video.fps = 24.0),
        "เฟรมเรตเป็น 24 fps ฉากแรกเป็น 23.976 fps"
    );
    assert_eq!(
        one(|i, _| i.video.bits = 10),
        "ความลึกสีเป็น 10 บิต ฉากแรกเป็น 8 บิต"
    );
    assert_eq!(
        one(|i, _| i.video.hdr = "hdr10".into()),
        "HDR เป็น HDR10 ฉากแรกเป็น ไม่มี"
    );
    assert_eq!(
        one(|_, p| drop(p.heads.insert(0, "อื่น".into()))),
        "ค่าหัวของตัวเข้ารหัสไม่ตรงกับฉากแรก"
    );
    assert_eq!(
        one(|i, _| i.audio[1].channels = 6),
        "เสียงแทร็กที่ 2 เป็น AAC 5.1 48000 Hz ฉากแรกเป็น AAC 2.0 48000 Hz"
    );
    assert_eq!(
        one(|_, p| p.blocks = [(1, [1152, 8192])].into()),
        "ขนาดบล็อกของเสียงแทร็กที่ 1 เป็น 1152 ถึง 8192 ฉากแรกเป็น 4096"
    );
    assert_eq!(one(|i, _| i.subs.clear()), "จำนวนแทร็กซับเป็น 0 ฉากแรกเป็น 1");
    assert_eq!(
        one(|_, p| drop(p.heads.insert(3, "อื่น".into()))),
        "รูปแบบของซับแทร็กที่ 1 ไม่ตรงกับฉากแรก"
    );
}

/// ภาษาไม่ตรงต้องบอก ไม่รู้ภาษาข้างใดข้างหนึ่งไม่ใช่เหตุ (AUDIT encode ข้อ 52)
#[test]
fn a_track_that_changes_language_is_said() {
    let with = |a: &str, b: &str| {
        let of = |lang: &str| {
            let (mut info, parts) = film();
            info.audio[0].tag.lang = lang.into();
            Traits::of(&info, &parts)
        };
        of(b).differ(&of(a))
    };
    assert_eq!(
        with("jpn", "tha"),
        ["ภาษาของเสียงแทร็กที่ 1 เป็น tha ฉากแรกเป็น jpn"]
    );
    for (a, b) in [("jpn", "jpn"), ("jpn", ""), ("und", "tha"), ("", "")] {
        assert_eq!(with(a, b), [""; 0], "{a} {b}");
    }
}

/// บอกทุกข้อ ไม่ใช่ข้อแรกข้อเดียว แต่ไม่พูดเรื่องเดียวกันสองครั้ง
#[test]
fn every_difference_is_listed_once() {
    let all = differ(|i, p| {
        (i.video.width, i.video.height) = (1280, 720);
        i.audio.clear();
        p.heads.insert(0, "อื่น".into());
    });
    assert_eq!(
        all,
        [
            "ขนาดภาพเป็น 1280 × 720 ฉากแรกเป็น 1920 × 1080",
            "จำนวนแทร็กเสียงเป็น 0 ฉากแรกเป็น 2",
        ]
    );
    // เสียงต่างไม่ได้ทำให้ค่าหัวของภาพต่าง ต้องบอกทั้งคู่
    let both = differ(|i, p| {
        i.audio[0].codec = "ac3".into();
        p.heads.insert(0, "อื่น".into());
    });
    assert_eq!(both.len(), 2, "{both:?}");
}
