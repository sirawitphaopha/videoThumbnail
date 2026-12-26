use super::*;

fn shot(name: &str, score: u16) -> Shot {
    tags::NAMES.map(|tag| if tag == name { score } else { 0 })
}

/// ช่วงละ (แท็ก คะแนน กี่ภาพ)
fn film(parts: &[(&str, u16, usize)]) -> Vec<Shot> {
    let part = |(name, score, count): &(&str, u16, usize)| vec![shot(name, *score); *count];
    parts.iter().flat_map(part).collect()
}

fn mark(kind: Word, at: f64) -> HintMark {
    HintMark {
        id: "m".into(),
        kind,
        at,
        text: String::new(),
        heard: 1,
    }
}

fn brief(spans: &[HintSpan]) -> Vec<(&str, f64, f64, bool)> {
    let one = |s: &HintSpan| (s.from, s.to, s.unsure);
    spans
        .iter()
        .map(|s| {
            let (from, to, unsure) = one(s);
            (s.name.as_str(), from, to, unsure)
        })
        .collect()
}

#[test]
fn scores_become_spans_with_edges_between_pictures() {
    let shots = film(&[
        ("", 0, 40),
        ("missionary", 800, 60),
        ("fellatio", 900, 60),
        ("", 0, 40),
    ]);
    let seen = Seen {
        every: 5.0,
        shots: &shots,
        cuts: &[],
        duration: 1000.0,
    };
    let spans = seen.spans(None);
    let names: Vec<_> = spans.iter().map(|s| (s.kind, s.name.as_str())).collect();
    assert_eq!(names, [(Kind::Pose, "Missionary"), (Kind::Act, "Blowjob")]);
    // ต่อกันสนิท ไม่ซ้อนและไม่เว้น · ขอบคลาดจากจริงได้ไม่เกินหน้าต่างเฉลี่ย
    assert_eq!(spans[0].to, spans[1].from);
    assert!((spans[0].from - 200.0).abs() <= 45.0 && (spans[1].to - 800.0).abs() <= 45.0);
    assert!(spans.iter().all(|s| s.sure > 0.9 && s.sure <= 1.0));
}

#[test]
fn a_scene_cut_splits_the_same_position() {
    let shots = film(&[("doggystyle", 900, 100)]);
    let seen = Seen {
        every: 5.0,
        shots: &shots,
        cuts: &[251.0],
        duration: 498.0,
    };
    let spans = seen.spans(None);
    let want = [
        ("Doggy Style", 0.0, 251.0, false),
        ("Doggy Style", 251.0, 498.0, false),
    ];
    assert_eq!(brief(&spans), want);
}

#[test]
fn first_position_without_the_word_nearby_is_unsure() {
    let shots = film(&[
        ("missionary", 900, 60),
        ("doggystyle", 900, 60),
        ("missionary", 900, 60),
    ]);
    let seen = Seen {
        every: 5.0,
        shots: &shots,
        cuts: &[600.0],
        duration: 900.0,
    };
    let unsure = |marks: Option<&[HintMark]>| {
        let spans = seen.spans(marks);
        spans.iter().map(|s| s.unsure).collect::<Vec<_>>()
    };
    // ยังไม่ได้ฟัง กับทั้งเรื่องไม่มีคำนี้ ไม่ใช้กฎ
    assert_eq!(unsure(None), [false; 3]);
    assert_eq!(unsure(Some(&[mark(Word::Out, 300.0)])), [false; 3]);
    // ได้ยินที่ซีนแรก ซีนที่สองไม่มี · ท่ากลางซีนไม่ถูกถาม
    assert_eq!(unsure(Some(&[mark(Word::In, 30.0)])), [false, false, true]);
    // 40 วินาทีนับจากปลายท่อนที่ได้ยิน
    assert_eq!(unsure(Some(&[mark(Word::In, 545.0)])), [true, false, false]);
    assert_eq!(unsure(Some(&[mark(Word::In, 540.0)])), [true, false, true]);
}

#[test]
fn a_close_race_is_less_sure() {
    let mut close = shot("missionary", 300);
    close[1] = 250;
    let shots = vec![close; 60];
    let seen = Seen {
        every: 5.0,
        shots: &shots,
        cuts: &[],
        duration: 300.0,
    };
    let spans = seen.spans(None);
    assert_eq!(spans.len(), 1);
    assert!((spans[0].sure - 0.2).abs() < 0.011, "{}", spans[0].sure);
}

#[test]
fn bare_joins_short_gaps() {
    let shots = film(&[
        ("", 0, 60),
        ("nude", 900, 60),
        ("", 0, 14),
        ("bottomless", 900, 60),
    ]);
    let seen = Seen {
        every: 5.0,
        shots: &shots,
        cuts: &[],
        duration: 970.0,
    };
    let bare = seen.bare();
    assert_eq!(bare.len(), 1, "{bare:?}");
    assert!((bare[0].0 - 300.0).abs() < 45.0 && bare[0].1 > 950.0);
}

#[test]
fn an_empty_film_has_nothing() {
    let seen = Seen {
        every: 5.0,
        shots: &[],
        cuts: &[],
        duration: 0.0,
    };
    assert!(seen.spans(None).is_empty() && seen.bare().is_empty());
}

#[test]
fn raw_scores_below_one_in_ten_count_as_zero() {
    assert_eq!(tags::score(0.0), 500);
    assert_eq!(tags::score(-2.3), 0);
    assert_eq!(tags::score(-2.1), 109);
}
