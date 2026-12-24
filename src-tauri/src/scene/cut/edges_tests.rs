use super::*;

const FRAME: f64 = 1.0 / 24.0;

/// ลำดับในไฟล์เป็นเลขเฟรม เลขที่อยู่ใน keys เป็นคีย์เฟรม
fn film(order: &[u32], keys: &[u32]) -> Vec<Packet> {
    let packet = |n: &u32| Packet {
        at: f64::from(*n) * FRAME,
        key: keys.contains(n),
    };
    order.iter().map(packet).collect()
}

fn at(frame: u32) -> f64 {
    f64::from(frame) * FRAME
}

/// เฟรมสุดท้ายที่จบได้เมื่อท้ายฉากคือเฟรม last
fn ends(packets: &[Packet], last: u32) -> Option<(u32, u32)> {
    let tail = tail(packets, at(last + 1), None)?;
    let frame = (tail.last / FRAME).round() as u32;
    assert!((tail.end - at(frame + 1)).abs() < 1e-9, "{tail:?}");
    Some((frame, tail.extra))
}

#[test]
fn starts_at_the_last_key_frame_that_is_not_after_the_scene() {
    let packets = film(&[0, 1, 2, 3, 4, 5, 6, 7], &[0, 3, 4]);
    for (from, key, extra) in [(0, 0, 0), (2, 0, 2), (3, 3, 0), (4, 4, 0), (7, 4, 3)] {
        let head = head(&packets, at(from)).unwrap();
        assert_eq!((head.at, head.extra), (at(key), extra), "{from}");
        assert!(!head.open);
    }
    assert_eq!(head(&packets[1..3], at(2)), None);
}

/// ตารางเฟรมตัดเศษเวลาเป็นมิลลิวินาที ไฟล์ MP4 เก็บละเอียดกว่า
#[test]
fn a_time_rounded_down_still_means_the_same_frame() {
    let packets = film(&[0, 1, 2, 3], &[0, 1]);
    let short = |frame: u32| (at(frame) * 1000.0).floor() / 1000.0;
    assert_eq!(head(&packets, short(1)).unwrap().at, at(1));
    assert_eq!(head(&packets, short(2)).unwrap().extra, 1);
    assert_eq!(tail(&packets, short(2), None).unwrap().last, at(1));
}

#[test]
fn an_open_group_is_known_by_the_frames_shown_before_its_key() {
    // 5 คือคีย์เฟรม 3 กับ 4 ขึ้นจอก่อนมันแต่อยู่หลังมันในไฟล์
    let open = film(&[0, 2, 1, 5, 3, 4, 8, 6, 7], &[0, 5]);
    let head = head(&open, at(6)).unwrap();
    assert_eq!((head.at, head.extra, head.open), (at(5), 1, true));
    // เฟรมที่อยู่ก่อนคีย์เฟรมในไฟล์ไม่ใช่เฟรมนำหน้า
    let closed = film(&[0, 2, 1, 4, 3, 5, 8, 6, 7], &[0, 5]);
    assert!(!super::head(&closed, at(6)).unwrap().open);
}

#[test]
fn the_end_moves_to_the_first_place_that_brings_no_later_frame() {
    // I P B B P B B
    let packets = film(&[0, 3, 1, 2, 6, 4, 5, 7], &[0]);
    for (last, end) in [(0, 0), (1, 3), (2, 3), (3, 3), (4, 6), (6, 6), (7, 7)] {
        assert_eq!(ends(&packets, last), Some((end, end - last)), "{last}");
    }
    // ไม่มีเฟรม B จบได้ทุกเฟรม
    let plain = film(&[0, 1, 2, 3, 4], &[0]);
    for last in 0..5 {
        assert_eq!(ends(&plain, last), Some((last, 0)));
    }
}

#[test]
fn a_scene_that_ends_before_an_open_group_takes_its_key_too() {
    let packets = film(&[0, 2, 1, 5, 3, 4, 8, 6, 7], &[0, 5]);
    assert_eq!(ends(&packets, 2), Some((2, 0)));
    assert_eq!(ends(&packets, 4), Some((5, 1)));
}

#[test]
fn says_nothing_when_it_has_not_read_far_enough() {
    // จุดที่จบได้ถัดไปคือเฟรม 9 ใกล้ขอบที่อ่านมาถึงเกินไป เฟรมก่อนหน้าอาจยังไม่ได้อ่าน
    let packets = film(&[0, 3, 1, 2, 9, 4, 5, 6, 7, 8], &[0]);
    assert_eq!(tail(&packets, at(5), Some(at(11))), None);
    assert_eq!(tail(&packets, at(5), Some(at(14))).unwrap().last, at(9));
    assert_eq!(tail(&packets, at(4), Some(at(11))).unwrap().last, at(3));
    // ไม่มีคีย์เฟรมในส่วนที่อ่าน เฟรมที่ขาดไปมองไม่เห็น
    assert_eq!(tail(&packets[1..], at(4), None), None);
}

/// หน้าจอบอกเวลาจบของเฟรมสุดท้ายเป็นความยาวไฟล์ เสียงยาวกว่าภาพแล้วฉากที่ต่อจากฉากนี้จะห่างไป
#[test]
fn the_last_frame_of_the_film_is_as_long_as_the_one_before() {
    let packets = film(&[0, 1, 2], &[0]);
    let tail = tail(&packets, 0.2, None).unwrap();
    assert_eq!((tail.last, tail.extra), (at(2), 0));
    assert!((tail.end - at(3)).abs() < 1e-9, "{tail:?}");
}
