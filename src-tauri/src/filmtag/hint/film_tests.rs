use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::filmtag::hint::kinds::Hear;

fn film(size: u64) -> Film {
    Film {
        key: "k".into(),
        place: Place {
            path: "D:\\ไม่มีไฟล์.mkv".into(),
            size,
            duration: 300.0,
            ..Place::default()
        },
    }
}

fn looked(every: u32) -> Note {
    let version = ModelId::Joytag.model().version;
    let mut shot = super::super::tags::Shot::default();
    shot[5] = 900;
    let shots = vec![shot; 300 / every as usize];
    Note {
        key: "k".into(),
        file: film(9).place,
        raw: Raw {
            look: Some(Looked::new(version, every, shots)),
            ..Raw::default()
        },
        ..Note::default()
    }
}

const LOOK: HintSet = HintSet {
    look: Some(10),
    hear: None,
    sounds: false,
};

/// รันโดยไม่มีโมเดลในเครื่อง งานที่ต้องใช้โมเดลจึงล้มพร้อมเหตุผล
fn run(dir: &TempDir, film: &Film, set: HintSet) -> Result<(), Miss> {
    Kit {
        tools: &tools(),
        models: &Models::new(dir.path().join("t"), dir.path().join("m")),
        notes: &Notes::new(dir.path().join("ai")),
        pace: &Pace::open(&dir.path().join("pace.json"), true),
        work: &dir.path().join("work"),
        over: &|| false,
        cuts: &|| Ok(vec![151.0]),
        tell: &|_| {},
        saved: &|| {},
    }
    .run(film, set)
}

#[test]
fn a_finer_look_of_the_same_file_is_used_again() {
    let dir = TempDir::new("hint-film");
    let notes = Notes::new(dir.path().join("ai"));
    notes.save(looked(5)).unwrap();
    run(&dir, &film(9), LOOK).unwrap();
    let note = notes.read("k").unwrap().unwrap();
    // คิดใหม่จากคะแนนเดิม แบ่งตามเส้นซีน และบอกตามจริงว่าดูทุกห้าวินาที
    assert_eq!(
        note.spans
            .iter()
            .map(|s| (s.from, s.to))
            .collect::<Vec<_>>(),
        [(0.0, 151.0), (151.0, 300.0)]
    );
    assert_eq!(note.set.look, Some(5));
}

#[test]
fn another_file_or_a_coarser_look_needs_the_model() {
    let dir = TempDir::new("hint-film");
    let notes = Notes::new(dir.path().join("ai"));
    notes.save(looked(10)).unwrap();
    let missing =
        |done: Result<(), Miss>| matches!(done, Err(Miss::Broken(why)) if why.contains("JoyTag"));
    assert!(missing(run(&dir, &film(10), LOOK)), "ไฟล์อื่นที่คีย์เดียวกัน");
    let finer = HintSet {
        look: Some(5),
        ..LOOK
    };
    assert!(missing(run(&dir, &film(9), finer)));
    // ล้มแล้วผลเดิมยังอยู่
    assert!(notes.read("k").unwrap().unwrap().raw.look.is_some());
}

#[test]
fn a_missing_ear_is_told_before_any_work() {
    let dir = TempDir::new("hint-film");
    let set = HintSet {
        hear: Some(Hear::One),
        ..LOOK
    };
    Notes::new(dir.path().join("ai")).save(looked(5)).unwrap();
    let done = run(&dir, &film(9), set);
    assert!(matches!(done, Err(Miss::Broken(why)) if why.contains("anime-whisper")));
    assert!(!dir.path().join("work").exists());
}

#[test]
fn progress_covers_the_whole_order() {
    let plan = Plan(vec![(Task::Look, 100, 1.0), (Task::Anime, 50, 4.0)]);
    let at = |now, done, rate| plan.progress(now, done, rate).unwrap();
    assert_eq!(
        at(0, 0, 1.0),
        Progress {
            step: HintStep::Look,
            share: 0.0,
            left: 300.0
        }
    );
    // เร็วกว่าที่คาดสองเท่า เวลาที่เหลือลดเฉพาะขั้นนี้
    assert_eq!(at(0, 50, 0.5).left, 225.0);
    assert!((at(1, 25, 4.0).share - 200.0 / 300.0).abs() < 1e-9);
    assert_eq!(
        at(1, 60, 4.0),
        Progress {
            step: HintStep::Hear,
            share: 1.0,
            left: 0.0
        }
    );
    assert!(plan.progress(2, 0, 1.0).is_none());
}

/// ผลที่ไปไม่ถึงท้ายเรื่อง กดดูใหม่ต้องเริ่มดูจริง ไม่ใช่ใช้ผลเดิม (BUGS ข้อ 1526)
#[test]
fn a_half_result_is_not_used_again() {
    let dir = TempDir::new("hint-half");
    let notes = Notes::new(dir.path().join("ai"));
    let mut half = looked(5);
    if let Some(look) = &mut half.raw.look {
        look.shots.truncate(20);
    }
    notes.save(half).unwrap();
    let Err(Miss::Broken(_)) = run(&dir, &film(9), LOOK) else {
        panic!("ไม่มีโมเดลในเครื่อง ถ้าเริ่มดูจริงต้องล้มเพราะขาดโมเดล");
    };
}
