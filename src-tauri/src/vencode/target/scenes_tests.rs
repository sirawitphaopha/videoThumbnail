use super::*;
use crate::vencode::testkit::paper;

fn film(seconds: f64, fps: f64, first: f64) -> Film {
    let mut info = paper();
    info.duration = seconds;
    info.video.fps = fps;
    info.video.first = first;
    Film::new(info.into())
}

/// ฉากตรงขอบเฟรม ไม่ซ้อนกัน อยู่ในช่วง ยาวเท่ากัน และกระจายถึงทั้งหัวกับท้ายเรื่อง
fn check(film: &Film, cut: Option<[f64; 2]>, count: usize) {
    let [from, to] = cut.unwrap_or([film.first(), film.duration()]);
    let spans = spread(film, cut);
    let here = format!("{from} ถึง {to} {spans:?}");
    assert_eq!(spans.len(), count, "{here}");
    for span in &spans {
        for edge in [span.from, span.to] {
            let frames = (edge - film.first()) / film.beat();
            assert!(
                (frames - frames.round()).abs() < 0.001,
                "ไม่ตรงขอบเฟรม {here}"
            );
        }
        assert!(
            span.from >= from - 1e-3 && span.to <= to + 1e-3,
            "หลุดช่วง {here}"
        );
        assert!((span.to - span.from - LONG).abs() < film.beat(), "{here}");
    }
    assert!(
        spans.windows(2).all(|w| w[1].from >= w[0].to),
        "ซ้อนกัน {here}"
    );
    let part = (to - from) / count as f64;
    assert!(
        spans[0].from - from < part && to - spans[count - 1].to < part,
        "{here}"
    );
}

#[test]
fn scenes_cover_the_film_evenly() {
    for fps in [24.0, 24_000.0 / 1001.0, 25.0, 30_000.0 / 1001.0, 60.0] {
        for (seconds, count) in [
            (12.0, 6),
            (13.3, 6),
            (1500.0, 6),
            (3600.0, 10),
            (7200.0, 20),
            (20_000.0, 20),
        ] {
            check(&film(seconds, fps, 0.0), None, count);
            check(&film(seconds + 1.0, fps, 0.7), None, count);
        }
    }
}

/// ช่วงที่ตัดเริ่มกลางวินาทีและกลางเฟรม ฉากแรกต้องไม่ไปอยู่ก่อนช่วง
#[test]
fn a_cut_keeps_its_scenes_inside() {
    let film = film(5400.0, 24_000.0 / 1001.0, 0.0);
    check(&film, Some([8.4, 21.7]), 6);
    check(&film, Some([100.013, 3700.0]), 10);
    // ช่วงที่ตัดเลยท้ายเรื่อง
    let late = spread(&film, Some([5380.0, 9000.0]));
    assert!(late.iter().all(|s| s.to <= 5400.001), "{late:?}");
}

#[test]
fn a_short_film_is_tried_whole() {
    let film = film(8.0, 24.0, 0.0);
    assert!(tries_all(&film, None));
    assert_eq!(spread(&film, None), [Span { from: 0.0, to: 8.0 }]);
    let cut = Some([2.0, 5.5]);
    assert_eq!(spread(&film, cut), [Span { from: 2.0, to: 5.5 }]);
    // สั้นกว่าหนึ่งเฟรมก็ยังได้หนึ่งเฟรม
    let one = spread(&film, Some([3.0, 3.001]));
    assert!(
        (one[0].to - one[0].from - 1.0 / 24.0).abs() < 1e-6,
        "{one:?}"
    );
}
