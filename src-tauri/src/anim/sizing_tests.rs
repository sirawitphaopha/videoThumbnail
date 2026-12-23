use super::super::spec::AnimSpec;
use super::super::testkit::paper;
use super::*;
use crate::vencode::picture::{Borders, PictureFilters};
use crate::vencode::spec::{EncodeJob, EncodeSpec, VideoSpec};

fn job(spec: &AnimSpec, src: &SourceInfo) -> EncodeJob {
    let chroma = if spec.kind == Kind::Avif {
        "420"
    } else {
        "444"
    };
    let encoder = if spec.kind == Kind::Avif {
        "svt-av1"
    } else {
        "x264"
    };
    EncodeJob {
        src: src.path.clone(),
        spec: EncodeSpec {
            video: VideoSpec {
                encoder: encoder.into(),
                bits: 8,
                chroma: chroma.into(),
                ..VideoSpec::default()
            },
            picture: spec.picture.clone(),
            ..EncodeSpec::default()
        },
        crop: spec.crop,
        ..EncodeJob::default()
    }
}

fn fitted(spec: &AnimSpec, src: &SourceInfo) -> (Size, Option<String>) {
    fit(&mut job(spec, src), spec, src).unwrap()
}

fn wide(kind: Kind, width: u32) -> AnimSpec {
    AnimSpec {
        kind,
        width,
        ..AnimSpec::default()
    }
}

/// กว้างตรงที่ตั้งทุกเลข ทุกสัดส่วน ไม่ใช่แค่เลขสวย
#[test]
fn every_width_is_exact() {
    for (w, h) in [
        (1920, 1080),
        (1920, 804),
        (1920, 800),
        (1080, 1920),
        (1440, 1080),
        (3840, 1600),
    ] {
        let src = paper(w, h, 24.0);
        for width in (16..=w.min(1000)).chain([w - 3, w - 2, w - 1, w]) {
            for kind in [Kind::Gif, Kind::Webp, Kind::Avif] {
                let (size, _) = fitted(&wide(kind, width), &src);
                let want = if kind.needs_even() {
                    width - width % 2
                } else {
                    width
                };
                assert_eq!(size.w, want, "{w}x{h} {kind:?} {width}");
                let high = f64::from(want) * f64::from(h) / f64::from(w);
                assert!(
                    (f64::from(size.h) - high).abs() <= 3.0,
                    "{w}x{h} {width} สูง {}",
                    size.h
                );
                assert!(!kind.needs_even() || size.h % 2 == 0, "{size:?}");
            }
        }
    }
}

/// 🔴 กว้างเท่าหนัง ไม่มีตัวกรองไหนแตะขนาด
#[test]
fn full_width_leaves_the_picture_alone() {
    let src = paper(1920, 1080, 24.0);
    for asked in [1920, 4000] {
        let spec = wide(Kind::Gif, asked);
        let mut job = job(&spec, &src);
        assert_eq!(
            fit(&mut job, &spec, &src),
            Ok((Size { w: 1920, h: 1080 }, None))
        );
        assert_eq!(job.spec.picture.short, 0);
    }
}

/// ย่อครั้งเดียว ส่วนเกินตัดทิ้ง ไม่ย่อซ้ำจนเบลอ
#[test]
fn never_scales_twice() {
    let src = paper(1920, 804, 24.0);
    for width in 100..700 {
        let (_, step) = fitted(&wide(Kind::Gif, width), &src);
        assert!(step.is_none_or(|s| s.starts_with("crop=")), "{width}");
    }
}

#[test]
fn enlarges_only_when_asked() {
    let src = paper(640, 360, 24.0);
    let mut spec = wide(Kind::Webp, 1280);
    assert_eq!(fitted(&spec, &src).0, Size { w: 640, h: 360 });
    spec.picture.filters = PictureFilters {
        enlarge: true,
        ..PictureFilters::default()
    };
    assert_eq!(fitted(&spec, &src).0, Size { w: 1280, h: 720 });
}

/// จุดภาพไม่เป็นจัตุรัส ภาพต้องไม่บี้ ไฟล์ภาพเคลื่อนไหวไม่มีที่จดสัดส่วนของจุด
#[test]
fn dvd_dots_become_square() {
    let mut src = (*paper(720, 480, 24.0)).clone();
    src.video.sar = "32:27".into();
    let (size, step) = fitted(&wide(Kind::Gif, 853), &src);
    assert_eq!(size, Size { w: 853, h: 480 });
    assert!(step.unwrap().contains("setsar=1"));
    let (size, _) = fitted(&wide(Kind::Gif, 640), &src);
    assert_eq!(size, Size { w: 640, h: 360 });
}

/// ขอบที่ตัด หมุน และขอบที่เติม อยู่ในความกว้างที่ตั้งแล้ว
#[test]
fn trims_turns_and_borders_count() {
    let src = paper(1920, 1080, 24.0);
    let mut spec = wide(Kind::Gif, 480);
    spec.crop = Some(Borders {
        left: 240,
        right: 240,
        ..Borders::default()
    });
    assert_eq!(fitted(&spec, &src).0, Size { w: 480, h: 360 });
    spec.crop = None;
    spec.picture.filters.rotate = 90;
    assert_eq!(fitted(&spec, &src).0, Size { w: 480, h: 854 });
    spec.picture.filters.rotate = 0;
    spec.picture.filters.pad = Borders {
        left: 20,
        right: 20,
        ..Borders::default()
    };
    let (size, _) = fitted(&spec, &src);
    assert_eq!(size.w, 480);
    assert!((246..=248).contains(&size.h), "{size:?}");
    spec.picture.aspect = "1:1".into();
    spec.picture.filters.pad = Borders::default();
    assert_eq!(fitted(&spec, &src).0, Size { w: 480, h: 480 });
}

#[test]
fn smaller_copies_keep_the_shape() {
    let size = Size { w: 640, h: 360 };
    assert_eq!(size.at_width(640, Kind::Gif), size);
    assert_eq!(size.at_width(321, Kind::Gif), Size { w: 321, h: 181 });
    assert_eq!(size.at_width(322, Kind::Webp), Size { w: 322, h: 182 });
}
