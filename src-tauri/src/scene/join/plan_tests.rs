use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{WITH_B, numbered, span};

fn shot(id: &str, film: &Path, from: f64, to: f64) -> Shot {
    Shot {
        id: id.into(),
        film: film.to_string_lossy().into(),
        here: true,
        span: span(from, to),
    }
}

fn told(plan: &JoinPlan) -> Vec<(&str, &str)> {
    plan.why
        .iter()
        .map(|w| (w.id.as_str(), w.text.as_str()))
        .collect()
}

const X265: &str = "-c:v libx265 -x265-params keyint=24:min-keyint=24:scenecut=0:open-gop=1:bframes=4:b-adapt=0:qp=4:log-level=error";

#[test]
fn counts_what_will_really_be_in_the_file() {
    let room = TempDir::new("scene-plan");
    let film = numbered(room.path(), "a.mkv", "", "-c:v libx264 -qp 0 -g 24 -bf 0");
    // เฟรม 24 ถึง 35 กับ 30 ถึง 47 ซึ่งต้องเริ่มที่ 24
    let shots = [shot("a", &film, 1.0, 1.5), shot("b", &film, 1.25, 2.0)];
    let plan = plan(&tools(), &shots);
    assert_eq!((plan.ok, plan.frames), (true, 12 + 24), "{plan:?}");
    assert!((plan.seconds - 1.5).abs() < 0.01, "{plan:?}");
}

/// ทุกฉากทุกข้อ ไม่ใช่ฉากแรกที่เจอ
#[test]
fn every_scene_that_cannot_join_says_why() {
    let room = TempDir::new("scene-why");
    let film = numbered(room.path(), "a.mkv", "", WITH_B);
    let small = numbered(room.path(), "b.mkv", ",scale=64:48,setsar=1", WITH_B);
    let lost = room.path().join("หาย.mkv");
    let shots = [
        shot("a", &film, 1.0, 2.0),
        shot("b", &small, 1.0, 2.0),
        shot("c", &lost, 1.0, 2.0),
        shot("d", &small, 0.0, 1.0),
    ];
    let plan = plan(&tools(), &shots);
    assert!(!plan.ok);
    let size = "ขนาดภาพเป็น 64 × 48 ฉากแรกเป็น 96 × 64";
    assert_eq!(
        told(&plan),
        [("b", size), ("c", "หาไฟล์หนังไม่เจอ หาย.mkv"), ("d", size)]
    );
    assert!(plan.frames >= 24 * 4);
}

/// คีย์เฟรมกลางไฟล์แบบ open-gop ต่อท้ายฉากอื่นไม่ได้ แต่เป็นฉากแรกได้ และคีย์เฟรมแรกของเรื่องต่อได้
#[test]
fn an_open_group_can_only_come_first() {
    let room = TempDir::new("scene-open");
    let bluray = format!("{WITH_B} -x264-params open-gop=1:min-keyint=1:scenecut=0");
    for (name, codec) in [("x265.mkv", X265), ("x264.mkv", &bluray)] {
        let film = numbered(room.path(), name, "", codec);
        let middle = || shot("กลาง", &film, 1.0, 2.0);
        let start = || shot("ต้น", &film, 0.0, 1.0);
        assert!(plan(&tools(), &[middle(), start()]).ok, "{name}");
        let plan = plan(&tools(), &[start(), middle()]);
        assert_eq!(told(&plan), [("กลาง", OPEN)], "{name}");
    }
}
