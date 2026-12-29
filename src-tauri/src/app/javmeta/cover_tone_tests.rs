//! เทสสีประจำเรื่อง (BUGS ข้อ 1382)
use super::tone_of;
use image::{Rgb, RgbImage};

const SKIN: Rgb<u8> = Rgb([224, 172, 140]);

/// ใกล้สีที่คาดไม่เกินช่องละ 12 (ขอบระหว่างสีปนกันตอนย่อ)
fn close(got: Option<String>, want: [u8; 3]) -> bool {
    let Some(h) = got else { return false };
    (0..3).all(|i| {
        u8::from_str_radix(&h[1 + i * 2..3 + i * 2], 16).is_ok_and(|v| v.abs_diff(want[i]) <= 12)
    })
}

#[test]
fn skin_never_wins_even_when_it_fills_the_cover() {
    let img = RgbImage::from_fn(
        720,
        1000,
        |_, y| if y < 880 { SKIN } else { Rgb([20, 70, 180]) },
    );
    assert!(close(tone_of(&img), [20, 70, 180]), "{:?}", tone_of(&img));
}

#[test]
fn bigger_colour_wins_and_result_is_stable() {
    let img = RgbImage::from_fn(720, 1000, |x, _| {
        if x < 480 {
            Rgb([30, 120, 60])
        } else {
            Rgb([190, 30, 150])
        }
    });
    let first = tone_of(&img);
    assert!(close(first.clone(), [30, 120, 60]), "{first:?}");
    assert_eq!(first, tone_of(&img), "รูปเดิมต้องได้สีเดิม");
}

#[test]
fn covers_without_colour_fall_back_to_theme() {
    for c in [
        SKIN,
        Rgb([255, 255, 255]),
        Rgb([8, 8, 8]),
        Rgb([128, 128, 128]),
    ] {
        assert_eq!(tone_of(&RgbImage::from_pixel(300, 420, c)), None, "{c:?}");
    }
    assert_eq!(tone_of(&RgbImage::new(1, 1)), None);
}
