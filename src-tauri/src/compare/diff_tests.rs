use image::Rgb;

use super::*;
use crate::app::testkit::TempDir;

fn plain(width: u32, height: u32, color: [u8; 3]) -> RgbImage {
    RgbImage::from_pixel(width, height, Rgb(color))
}

#[test]
fn difference_grows_and_stops_at_white() {
    let mut b = plain(4, 4, [100, 50, 10]);
    b.put_pixel(1, 2, Rgb([103, 40, 10]));
    let made = difference(&plain(4, 4, [100, 50, 10]), &b, 8.0);
    assert_eq!(made.get_pixel(1, 2).0, [24, 80, 0]);
    let rest = made
        .enumerate_pixels()
        .filter(|(x, y, _)| (*x, *y) != (1, 2));
    assert!(rest.into_iter().all(|(_, _, p)| p.0 == [0, 0, 0]));
    let made = difference(&plain(2, 2, [0; 3]), &plain(2, 2, [40; 3]), 32.0);
    assert_eq!(made.get_pixel(0, 0).0, [255; 3]);
}

/// ไฟล์ที่ตัดขอบดำวางกลางตรงกับต้นฉบับ แถวที่มีแค่ภาพเดียวเทียบกับสีดำ
#[test]
fn shorter_picture_sits_in_the_middle() {
    let made = difference(&plain(4, 9, [20; 3]), &plain(4, 4, [20; 3]), 2.0);
    assert_eq!(made.dimensions(), (4, 9));
    let row = |y: u32| made.get_pixel(0, y).0[0];
    let rows: Vec<u8> = (0..9).map(row).collect();
    assert_eq!(rows, [40, 40, 0, 0, 0, 0, 40, 40, 40]);
}

#[test]
fn files_in_png_out() {
    let dir = TempDir::new("cmp-diff");
    let (a, b) = (dir.path().join("ก.png"), dir.path().join("ข.png"));
    plain(6, 6, [9, 9, 9]).save(&a).unwrap();
    plain(6, 6, [10, 9, 5]).save(&b).unwrap();
    let png = between(&a, &b, 10.0).unwrap();
    let made = image::load_from_memory(&png).unwrap().into_rgb8();
    assert_eq!(made.get_pixel(3, 3).0, [10, 0, 40]);
    assert!(between(&a, &dir.path().join("ไม่มี.png"), 1.0).is_err());
}

#[test]
fn gain_has_limits() {
    for good in [1.0, 8.0, 32.0] {
        assert!(check(good).is_ok());
    }
    for bad in [0.0, 0.5, 33.0, -1.0, f64::NAN, f64::INFINITY] {
        assert!(check(bad).is_err(), "{bad}");
    }
}
