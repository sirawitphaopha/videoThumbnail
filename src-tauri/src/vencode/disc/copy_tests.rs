use std::sync::atomic::{AtomicU32, Ordering};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::disc::find::find;
use crate::vencode::disc::testkit::bluray;
use crate::vencode::testkit::{listing, read};

fn take(
    place: &Place,
    dir: &Path,
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<PathBuf, ApplyProblem> {
    let tools = tools();
    let work = TempDir::new("disc-work");
    let told = AtomicU32::new(0);
    let emit = |s: Step| {
        told.fetch_max(s.pct as u32, Ordering::SeqCst);
    };
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop,
        emit: &emit,
    };
    let pick = Pick {
        id: 800,
        seconds: 70.0,
        dir,
        name: "หนัง",
    };
    let made = copy(&cx, place, &pick);
    assert!(made.is_err() || told.into_inner() > 0, "ต้องบอกความคืบหน้า");
    made
}

/// สองคลิปต่อกันครบทุกเฟรม ภาษากับบทมาด้วย · ทำซ้ำไม่ทับของเดิม
#[test]
fn the_film_comes_out_whole() {
    let dir = TempDir::new("disc-copy");
    let place = find(&bluray(&dir)).unwrap();
    let out = TempDir::new("disc-out");
    for name in ["หนัง.mkv", "หนัง (2).mkv"] {
        let made = take(&place, out.path(), &|| false).unwrap();
        assert_eq!(made.file_name().unwrap().to_string_lossy(), name);
        let info = read(&made.to_string_lossy());
        let langs: Vec<&str> = info.audio.iter().map(|a| a.tag.lang.as_str()).collect();
        assert_eq!((langs, info.chapters), (vec!["eng", "jpn"], 2));
        let frames = crate::vencode::testkit::frames_in(&made).unwrap();
        assert!((1676..=1680).contains(&frames), "{frames}");
    }
}

#[test]
fn stopping_leaves_nothing() {
    let dir = TempDir::new("disc-stop");
    let place = find(&bluray(&dir)).unwrap();
    let out = TempDir::new("disc-stop-out");
    let p = take(&place, out.path(), &|| true).unwrap_err();
    assert_eq!(p.kind, "cancelled", "{p:?}");
    assert!(listing(out.path()).is_empty(), "{:?}", listing(out.path()));
}

/// คลิปที่สองหายไปจากแผ่น ได้หนังไม่ครบ ต้องไม่บอกว่าสำเร็จ
#[test]
fn a_disc_with_a_missing_clip_is_not_called_done() {
    let dir = TempDir::new("disc-hole");
    let place = find(&bluray(&dir)).unwrap();
    std::fs::remove_file(place.root.join("BDMV/STREAM/00002.m2ts")).unwrap();
    let out = TempDir::new("disc-hole-out");
    assert!(take(&place, out.path(), &|| false).is_err());
    assert!(listing(out.path()).is_empty());
}
