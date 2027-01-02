//! เทสของ fades.rs ภาพฐานของบรรทัดที่เฟด (BUGS ข้อ 1534)
use super::*;

/// บรรทัดเฟดที่ไม่มีอะไรขึ้นจอ ภาพเต็มจอต้องไม่ค้างในแรม (รายงานตรวจรอบ 2 ข้อ 47)
#[test]
fn lines_that_draw_nothing_do_not_pile_up() {
    let fades: Vec<Fade> = (0..50)
        .map(|k| (k * 10, k * 10 + 9, k * 10 + 5, Some(k * 10 + 2)))
        .collect();
    let size = (8, 4);
    let blank = vec![0u8; 8 * 4 * 4];
    let enc = Enc::of(&PgsOpts::default());
    let mut making = Making::default();
    for f in &fades {
        making.take(f.2 - 3, &blank, &fades, size, &enc);
        assert!(making.held.len() <= 1, "ภาพกลางเฟดรอภาพตอนทึบ");
        making.take(f.2, &blank, &fades, size, &enc);
        assert!(making.held.is_empty());
    }
    assert_eq!(making.done.len(), 50);
    assert!(making.done.values().all(Option::is_none));
}
