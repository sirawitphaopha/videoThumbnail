use super::*;
use crate::app::finish::Trouble;
use crate::app::finish::fail;
use crate::app::testkit::TempDir;
use crate::vencode::spec::EncodeResult;

/// จดลงรายการของไฟล์นั้นรายการล่าสุด ชื่อแบบวัดตรงกับที่ส่งหน้าจอ · วัดไม่ได้ไม่ทับของเดิม
#[test]
fn a_score_is_noted_on_its_own_entry() {
    let dir = TempDir::new("score-note");
    let file = dir.path().join("encodes.json");
    let entry = |id: &str, path: &str| Encoded {
        id: id.into(),
        path: path.into(),
        src: "D:\\หนัง\\ก.mkv".into(),
        result: EncodeResult {
            size: 5,
            ..EncodeResult::default()
        },
        ..Encoded::default()
    };
    history::change(&file, |all| {
        all.push(entry("1", "D:\\ออก\\ก.mkv"));
        all.push(entry("2", "D:\\ออก\\ข.mkv"));
        all.push(entry("3", "D:\\ออก\\ก.mkv"));
    })
    .unwrap();
    let spot = super::super::Spot {
        at: 1.0,
        value: 85.5,
    };
    let good = Score::of(ScoreKind::Ssimulacra2, &[spot], vec![]);
    assert!(note(&file, "d:/ออก/ก.mkv", &good));
    let kept = || -> Vec<Option<(String, f64)>> {
        let all = history::all(&file).unwrap();
        all.into_iter()
            .map(|e| e.score.map(|s| (s.kind, s.value)))
            .collect()
    };
    let want = [None, None, Some(("ssimulacra2".to_string(), 85.5))];
    assert_eq!(kept(), want);
    let bad = Score::refused(ScoreKind::Vmaf, "วัดไม่ได้");
    assert!(!note(&file, "D:\\ออก\\ก.mkv", &bad));
    assert!(!note(&file, "D:\\ออก\\ไม่มี.mkv", &good));
    assert_eq!(kept(), want);
}

#[test]
fn names_on_disk_match_the_screen() {
    use super::super::testkit::KINDS;
    for kind in KINDS {
        assert_eq!(serde_json::to_value(kind).unwrap(), kind.id());
    }
}

/// หยุดเองหน้าจอไม่ขึ้นว่าผิดพลาด ที่เหลือเป็นข้อความ
#[test]
fn stopping_is_not_a_failure() {
    let stopped = fault(stumbled(Miss::Stopped));
    let Fault::Replaced(problem) = stopped else {
        panic!("{stopped:?}");
    };
    assert_eq!(
        (problem.kind.as_str(), problem.title.as_str()),
        ("cancelled", "หยุดแล้ว")
    );
    let broken = fault(fail(Trouble::Tool, "วัดไม่สำเร็จ", vec!["ถอดภาพไม่ได้".into()]));
    let said = serde_json::to_value(&broken).unwrap();
    assert_eq!(said, "ถอดภาพไม่ได้");
}
