use proptest::prelude::*;

use super::*;

/// หนัง 24 เฟรมต่อวินาที เฟรมหลักทุกสิบวินาที
fn film(frames: usize) -> Film {
    Film {
        times: (0..frames).map(|n| n as f64 / 24.0).collect(),
        keys: (0..frames).step_by(240).collect(),
        fps: 24.0,
    }
}

#[test]
fn a_cut_goes_to_the_nearest_scene_then_a_key_frame_then_the_spot() {
    let film = film(24 * 600);
    assert_eq!(
        film.settle(183.0, &[177.0, 186.5, 190.0], 30.0),
        Some(186 * 24 + 12)
    );
    assert_eq!(
        film.settle(183.0, &[], 30.0),
        Some(180 * 24),
        "เฟรมหลักที่ใกล้สุด"
    );
    let bare = Film {
        keys: vec![0],
        ..film
    };
    assert_eq!(bare.settle(183.0, &[], 30.0), Some(183 * 24));
}

/// ตัดตรงที่เฟรมขาดแล้วเวลาที่หายไปไม่อยู่ในท่อนไหน เสียงหลังจากนั้นเลื่อน
#[test]
fn a_gap_in_the_film_is_never_a_cut() {
    let mut film = film(24 * 600);
    for t in &mut film.times[4320..] {
        *t += 0.5;
    }
    let cut = film.settle(180.5, &[180.5], 30.0).unwrap();
    assert_ne!(cut, 4320);
    assert!(film.smooth(cut) && !film.smooth(4320) && !film.smooth(0));
}

#[test]
fn a_film_that_does_not_fit_its_rate_is_refused() {
    assert!(film(1000).steady().is_ok());
    let fields = Film {
        times: (0..2000).map(|n| f64::from(n) / 48.0).collect(),
        ..film(1)
    };
    assert!(fields.steady().is_err(), "เก็บทีละครึ่งภาพ");
    let mut jump = film(1000);
    for t in &mut jump.times[500..] {
        *t += 60.0;
    }
    assert!(jump.steady().is_err(), "เวลากระโดด");
    assert!(film(1).steady().is_err() && film(0).steady().is_err());
}

/// เฟรมที่เอาต้องเป็นชุดเดียวกับที่ทำรวดเดียวได้
#[test]
fn only_the_frames_of_the_job_are_taken() {
    let mut src = crate::vencode::testkit::paper();
    let times: Vec<f64> = (0..240).map(|n| f64::from(n) / 24.0).collect();
    let keys = [0, 100, 200];
    let whole = Film::of(&times, &keys, &src, None);
    assert_eq!((whole.times.len(), whole.keys), (240, vec![0, 100, 200]));
    let part = Film::of(&times, &keys, &src, Some([2.0, 8.5]));
    assert_eq!(
        (part.times[0], part.times.len(), part.keys),
        (2.0, 156, vec![52, 152])
    );
    src.video.first = 0.5;
    let late = Film::of(&times, &keys, &src, None);
    assert_eq!(late.times[0], 0.5, "เฟรมต้นไฟล์ที่ถอดไม่ได้ไม่นับ");
}

proptest! {
    /// ไม่ว่าฉากเปลี่ยนตรงไหน ทุกเฟรมอยู่ในท่อนเดียวพอดี และท่อนยาวไม่เกินห้านาที
    #[test]
    fn every_frame_is_in_exactly_one_piece(
        frames in 5_760_usize..60_000,
        scenes in prop::collection::vec(0.0_f64..2500.0, 0..200),
    ) {
        let film = film(frames);
        let aims = aims(film.span(), able::LONG);
        let near = |aim: &f64| -> Vec<f64> {
            scenes.iter().copied().filter(|t| (t - aim).abs() < 8.0).collect()
        };
        let starts = aims.iter().filter_map(|aim| film.settle(*aim, &near(aim), 30.0));
        let pieces = pieces(&film, starts);
        prop_assert_eq!(pieces.len(), aims.len() + 1);
        prop_assert_eq!(pieces.iter().map(|p| p.frames).sum::<u64>(), frames as u64);
        let mut at = 0;
        for piece in &pieces {
            prop_assert_eq!(piece.from, film.times[at]);
            at += piece.frames as usize;
            prop_assert!((90 * 24..=300 * 24).contains(&piece.frames), "{}", piece.frames);
        }
    }
}
