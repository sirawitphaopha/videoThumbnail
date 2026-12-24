use super::*;
use crate::compare::alike::{Area, grid};
use crate::compare::small::WIDE;

const FILM: f64 = 1.0 / 24.0;
const TV: f64 = 1001.0 / 30_000.0;

/// ภาพของวินาทีนี้ในเรื่อง · ลายเลื่อนไม่ซ้ำ noise คือร่องรอยการบีบ
fn scene(second: f64, noise: u32) -> Option<crate::compare::alike::Grid> {
    let light: Vec<u8> = (0..WIDE * 54)
        .map(|i| {
            let (x, y) = ((i % WIDE) as f64 / 96.0, (i / WIDE) as f64 / 54.0);
            let wave = (x * 11.0 + second * 2.3).sin() + (y * 7.0 - second * 1.7).cos();
            let speck = (i as u32)
                .wrapping_mul(2_654_435_761)
                .wrapping_add(noise * 7919)
                >> 28;
            (120.0 + 45.0 * wave + f64::from(speck * noise.min(1))) as u8
        })
        .collect();
    grid(&light, Area::whole(54))
}

/// ไฟล์ที่เฟรมแรกคือวินาที start ของเรื่อง เวลาในไฟล์ปัดเป็นมิลลิวินาทีแบบ MKV
fn run(start: f64, beat: f64, count: usize, noise: u32) -> Vec<Seen> {
    let frame = |n: usize| {
        let at = n as f64 * beat;
        // เฟรมเรตใหม่แสดงเฟรมเดิมของต้นทางที่ใกล้สุด
        let shown = ((start + at) / FILM).round() * FILM;
        ((at * 1000.0).round() / 1000.0, scene(shown, noise))
    };
    (0..count).map(frame).collect()
}

fn found(needle: &[Seen], hay: (&[Seen], f64), range: (f64, f64)) -> Found {
    let hay = Run {
        seen: hay.0,
        beat: hay.1,
    };
    align(
        &Run {
            seen: needle,
            beat: FILM,
        },
        &hay,
        range,
    )
}

fn fit(found: Found) -> Fit {
    match found {
        Found::One(fit) => fit,
        other => panic!("{other:?}"),
    }
}

#[test]
fn trimmed_head_is_found_to_the_millisecond() {
    let whole = run(0.0, FILM, 300, 0);
    let needle = &whole[96..168];
    let cut = run(37.0 * FILM, FILM, 260, 3);
    let got = fit(found(needle, (&cut, FILM), (-4.0, 4.0)));
    assert!((got.shift - 37.0 * FILM).abs() < 0.0006, "{got:?}");
    assert!(got.score > 0.98);
    let same = run(0.0, FILM, 300, 5);
    assert_eq!(fit(found(needle, (&same, FILM), (-4.0, 4.0))).shift, 0.0);
}

/// เฟรมเรตคนละค่า ระยะที่ได้ต้องอยู่ในช่วงที่ภาพตรงทุกเฟรม และเลือกค่ากลม
#[test]
fn another_rate_settles_on_a_whole_number() {
    let whole = run(0.0, FILM, 300, 0);
    let needle = &whole[96..168];
    let tv = run(0.0, TV, 400, 3);
    let got = fit(found(needle, (&tv, TV), (-4.0, 4.0)));
    assert_eq!(got.shift, 0.0, "{got:?}");
    let cut = run(37.0 * FILM, TV, 330, 3);
    let got = fit(found(needle, (&cut, TV), (-4.0, 4.0)));
    assert!((got.shift - 37.0 * FILM).abs() < 1e-9, "{got:?}");
}

