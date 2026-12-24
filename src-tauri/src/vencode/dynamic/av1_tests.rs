use super::super::testkit::{plus, rpus};
use super::*;

fn obu(kind: u8, body: &[u8]) -> Vec<u8> {
    let mut out = vec![(kind << 3) | 2];
    put_number(&mut out, body.len());
    out.extend(body);
    out
}

fn kinds(data: &[u8]) -> Vec<u8> {
    split(data).unwrap().iter().map(|o| o.kind).collect()
}

fn meta(i: usize) -> Meta {
    Meta {
        rpu: Some(rpus("81", 12)[i].write_rpu().unwrap()),
        plus: Some(plus(i)),
    }
}

/// เฟรมซ่อน show_frame เป็นศูนย์
const HIDDEN: [u8; 2] = [0b0000_0000, 1];
const SHOWN: [u8; 2] = [0b0001_0000, 1];
/// แสดงเฟรมที่ถอดไว้แล้ว
const AGAIN: [u8; 1] = [0b1000_0000];

#[test]
fn data_goes_right_before_the_frame_that_is_shown() {
    let unit = [obu(1, &[9]), obu(6, &HIDDEN), obu(6, &SHOWN)].concat();
    let out = rebuilt(&unit, &meta(3)).unwrap();
    assert_eq!(kinds(&out), [1, 6, 5, 5, 6]);
    assert_eq!(read(&out), meta(3));
    let again = [obu(2, &[]), obu(3, &AGAIN)].concat();
    let out = rebuilt(&again, &meta(1)).unwrap();
    assert_eq!(kinds(&out), [2, 5, 5, 3]);
    assert_eq!(read(&out), meta(1));
}

#[test]
fn old_data_is_replaced_not_doubled() {
    let once = rebuilt(&obu(6, &SHOWN), &meta(0)).unwrap();
    let twice = rebuilt(&once, &meta(5)).unwrap();
    assert_eq!(kinds(&twice), [5, 5, 6]);
    assert_eq!(read(&twice), meta(5));
    // ข้อมูลประกอบชนิดอื่น เช่นข้อมูลจอ ต้องอยู่
    let screen = obu(5, &[2, 1, 1, 0x80]);
    let unit = [screen.clone(), obu(6, &SHOWN)].concat();
    let out = rebuilt(&unit, &meta(5)).unwrap();
    assert!(out.starts_with(&screen));
}

/// หน่วยสุดท้ายที่ไม่จดความยาวยังอยู่ท้ายสุด
#[test]
fn a_last_unit_without_a_size_still_works() {
    let unit = [obu(1, &[9]), [&[6 << 3][..], &SHOWN].concat()].concat();
    let out = rebuilt(&unit, &meta(2)).unwrap();
    assert_eq!(kinds(&out), [1, 5, 5, 6]);
    assert!(out.ends_with(&SHOWN));
}

#[test]
fn nothing_to_show_or_broken_units_are_refused() {
    assert!(rebuilt(&obu(6, &HIDDEN), &meta(0)).is_none());
    assert!(rebuilt(&[0x32, 200, 1], &meta(0)).is_none());
    assert!(rebuilt(&[], &meta(0)).is_none());
    assert_eq!(read(&[0x2a, 200, 4]), Meta::default());
}

#[test]
fn numbers_survive_both_ways() {
    for n in [0, 1, 127, 128, 300, 16_383, 16_384, 2_000_000] {
        let mut out = vec![];
        put_number(&mut out, n);
        assert_eq!(number(&out), Some((n as u64, &[][..])), "{n}");
    }
    assert_eq!(number(&[0x80; 9]), None);
}
