use super::*;
use crate::vencode::source::TrackTag;

fn sub(stream: u64, lang: &str, codec: &str, lines: Option<u64>, title: &str) -> SubTrack {
    SubTrack {
        stream,
        codec: codec.into(),
        lines,
        tag: TrackTag {
            lang: lang.into(),
            title: title.into(),
            ..TrackTag::default()
        },
        ..SubTrack::default()
    }
}

fn found(subs: &[SubTrack]) -> Vec<u64> {
    likely(subs).into_iter().map(|(stream, _)| stream).collect()
}

#[test]
fn a_short_track_beside_a_full_one_is_offered() {
    let subs = [
        sub(2, "eng", "subrip", Some(1200), ""),
        sub(3, "eng", "subrip", Some(40), ""),
        sub(4, "tha", "subrip", Some(1100), ""),
    ];
    assert_eq!(found(&subs), [3]);
    assert!(likely(&subs)[0].1.contains("40 บรรทัด"));
}

/// คนละภาษา คนละชนิด หนังที่พูดน้อยทั้งเรื่อง และไฟล์ที่ไม่มีสถิติ เทียบกันไม่ได้ ไม่เดา
#[test]
fn nothing_is_guessed_without_a_fair_comparison() {
    let eng = |codec, lines| sub(2, "eng", codec, lines, "");
    assert!(
        found(&[
            eng("subrip", Some(1200)),
            sub(3, "tha", "subrip", Some(40), "")
        ])
        .is_empty()
    );
    assert!(
        found(&[
            eng("hdmv_pgs_subtitle", Some(2400)),
            sub(3, "eng", "subrip", Some(300), "")
        ])
        .is_empty()
    );
    assert!(
        found(&[
            eng("subrip", Some(120)),
            sub(3, "eng", "subrip", Some(9), "")
        ])
        .is_empty()
    );
    assert!(found(&[eng("subrip", Some(1200)), sub(3, "eng", "subrip", None, "")]).is_empty());
    assert!(
        found(&[
            eng("subrip", Some(1200)),
            sub(3, "eng", "subrip", Some(0), "")
        ])
        .is_empty()
    );
}

#[test]
fn the_name_is_enough_but_a_marked_track_is_left_alone() {
    let mut subs = [
        sub(2, "eng", "ass", None, "English (Forced)"),
        sub(3, "eng", "ass", None, "Signs & Songs"),
    ];
    assert_eq!(found(&subs), [2]);
    subs[0].forced = true;
    assert!(found(&subs).is_empty());
}
