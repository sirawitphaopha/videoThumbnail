use super::*;
use crate::compare::score::ScoreKind;
use crate::vencode::testkit::paper;

/// หนังที่ถอดแล้วสีเพี้ยน บอกก่อนลองฉากแรก ไม่เลือกค่าจากคะแนนที่ไม่มีความหมาย (AUDIT encode ข้อ 45)
#[test]
fn a_film_with_odd_colors_is_refused_before_the_first_try() {
    let mut job = EncodeJob::default();
    job.spec.video.encoder = "x265".into();
    job.spec.video.rate.mode = "score".into();
    job.spec.video.rate.score = Some(ScoreAim {
        kind: ScoreKind::Ssimulacra2,
        value: 85.0,
    });
    for (dv, refused) in [("", false), ("8.1", false), ("5.0", true), ("10.0", true)] {
        let mut src = paper();
        src.video.dv = dv.into();
        let why = refuse(&job, &src).err().map_or(vec![], |p| p.detail);
        let told = why.iter().any(|w| w.contains("ยังวัดคะแนนไม่ได้"));
        assert_eq!(told, refused, "{dv} {why:?}");
    }
}
