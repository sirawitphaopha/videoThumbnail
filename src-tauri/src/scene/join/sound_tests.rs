use super::*;
use crate::vencode::source::SourceInfo;

fn track(stream: u64, lang: &str, layout: &str) -> AudioTrack {
    AudioTrack {
        stream,
        codec: "aac".into(),
        channels: 2,
        layout: layout.into(),
        rate: 44_100,
        tag: TrackTag {
            lang: lang.into(),
            ..TrackTag::default()
        },
        ..AudioTrack::default()
    }
}

fn film(audio: Vec<AudioTrack>) -> SourceInfo {
    SourceInfo {
        audio,
        ..SourceInfo::default()
    }
}

fn takes(films: &[SourceInfo]) -> Vec<Take<'_>> {
    let take = |film| Take {
        film,
        from: 0.0,
        to: 2.0,
    };
    films.iter().map(take).collect()
}

#[test]
fn tracks_follow_the_first_scene_and_match_by_language() {
    let films = [
        film(vec![track(1, "jpn", "5.1(side)"), track(2, "tha", "")]),
        film(vec![
            track(1, "tha", "stereo"),
            track(2, "eng", "stereo"),
            track(3, "jpn", ""),
        ]),
        film(vec![track(1, "eng", "stereo")]),
        film(vec![]),
    ];
    let voices = voices(&takes(&films), &[]);
    let from: Vec<_> = voices.iter().map(|v| v.from.clone()).collect();
    assert_eq!(
        from,
        [
            // ไม่มีภาษานี้ใช้แทร็กที่มี ไม่ปล่อยเงียบ · เรื่องที่ไม่มีเสียงเลยเงียบ
            [Some(1), Some(3), Some(1), None],
            [Some(2), Some(1), Some(1), None],
        ]
    );
    assert_eq!(
        (voices[0].layout.as_str(), voices[1].layout.as_str()),
        ("5.1(side)", "stereo")
    );
}

#[test]
fn a_silent_first_scene_still_gets_the_sound_of_the_others() {
    let films = [film(vec![]), film(vec![track(1, "jpn", "stereo")])];
    let voices = voices(&takes(&films), &[]);
    assert_eq!(voices.len(), 1);
    assert_eq!(voices[0].from, [None, Some(1)]);
}

#[test]
fn a_track_the_user_left_out_stays_out() {
    let films = [film(vec![track(1, "jpn", ""), track(2, "tha", "")])];
    let picks = [TrackPick {
        stream: 1,
        keep: false,
        audio: None,
        ..TrackPick::default()
    }];
    let voices = voices(&takes(&films), &picks);
    assert_eq!(voices.len(), 1);
    assert_eq!(voices[0].tag.lang, "tha");
}

#[test]
fn fades_sit_on_their_own_side_of_the_seam() {
    let seam = |fade, curve: &str| Seam {
        fade,
        curve: curve.into(),
    };
    let (a, b) = (seam(0.5, "tri"), seam(3.0, "qsin"));
    assert_eq!(fades(None, None, 4.0), "");
    assert_eq!(
        fades(None, Some(&a), 4.0),
        ",afade=t=out:st=3.500000:d=0.500000:curve=tri"
    );
    assert_eq!(
        // ยาวเกินครึ่งฉาก ได้ครึ่งฉาก ไม่ทับกัน
        fades(Some(&a), Some(&b), 4.0),
        ",afade=t=in:st=0:d=0.500000:curve=tri,afade=t=out:st=2.000000:d=2.000000:curve=qsin"
    );
    assert_eq!(fades(Some(&seam(0.0, "tri")), None, 4.0), "");
}
