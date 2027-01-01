//! เทสตัวพักเว็บที่ต่อไม่ติด (BUGS ข้อ 1424.3) · เวลาส่งเข้าไปเอง ไม่ออกเน็ต
use super::*;

const SEC: Duration = Duration::from_secs(1);

/// ต่อไม่ติดสองครั้งทั้งที่เว็บอื่นตอบ พักสิบนาที แล้วถามได้ใหม่
#[test]
fn rests_after_two_silent_tries() {
    let mut b = Board::new();
    let t = Instant::now();
    for round in 0..2u32 {
        let start = t + SEC * (round * 20);
        assert_eq!(b.left("ช้า", start), None, "รอบ {round} ยังต้องถาม");
        b.note("ดี", (start, start + SEC), None, true);
        b.note("ช้า", (start, start + SEC * 8), Some(NO_ANSWER), false);
    }
    let last = t + SEC * 28;
    assert_eq!(b.left("ช้า", last), Some(REST));
    assert_eq!(b.left("ดี", last), None);
    assert_eq!(b.left("ช้า", last + REST), None, "ครบเวลาแล้วถามใหม่");
}

/// เน็ตหลุด ทุกเว็บเงียบ ไม่พักเว็บไหน เน็ตกลับมาแล้วดึงต่อได้เลย
#[test]
fn offline_rests_nothing() {
    let mut b = Board::new();
    let t = Instant::now();
    b.note("ก", (t, t + SEC), None, true);
    for round in 1..5u32 {
        let start = t + SEC * (round * 20);
        b.note("ก", (start, start + SEC), Some(NO_HOST), false);
        b.note("ข", (start, start + SEC), Some(NO_ANSWER), false);
    }
    assert_eq!(b.left("ก", t + SEC * 90), None);
    assert_eq!(b.left("ข", t + SEC * 90), None);
}

/// ตอบว่าไม่มีเรื่องนี้คือเว็บยังดี ล้างที่นับไว้
#[test]
fn an_answer_clears_the_count() {
    let mut b = Board::new();
    let t = Instant::now();
    b.note("ดี", (t, t + SEC), None, true);
    b.note("ก", (t, t + SEC), Some(NO_ANSWER), false);
    b.note("ก", (t + SEC, t + SEC * 2), Some("ไม่มีเรื่องนี้"), true);
    b.note("ก", (t + SEC * 2, t + SEC * 3), Some(NO_ANSWER), false);
    assert_eq!(b.left("ก", t + SEC * 3), None);
}

/// หน้ายืนยันว่าเป็นคน พักตั้งแต่ครั้งแรก
#[test]
fn a_human_check_rests_at_once() {
    let mut b = Board::new();
    let t = Instant::now();
    b.note(
        "ร้าน",
        (t, t + SEC),
        Some(&format!("ร้าน {ASKS_HUMAN}")),
        false,
    );
    assert!(b.left("ร้าน", t + SEC).is_some());
}

/// พักอยู่ต้องไม่เรียกตัวถาม และบอกว่าถามได้อีกเมื่อไหร่
#[test]
fn ask_skips_a_resting_site() {
    let site = "เทสพักเว็บ";
    let first: Result<(), String> = ask(site, || Err(ASKS_HUMAN.into()));
    assert_eq!(first, Err(ASKS_HUMAN.to_string()));
    let mut called = false;
    let again: Result<(), String> = ask(site, || {
        called = true;
        Ok(())
    });
    assert!(!called);
    assert_eq!(again, Err("พักเว็บนี้ไว้ เมื่อครู่ถามไม่ได้ ถามได้อีกใน 10 นาที".into()));
}

/// เน็ตหลุดพอดีกับโควตาของ JavDB หมด คำตอบของโปรแกรมเองไม่ใช่เว็บตอบ เว็บอื่นต้องไม่ถูกพัก (BUGS ข้อ 1526)
#[test]
fn our_own_refusal_is_not_an_answer() {
    let mut b = Board::new();
    let t = Instant::now();
    for round in 0..4u32 {
        let start = t + SEC * (round * 20);
        b.note("JavDB", (start, start), Some("ให้ถามได้ 10 ครั้ง"), false);
        b.note("FANZA", (start, start + SEC), Some(NO_ANSWER), false);
    }
    assert_eq!(b.left("FANZA", t + SEC * 62), None);
}

/// คิวที่ถามหลายค่าย ค่ายเดียวเงียบ ที่เหลือตอบ ไม่นับว่าเงียบทั้งคิว (BUGS ข้อ 1526)
#[test]
fn one_silent_house_does_not_rest_the_family() {
    let mut b = Board::new();
    let t = Instant::now();
    for round in 0..3u32 {
        let start = t + SEC * (round * 20);
        let mixed = format!("1Pondo {NO_ANSWER} · Pacopacomama ไม่มีเรื่องนี้");
        b.note("1Pondo", (start, start + SEC), Some(&mixed), true);
    }
    assert_eq!(b.left("1Pondo", t + SEC * 41), None);
}
