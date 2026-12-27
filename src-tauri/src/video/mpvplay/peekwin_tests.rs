//! เทสตัวอ่านภาพตัวอย่างที่หน้าจอส่งมา (BUGS ข้อ 1260)
use super::*;

fn body(w: i32, h: i32, rgba: &[u8]) -> Vec<u8> {
    [-5, 7, w, h]
        .iter()
        .flat_map(|n| n.to_le_bytes())
        .chain(rgba.iter().copied())
        .collect()
}

#[test]
fn reads_place_and_swaps_to_premultiplied_bgra() {
    let got = Pic::read(&body(2, 1, &[255, 128, 0, 255, 200, 100, 50, 128])).unwrap();
    assert_eq!((got.x, got.y, got.w, got.h), (-5, 7, 2, 1));
    assert_eq!(got.bgra, [0, 128, 255, 255, 25, 50, 100, 128]);
}

#[test]
fn clear_pixel_has_no_colour() {
    let got = Pic::read(&body(1, 1, &[255, 255, 255, 0])).unwrap();
    assert_eq!(got.bgra, [0, 0, 0, 0]);
}

#[test]
fn refuses_wrong_size() {
    assert_eq!(Pic::read(&[0; 15]), None);
    assert_eq!(Pic::read(&body(2, 1, &[0; 4])), None);
    assert_eq!(Pic::read(&body(0, 1, &[])), None);
    assert_eq!(Pic::read(&body(-1, -1, &[0; 4])), None);
    assert_eq!(Pic::read(&body(MAX_SIDE + 1, 1, &[])), None);
}
