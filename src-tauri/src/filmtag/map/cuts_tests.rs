use image::{Rgb, RgbImage};

use super::*;

fn look(color: [u8; 3]) -> Look {
    look_at(&RgbImage::from_pixel(30, 18, Rgb(color)), 0, 0, [30, 18])
}

/// ห้องละสี ภาพทุกหกวินาที · room คืนสีของเวลานั้น
fn film(seconds: u32, room: impl Fn(u32) -> [u8; 3]) -> (Vec<f64>, Vec<Look>) {
    let times: Vec<u32> = (0..seconds).step_by(6).collect();
    let looks = times.iter().map(|t| look(room(*t))).collect();
    (times.into_iter().map(f64::from).collect(), looks)
}

/// จอดำคือภาพที่มืดในตัวอย่างนี้เอง
fn black_in(times: &[f64], looks: &[Look]) -> Vec<f64> {
    let shots = times.iter().zip(looks);
    let black = shots.filter(|(_, look)| look.light < DARK);
    black.map(|(at, _)| *at).collect()
}
fn cuts_of(times: &[f64], looks: &[Look]) -> Vec<Cut> {
    split(times, looks, &black_in(times, looks))
}

const PINK: [u8; 3] = [200, 140, 150];
const BLUE: [u8; 3] = [90, 120, 200];
const BLACK: [u8; 3] = [2, 2, 2];

#[test]
fn a_short_black_screen_between_two_rooms_is_sure() {
    let (times, looks) = film(3600, |t| match t {
        1800..1812 => BLACK,
        0..1800 => PINK,
        _ => [190, 150, 145],
    });
    let cuts = cuts_of(&times, &looks);
    assert_eq!(
        cuts,
        [Cut {
            at: 1803.0,
            sure: true
        }]
    );
}

#[test]
fn a_room_change_without_black_is_found_near_the_spot() {
    let (times, looks) = film(3600, |t| if t < 1500 { PINK } else { BLUE });
    let cuts = cuts_of(&times, &looks);
    assert_eq!(cuts.len(), 1, "{cuts:?}");
    assert!((cuts[0].at - 1500.0).abs() <= 12.0, "{cuts:?}");
}

#[test]
fn a_dark_film_and_a_long_dark_stretch_are_not_cuts() {
    let (times, looks) = film(3600, |t| if t % 60 < 12 { BLACK } else { [14, 14, 14] });
    assert!(cuts_of(&times, &looks).iter().all(|cut| !cut.sure));
    let (times, looks) = film(3600, |t| {
        if (1800..1900).contains(&t) {
            BLACK
        } else {
            PINK
        }
    });
    let shots: Vec<_> = times.iter().copied().zip(&looks).collect();
    assert!(dark(&shots, &black_in(&times, &looks)).is_empty());
}

#[test]
fn nothing_at_the_logo_or_the_credits() {
    let (times, looks) = film(3600, |t| match t {
        12..18 | 3570..3576 => BLACK,
        _ => PINK,
    });
    assert_eq!(cuts_of(&times, &looks), []);
}

#[test]
fn too_little_to_judge_is_no_cut() {
    assert_eq!(cuts_of(&[], &[]), []);
    assert_eq!(cuts_of(&[0.0], &[look(PINK)]), []);
}

#[test]
fn black_and_its_colour_change_make_one_line() {
    let (times, looks) = film(3600, |t| match t {
        1800..1806 => BLACK,
        0..1800 => PINK,
        _ => BLUE,
    });
    assert_eq!(cuts_of(&times, &looks).len(), 1);
}
