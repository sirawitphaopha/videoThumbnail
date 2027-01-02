use super::*;
use crate::app::finish::Trouble;
use crate::app::testkit::TempDir;
use crate::vencode::dynamic::testkit::{Sample, film};
use crate::vencode::exe::testkit::around;

fn level(at: f64, max: f64, avg: f64, cut: bool) -> FrameLight {
    FrameLight {
        at,
        max,
        avg,
        min: Some(0.1),
        cut,
    }
}

#[test]
fn frames_of_one_scene_become_one_point() {
    let frames = [
        level(0.0, 100.0, 10.0, true),
        level(1.0, 300.0, 30.0, false),
        level(2.0, 900.0, 50.0, true),
        level(3.0, 800.0, 70.0, false),
    ];
    let c = curve("dv", &frames, 4.0).unwrap();
    assert_eq!((c.scenes, c.points.len()), (2, 2));
    assert_eq!((c.points[0].max, c.points[0].avg), (300.0, 20.0));
    assert_eq!((c.points[1].at, c.points[1].avg), (2.0, 60.0));
    assert_eq!((c.peak, c.peak_at, c.average), (900.0, 2.0, 40.0));
    assert!(curve("dv", &[], 4.0).is_none());
}

/// บางเรื่องจดใหม่ทุกเฟรม กราฟต้องไม่บวมตามจำนวนเฟรม และจุดสว่างสุดต้องไม่หาย
#[test]
fn a_scene_per_frame_is_folded_by_time() {
    let mut frames: Vec<FrameLight> = (0..20_000)
        .map(|i| level(f64::from(i) / 24.0, 100.0, 50.0, true))
        .collect();
    frames[7777].max = 4000.0;
    let c = curve("dv", &frames, 20_000.0 / 24.0).unwrap();
    assert_eq!(c.scenes, 20_000);
    assert!(c.points.len() <= 1501, "{}", c.points.len());
    assert_eq!(c.peak, 4000.0);
    assert!((c.peak_at - 7777.0 / 24.0).abs() < 1.0);
}

#[test]
fn a_real_file_gives_both_curves() {
    let dir = TempDir::new("venc-light");
    let path = film(dir.path(), "ต้น", Sample::default());
    let src = crate::vencode::testkit::read(&path.to_string_lossy());
    let light = around(&|| false, |cx| read(&src, cx)).unwrap();
    let kinds: Vec<_> = light.curves.iter().map(|c| (c.kind, c.scenes)).collect();
    assert_eq!(kinds, [("dv", 4), ("plus", 4)], "ฉากละ 12 เฟรม 48 เฟรม");
    let plus = &light.curves[1];
    assert_eq!(
        plus.points[3].max, 650.0,
        "2000 บวก 1500 สามครั้ง หน่วยหนึ่งในสิบ nit"
    );
    assert!(
        (plus.points[0].avg - 10.55).abs() < 1e-6,
        "{:?}",
        plus.points[0]
    );
    let dv = &light.curves[0];
    assert!(dv.points.windows(2).all(|p| p[0].max < p[1].max), "{dv:?}");
    assert!((dv.points[1].at - 0.5).abs() < 0.01);
    let stopped = around(&|| true, |cx| read(&src, cx)).unwrap_err();
    assert_eq!(stopped.kind, Trouble::Cancelled);
}

#[test]
fn an_ordinary_movie_has_no_curve() {
    let src = crate::vencode::testkit::paper();
    let light = around(&|| false, |cx| read(&src, cx)).unwrap();
    assert!(light.curves.is_empty() && light.seconds == 100.0);
}
