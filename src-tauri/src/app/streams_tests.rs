//! แทร็กที่เปลี่ยนชื่อชนิดเพราะกล่องไฟล์ ไม่ใช่แทร็กที่ผิด (BUGS ข้อ 1526)
use super::*;

fn got(list: &[(&str, &str)]) -> Vec<StreamInfo> {
    let one = |(kind, codec): &(&str, &str)| StreamInfo {
        index: 0,
        kind: (*kind).into(),
        codec: (*codec).into(),
        lang: None,
        mp4: String::new(),
        why: None,
    };
    list.iter().map(one).collect()
}

#[test]
fn disc_sound_and_mp4_subtitles_change_name_in_mkv() {
    let want = [
        ("video", "h264"),
        ("audio", "pcm_bluray"),
        ("subtitle", "mov_text"),
    ];
    let made = got(&[
        ("video", "h264"),
        ("audio", "pcm_s24le"),
        ("subtitle", "subrip"),
    ]);
    assert_eq!(tracks_differ(false, &want, &made), None);
    assert!(
        tracks_differ(true, &want, &made).is_some(),
        "ใน MP4 ซับต้องเป็น mov_text"
    );
}

#[test]
fn a_really_wrong_track_is_still_caught() {
    let want = [("video", "h264"), ("audio", "aac")];
    for wrong in [
        &[("video", "hevc"), ("audio", "aac")][..],
        &[("audio", "aac"), ("video", "h264")],
        &[("video", "h264")],
        &[("video", "h264"), ("audio", "aac"), ("audio", "aac")],
    ] {
        assert!(
            tracks_differ(false, &want, &got(wrong)).is_some(),
            "{wrong:?}"
        );
    }
    // ไม่รู้ชนิดของต้นทาง เทียบได้แค่ว่าเป็นเสียง
    assert_eq!(
        tracks_differ(false, &[("audio", "")], &got(&[("audio", "flac")])),
        None
    );
    assert!(tracks_differ(false, &[("audio", "")], &got(&[("video", "h264")])).is_some());
}
