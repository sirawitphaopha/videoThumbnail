use super::super::limits::limits;
use super::super::spec::Kind;
use super::*;

const FILM: Rational = Rational {
    num: 24_000,
    den: 1_001,
};

fn whole(fps: u32) -> Rational {
    Rational { num: fps, den: 1 }
}

fn rate(mode: FpsMode, value: f64, film: Rational, kind: Kind) -> Result<String, String> {
    let cap = limits()?.of(kind);
    rate_of(FpsWish { mode, value }, film, cap).map(|r| r.to_string())
}

#[test]
fn half_and_same_divide_the_film_evenly() {
    let half = |film| rate(FpsMode::Half, 0.0, film, Kind::Gif).unwrap();
    let same = |film, kind| rate(FpsMode::Same, 0.0, film, kind).unwrap();
    assert_eq!(half(FILM), "12000/1001");
    assert_eq!(half(whole(25)), "25/2");
    assert_eq!(same(FILM, Kind::Webp), "24000/1001");
    assert_eq!(same(whole(50), Kind::Gif), "50");
}

/// 🔴 เกิน 50 แล้ว gifski ทำภาพยืดช้าลง · หารต่อจนไม่เกิน ยังเว้นเฟรมเท่ากัน
#[test]
fn gif_never_goes_over_fifty() {
    let gif = |mode, film| rate(mode, 0.0, whole(film), Kind::Gif).unwrap();
    assert_eq!(gif(FpsMode::Same, 60), "30");
    assert_eq!(gif(FpsMode::Same, 120), "40");
    assert_eq!(gif(FpsMode::Half, 120), "40");
    assert_eq!(gif(FpsMode::Half, 60), "30");
    let why = rate(FpsMode::Own, 60.0, whole(24), Kind::Gif).unwrap_err();
    assert!(why.contains("50"), "{why}");
    assert_eq!(
        rate(FpsMode::Own, 60.0, whole(24), Kind::Webp),
        Ok("60".into())
    );
}

/// หน้าจอปัดเหลือสามตำแหน่ง ที่ตั้งใจให้หารลงตัวต้องได้เศษส่วนจริง
#[test]
fn typed_rates_snap_to_the_film() {
    let own = |v, film| rate(FpsMode::Own, v, film, Kind::Gif).unwrap();
    assert_eq!(own(11.988, FILM), "12000/1001");
    assert_eq!(own(7.992, FILM), "8000/1001");
    assert_eq!(own(40.0, whole(120)), "40");
    assert_eq!(own(10.0, FILM), "10");
    assert_eq!(own(15.5, FILM), "31/2");
    for bad in [0.0, -3.0, f64::NAN, f64::INFINITY] {
        assert!(rate(FpsMode::Own, bad, FILM, Kind::Gif).is_err(), "{bad}");
    }
}

/// เลขเดียวกับที่หน้าจอบอกก่อนลอง (src/lib/scene/animSpec.test.ts)
#[test]
fn counts_like_the_window() {
    let film = Some(whole(24));
    assert_eq!(frames_of(20.0, film, 1.0, whole(12)), 240);
    assert_eq!(frames_of(20.0, film, 2.0, whole(12)), 120);
    assert_eq!(frames_of(1.0 / 24.0, film, 1.0, whole(12)), 1);
    assert_eq!(frames_of(10.0, None, 1.0, whole(12)), 120);
}

/// จำนวนเฟรมของหนังเป็นเลขคี่ ครึ่งหนึ่งไม่ลงตัว เศษมิลลิวินาทีต้องไม่ทำให้ได้คนละเลข
#[test]
fn odd_counts_do_not_wobble() {
    let film = Some(FILM);
    let half = FILM.times(1, 2);
    for off in [-0.0009, 0.0, 0.0009] {
        let secs = 5.0 / FILM.fps() + off;
        assert_eq!(frames_of(secs, film, 1.0, half), 3, "{off}");
    }
}
