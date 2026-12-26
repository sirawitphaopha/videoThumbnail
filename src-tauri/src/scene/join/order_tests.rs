use super::*;
use crate::vencode::source::TrackTag;

fn film(tracks: &[(u64, &str, &str)]) -> SourceInfo {
    let sound = |(stream, codec, lang): &(u64, &str, &str)| AudioTrack {
        stream: *stream,
        codec: (*codec).into(),
        channels: 2,
        tag: TrackTag {
            lang: (*lang).into(),
            ..TrackTag::default()
        },
        ..AudioTrack::default()
    };
    SourceInfo {
        audio: tracks.iter().map(sound).collect(),
        ..SourceInfo::default()
    }
}

fn order(own: &[(u64, &str, &str)], first: &[(u64, &str, &str)]) -> Vec<u64> {
    let info = like(&film(own), &film(first));
    info.audio.iter().map(|a| a.stream).collect()
}

#[test]
fn languages_follow_the_first_scene() {
    let first = [(1, "aac", "jpn"), (2, "aac", "tha")];
    assert_eq!(
        order(&[(1, "aac", "tha"), (2, "aac", "jpn")], &first),
        [2, 1]
    );
    assert_eq!(order(&first, &first), [1, 2]);
    // ไม่รู้ภาษาลงที่ว่างที่เหลือ
    assert_eq!(order(&[(1, "aac", ""), (2, "aac", "jpn")], &first), [2, 1]);
    assert_eq!(order(&[(1, "aac", "und"), (2, "aac", "")], &first), [1, 2]);
    // จำนวนไม่เท่ากันไม่ยุ่ง
    assert_eq!(order(&[(5, "aac", "tha")], &first), [5]);
}

/// ภาษาเดียวกันสองแทร็ก เช่นเสียงหนังกับเสียงบรรยาย แทร็กที่ชนิดตรงกันคู่กันก่อน
#[test]
fn the_same_kind_wins_within_a_language() {
    let first = [(1, "ac3", "jpn"), (2, "aac", "jpn")];
    assert_eq!(
        order(&[(1, "aac", "jpn"), (2, "ac3", "jpn")], &first),
        [2, 1]
    );
}
