use super::*;
use crate::app::testkit::TempDir;
use crate::filmtag::book::Kind;
use crate::filmtag::hint::kinds::Word;
use crate::filmtag::hint::spans::id_of;

fn span(name: &str, from: f64, to: f64) -> HintSpan {
    HintSpan {
        id: id_of(name, from),
        kind: Kind::Pose,
        name: name.into(),
        from,
        to,
        sure: 0.5,
        unsure: false,
    }
}

fn mark(kind: Word, at: f64) -> HintMark {
    HintMark {
        id: id_of(&format!("{kind:?}"), at),
        kind,
        at,
        text: "คำ".into(),
        heard: 1,
    }
}

fn note(key: &str, spans: Vec<HintSpan>, marks: Vec<HintMark>) -> Note {
    Note {
        key: key.into(),
        file: Place {
            movie: Some("m1".into()),
            path: format!("D:\\หนัง\\{key}.mkv"),
            size: 9,
            duration: 7200.0,
            ..Place::default()
        },
        spans,
        marks,
        ..Note::default()
    }
}

fn at(key: &str) -> Place {
    note(key, vec![], vec![]).file
}

fn gone(notes: &Notes, key: &str) -> Vec<String> {
    let mut gone = notes.open(key, &at(key)).hints.unwrap().gone;
    gone.sort();
    gone
}

#[test]
fn what_was_dismissed_stays_dismissed_in_a_new_look() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    assert_eq!(
        notes.open("k", &at("k")),
        HintsOpen {
            hints: None,
            broken: None
        }
    );
    let first = vec![
        span("Missionary", 100.0, 400.0),
        span("Doggy Style", 400.0, 460.0),
        span("Cowgirl", 1000.0, 1300.0),
    ];
    let marks = vec![mark(Word::In, 90.0), mark(Word::Out, 1200.0)];
    notes.save(note("k", first.clone(), marks)).unwrap();
    assert!(gone(&notes, "k").is_empty());
    let ids = [first[0].id.clone(), first[1].id.clone(), "in-900".into()];
    notes.settle("k", &ids, false).unwrap();
    assert_eq!(
        gone(&notes, "k"),
        ["doggy-style-4000", "in-900", "missionary-1000"]
    );
    let again = vec![
        // ขอบขยับ ยังเป็นอันเดิม
        span("Missionary", 120.0, 390.0),
        // ช่วงยาวที่คลุมของสั้นที่ทิ้งไว้ เป็นของใหม่
        span("Doggy Style", 390.0, 900.0),
        // ที่เดิมแต่คนละท่า
        span("Reverse Cowgirl", 100.0, 400.0),
        span("Cowgirl", 1000.0, 1300.0),
    ];
    notes
        .save(note(
            "k",
            again,
            vec![mark(Word::In, 90.0), mark(Word::In, 105.0)],
        ))
        .unwrap();
    assert_eq!(gone(&notes, "k"), ["in-900", "missionary-1200"]);
}

#[test]
fn pieces_of_a_dismissed_span_and_undo() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    notes
        .save(note("k", vec![span("Cowgirl", 0.0, 600.0)], vec![]))
        .unwrap();
    notes.settle("k", &["cowgirl-0".into()], false).unwrap();
    let halves = || vec![span("Cowgirl", 0.0, 290.0), span("Cowgirl", 300.0, 600.0)];
    notes.save(note("k", halves(), vec![])).unwrap();
    assert_eq!(gone(&notes, "k"), ["cowgirl-0", "cowgirl-3000"]);
    notes.settle("k", &["cowgirl-0".into()], true).unwrap();
    assert!(
        gone(&notes, "k").is_empty(),
        "เอากลับมาแล้วของที่มาจากอันเดียวกันกลับด้วย"
    );
    notes
        .settle("k", &["cowgirl-0".into(), "cowgirl-3000".into()], false)
        .unwrap();
    // สองชิ้นที่ทิ้งไว้รวมเป็นช่วงเดียว
    notes
        .save(note("k", vec![span("Cowgirl", 0.0, 600.0)], vec![]))
        .unwrap();
    assert_eq!(gone(&notes, "k"), ["cowgirl-0"]);
}

