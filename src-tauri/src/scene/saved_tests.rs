use serde_json::{Value, json};

use super::*;
use crate::scene::testkit::span;

fn check(from: f64, to: f64, frames: [f64; 2]) -> Result<Span, String> {
    Span::check(Some(from), Some(to), frames.map(Some), 100.0)
}

#[test]
fn a_good_range_is_kept_as_sent() {
    let made = check(83.041, 95.095, [1991.0, 2279.0]).unwrap();
    assert_eq!(
        (made.from, made.to, made.frames),
        (83.041, 95.095, [1991, 2279])
    );
    // ฉากเฟรมเดียว
    assert_eq!(check(1.0, 1.042, [24.0, 24.0]).unwrap().frames, [24, 24]);
}

#[test]
fn a_bad_range_says_why() {
    let why = |r: Result<Span, String>| r.unwrap_err();
    let frames = [Some(0.0), Some(1.0)];
    // NaN กับ Infinity ของหน้าจอมาถึงเป็น null
    for (from, to) in [
        (None, Some(2.0)),
        (Some(1.0), None),
        (Some(f64::NAN), Some(2.0)),
    ] {
        let made = Span::check(from, to, frames, 100.0);
        assert_eq!(why(made), "เวลาของฉากไม่ถูกต้อง");
    }
    assert_eq!(why(check(-0.5, 2.0, [0.0, 1.0])), "ฉากอยู่นอกช่วงของเรื่อง");
    assert_eq!(why(check(99.0, 101.5, [0.0, 1.0])), "ฉากอยู่นอกช่วงของเรื่อง");
    assert_eq!(why(check(5.0, 5.0, [0.0, 1.0])), "จุดจบต้องอยู่หลังจุดเริ่ม");
    assert_eq!(why(check(5.0, 4.0, [0.0, 1.0])), "จุดจบต้องอยู่หลังจุดเริ่ม");
    for frames in [[2.0, 1.0], [-1.0, 1.0], [0.5, 1.0], [0.0, 1e12]] {
        assert_eq!(
            why(check(1.0, 2.0, frames)),
            "เลขเฟรมของฉากไม่ถูกต้อง",
            "{frames:?}"
        );
    }
    let unknown = Span::check(Some(1.0), Some(2.0), [Some(1.0), None], 100.0);
    assert_eq!(why(unknown), "เลขเฟรมของฉากไม่ถูกต้อง");
}

#[test]
fn the_last_frame_may_end_just_past_the_length_the_file_tells() {
    assert!(check(99.0, 100.04, [2376.0, 2399.0]).is_ok());
    // ยังไม่รู้ความยาว ไม่ปฏิเสธ
    assert!(Span::check(Some(500.0), Some(501.0), [Some(1.0), Some(2.0)], 0.0).is_ok());
}

#[test]
fn the_same_range_after_a_remux_is_still_the_same() {
    let a = span(10.0, 12.0);
    let nudge = |by: f64| Span {
        from: a.from + by,
        ..a
    };
    assert!(a.same_as(&nudge(0.001)));
    assert!(!a.same_as(&nudge(0.04)));
    assert!(!a.same_as(&Span {
        frames: [240, 288],
        ..a
    }));
}

#[test]
fn words_lose_spaces_and_repeats() {
    let list = ["  ทะเล ", "ทะเล", "กลาง  คืน", "", "   ", "Night", "night"].map(String::from);
    assert_eq!(words(&list, tidy), ["ทะเล", "กลาง คืน", "Night"]);
    let poses = ["Cowgirl / Anal", "Cowgirl/Anal/", "/", "Cowgirl"].map(String::from);
    assert_eq!(words(&poses, tidy_pose), ["Cowgirl/Anal", "Cowgirl"]);
}

fn from_the_future() -> Value {
    json!({
        "id": "s1", "made": 5, "movie": "m1", "adult": true, "title": "ดาวเหนือ",
        "file": { "path": "D:\\a.mkv", "size": 9, "duration": 100.0, "edition": "Director's Cut" },
        "from": 1.5, "to": 2.5, "frames": [36, 59],
        "name": "เปิดเรื่อง", "note": "", "tags": ["ทะเล"], "poses": [], "liked": true,
        "cover": { "at": 2.0, "path": "s1-2000.jpg", "auto": false, "focus": [0.5, 0.2] },
        "sound": { "loud": [1, 2] }, "seen": 4
    })
}

#[test]
fn fields_of_a_newer_version_survive() {
    let scene: Scene = serde_json::from_value(from_the_future()).unwrap();
    assert_eq!(scene.span.frames, [36, 59]);
    assert_eq!(scene.rest.len(), 2);
    assert_eq!(serde_json::to_value(&scene).unwrap(), from_the_future());
}

#[test]
fn the_page_gets_flat_fields_and_can_send_them_back() {
    let scene: Scene = serde_json::from_value(from_the_future()).unwrap();
    let shown = SavedScene {
        scene,
        here: true,
        known: None,
        unsure: vec![],
        flaw: None,
    };
    let sent = serde_json::to_value(&shown).unwrap();
    let mut want = from_the_future();
    want["here"] = json!(true);
    want["unsure"] = json!([]);
    want["flaw"] = json!(null);
    want["known"] = json!(null);
    assert_eq!(sent, want);
    assert_eq!(serde_json::from_value::<SavedScene>(sent).unwrap(), shown);
}

#[test]
fn a_file_from_before_poses_opens() {
    let mut old = from_the_future();
    old.as_object_mut().unwrap().remove("poses");
    let scene: Scene = serde_json::from_value(old).unwrap();
    assert!(scene.poses.is_empty());
}