/// อนิเมะค้างภาพละสามเฟรม สองในสามของเฟรมเลื่อนไปหนึ่งเฟรมแล้วยังเป็นภาพเดิม ต้องหาเจอและตรงเฟรม
#[test]
fn held_drawings_are_found_to_the_frame() {
    let drawn = |start: u32, count: u32, noise: u32| -> Vec<Seen> {
        let frame = |n: u32| {
            let drawing = f64::from((start + n) / 3) * 3.0 * FILM;
            // ร่องรอยการบีบเปลี่ยนทุกเฟรมแม้ภาพเดิมค้างอยู่
            (f64::from(n) * FILM, scene(drawing, noise + n % 5))
        };
        (0..count).map(frame).collect()
    };
    let (whole, copy) = (drawn(0, 300, 1), drawn(37, 260, 11));
    let got = fit(found(&whole[96..168], (&copy, FILM), (-4.0, 4.0)));
    assert!((got.shift - 37.0 * FILM).abs() < 0.001, "{got:?}");
}

/// ภาพนิ่งเหมือนกันทุกระยะ ต้องบอกว่าดูไม่ออก ห้ามเดา
#[test]
fn still_picture_is_never_guessed() {
    let still = |noise: u32| -> Vec<Seen> {
        (0..200)
            .map(|n| (f64::from(n) * FILM, scene(5.0, noise + n % 3)))
            .collect()
    };
    let (needle, hay) = (still(1), still(4));
    assert_eq!(
        found(&needle[60..130], (&hay, FILM), (-2.0, 2.0)),
        Found::Still
    );
}

/// ฉากที่วนซ้ำทุกวินาทีก็ดูไม่ออกเหมือนกัน แม้แต่ละเฟรมต่างกันชัด
#[test]
fn repeating_scene_is_never_guessed() {
    let looped: Vec<Seen> = (0..240)
        .map(|n| (f64::from(n) * FILM, scene(f64::from(n % 24) * FILM, 0)))
        .collect();
    let got = found(&looped[96..168], (&looped, FILM), (-2.5, 2.5));
    assert_eq!(got, Found::Still);
}

#[test]
fn strangers_have_nothing_in_common() {
    let whole = run(0.0, FILM, 300, 0);
    let other: Vec<Seen> = run(400.0, FILM, 300, 0);
    let got = found(&whole[96..168], (&other, FILM), (-0.5, 0.5));
    assert!(
        matches!(got, Found::Nothing(score) if score < ALIKE),
        "{got:?}"
    );
    assert_eq!(
        found(&whole[96..168], (&[], FILM), (-1.0, 1.0)),
        Found::Nothing(0.0)
    );
    let black = vec![(0.0, None); 72];
    assert_eq!(
        found(&black, (&whole, FILM), (-1.0, 1.0)),
        Found::Nothing(0.0)
    );
}

#[test]
fn roundest_value_in_reach() {
    assert_eq!(roundest((-0.008, 0.0001), FILM), 0.0);
    assert_eq!(roundest((0.0005, 0.02), FILM), 0.0);
    assert!((roundest((1.539, 1.545), FILM) - 37.0 * FILM).abs() < 1e-12);
    // ไม่มีค่ากลมในช่วง เอากลางช่วง
    assert!((roundest((0.012, 0.018), FILM) - 0.015).abs() < 1e-12);
}

/// เฟรมหลักไม่กี่เฟรมบอกระยะคร่าว ๆ ได้ แม้ห่างกันหลายนาที
#[test]
fn key_frames_point_to_the_right_place() {
    let needle = run(100.0, FILM, 288, 0);
    let needle: Vec<Seen> = needle.into_iter().map(|(at, g)| (at + 100.0, g)).collect();
    // เฟรมหลักของอีกไฟล์ทุกห้าวินาที ไฟล์นั้นหัวสั้นไป 60 วินาที
    let keys: Vec<Seen> = (0..40)
        .map(|n| (f64::from(n) * 5.0, scene(60.0 + f64::from(n) * 5.0, 2)))
        .collect();
    let got = leads(&needle, &keys, 4);
    assert!(got.iter().any(|s| (s - 60.0).abs() < 0.1), "{got:?}");
    assert!(got.len() <= 4);
}