#[test]
fn an_unreadable_file_is_told_and_never_lost() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    let file = dir.path().join("k.json");
    std::fs::write(&file, "เสียทั้งไฟล์").unwrap();
    let opened = notes.open("k", &at("k"));
    assert!(opened.hints.is_none() && opened.broken.is_some());
    assert!(notes.settle("k", &["x".into()], false).is_err());
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "เสียทั้งไฟล์");
    // ให้ AI ดูใหม่ ของเดิมย้ายไปชื่ออื่น
    notes
        .save(note("k", vec![span("Cowgirl", 0.0, 60.0)], vec![]))
        .unwrap();
    assert!(notes.open("k", &at("k")).broken.is_none());
    let kept = std::fs::read_dir(dir.path())
        .unwrap()
        .flatten()
        .filter(|e| {
            e.file_name().to_string_lossy().contains("broken-")
                && std::fs::read_to_string(e.path()).unwrap() == "เสียทั้งไฟล์"
        });
    assert_eq!(kept.count(), 1);
}

#[test]
fn a_spoiled_main_file_falls_back_and_keeps_the_good_backup() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    let spans = vec![span("Cowgirl", 0.0, 60.0)];
    notes.save(note("k", spans.clone(), vec![])).unwrap();
    notes.settle("k", &["cowgirl-0".into()], false).unwrap();
    notes.settle("k", &["cowgirl-0".into()], false).unwrap();
    std::fs::write(dir.path().join("k.json"), "เสีย").unwrap();
    assert_eq!(gone(&notes, "k"), ["cowgirl-0"]);
    notes.save(note("k", spans, vec![])).unwrap();
    let backup = std::fs::read(dir.path().join("k.json.bak")).unwrap();
    assert!(serde_json::from_slice::<Note>(&backup).is_ok());
}

#[test]
fn hints_follow_a_moved_film() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    notes
        .save(note("k1", vec![span("Cowgirl", 0.0, 60.0)], vec![]))
        .unwrap();
    notes.save(note("k2", vec![], vec![])).unwrap();
    let pairs = [("d:\\หนัง\\K1.mkv".to_string(), "E:\\ใหม่.mkv".to_string())];
    let key_of = |_: &Place, _: &str| Ok("k9".to_string());
    // Windows ไม่แยกตัวใหญ่ตัวเล็ก
    assert!(notes.moved(&pairs, &key_of).unwrap());
    let moved = notes.read("k9").unwrap().unwrap();
    assert_eq!(
        (moved.file.path.as_str(), moved.spans.len()),
        ("E:\\ใหม่.mkv", 1)
    );
    assert!(moved.file.movie.is_some_and(|id| id != "m1"));
    assert!(notes.read("k1").unwrap().is_none());
    // ปลายทางมีผลอยู่แล้ว ไม่ทับ
    let pairs = [("E:\\ใหม่.mkv".to_string(), "D:\\หนัง\\k2.mkv".to_string())];
    let onto = |_: &Place, _: &str| Ok("k2".to_string());
    assert!(!notes.moved(&pairs, &onto).unwrap());
    assert!(notes.read("k9").unwrap().is_some());
}

#[test]
fn thinks_from_what_the_models_said() {
    let mut note = note("k", vec![], vec![]);
    note.file.duration = 300.0;
    note.think(&[]);
    assert_eq!((note.set, note.bare.clone()), (HintSet::default(), None));
    let mut shot = Shot::default();
    shot[0] = 900;
    shot[9] = 900;
    note.raw.look = Some(Looked::new("ม", 5, vec![shot; 60]));
    note.think(&[]);
    assert!(!note.spans[0].unsure && note.marks.is_empty());
    assert_eq!(note.bare, Some(vec![(0.0, 300.0)]));
    let mut texts = vec![String::new(); 20];
    texts[10] = "入れて".into();
    note.raw.hear = vec![Heard {
        model: "ก".into(),
        every: 15.0,
        texts,
    }];
    note.think(&[]);
    assert!(note.spans[0].unsure, "คำว่าใส่ห่างจากต้นท่าเกิน");
    assert_eq!(
        note.set,
        HintSet {
            look: Some(5),
            hear: Some(Hear::One),
            sounds: false
        }
    );
}

/// ไฟล์อื่นที่ได้คีย์เดียวกันไม่เห็นผลของเรื่องนี้ (BUGS ข้อ 1526)
#[test]
fn another_film_with_the_same_key_sees_nothing() {
    let dir = TempDir::new("hint-notes");
    let notes = Notes::new(dir.path().into());
    notes
        .save(note("k", vec![span("Cowgirl", 0.0, 60.0)], vec![]))
        .unwrap();
    let other = Place {
        path: "E:\\อื่น.mkv".into(),
        size: 77,
        duration: 3000.0,
        ..Place::default()
    };
    assert!(notes.open("k", &other).hints.is_none());
    assert!(notes.open("k", &at("k")).hints.is_some());
}

/// ไฟล์ที่ขาดครึ่ง AI ดูได้ครึ่งเรื่อง หน้าจอต้องรู้ว่าถึงไหน · จบก่อนนิดเดียวไม่นับ (BUGS ข้อ 1526)
#[test]
fn a_half_watched_film_says_where_it_stopped() {
    let dir = TempDir::new("hint-cut");
    let notes = Notes::new(dir.path().into());
    let mut half = note("ครึ่ง", vec![], vec![]);
    half.raw.look = Some(Looked::new("m", 10, vec![Shot::default(); 360]));
    half.raw.hear = vec![Heard {
        model: "h".into(),
        every: 15.0,
        texts: vec![String::new(); 480],
    }];
    notes.save(half.clone()).unwrap();
    let cut = |key: &str| notes.open(key, &at(key)).hints.unwrap().cut;
    assert_eq!(cut("ครึ่ง"), Some((3600.0, 7200.0)));
    half.key = "ครบ".into();
    half.file = at("ครบ");
    half.raw.look = Some(Looked::new("m", 10, vec![Shot::default(); 718]));
    notes.save(half).unwrap();
    assert_eq!(cut("ครบ"), None);
    assert_eq!(Raw::default().cut(7200.0), None, "ยังไม่ได้ทำอะไรไม่ใช่ทำไม่จบ");
}

/// ย้ายทั้งคลัง ไฟล์ผลเดียวที่อ่านไม่ได้ต้องไม่ทำให้เรื่องที่เหลือค้าง ย้ายสองต่อก็ตามไปถึงปลายทาง (BUGS ข้อ 1526)
#[test]
fn one_broken_result_does_not_hold_the_others_back() {
    let dir = TempDir::new("hint-many");
    let notes = Notes::new(dir.path().into());
    for key in ["ก", "ข", "ค"] {
        notes.save(note(key, vec![], vec![])).unwrap();
    }
    let from = |key: &str| format!("D:\\หนัง\\{key}.mkv");
    let to = |key: &str| format!("E:\\ใหม่\\{key}.mkv");
    let refuse = |place: &Place, _: &str| match place.path.contains("ข") {
        true => Err("อ่านแท็กไม่ได้".to_string()),
        false => Ok(place.path.replace(['\\', ':', '.'], "-")),
    };
    std::fs::write(dir.path().join("เสีย.json"), "{ เสีย").unwrap();
    let pairs = vec![
        (from("ข"), to("ข")),
        (from("ก"), "D:\\พัก.mkv".into()),
        ("D:\\พัก.mkv".into(), to("ก")),
        (from("ค"), to("ค")),
    ];
    assert!(notes.moved(&pairs, &refuse).unwrap());
    let homes = notes.homes();
    assert!(homes.contains_key(&scene::key(&to("ก"))), "{homes:?}");
    assert!(homes.contains_key(&scene::key(&to("ค"))));
    assert!(
        homes.contains_key(&scene::key(&from("ข"))),
        "ตามไม่ได้ต้องอยู่ที่เดิม"
    );
}
