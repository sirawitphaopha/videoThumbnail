//! โควตา JavDB (BUGS ข้อ 1417.8)
use super::*;

#[test]
fn five_films_then_wait_for_the_span() {
    let (mut q, t0) = (Quota::new(), Instant::now());
    for i in 0..5 {
        assert_eq!(q.take(t0 + Duration::from_secs(i * 10), 2), Ok(()));
    }
    // เรื่องที่หกไม่ยิง บอกเวลารอจนครั้งแรกสุดพ้นช่วง
    let at = t0 + Duration::from_secs(60);
    assert_eq!(q.take(at, 2), Err(SPAN - Duration::from_secs(60)));
    // พ้นช่วงของเรื่องแรก ได้คืนแค่เรื่องเดียว
    let later = t0 + SPAN;
    assert_eq!(q.take(later, 2), Ok(()));
    assert_eq!(q.take(later, 2), Err(Duration::from_secs(10)));
}

#[test]
fn refused_by_site_rests_the_whole_span() {
    let (mut q, t0) = (Quota::new(), Instant::now());
    assert_eq!(q.take(t0, 2), Ok(()));
    q.shut(t0);
    assert_eq!(
        q.take(t0 + Duration::from_secs(60), 2),
        Err(SPAN - Duration::from_secs(60))
    );
    assert_eq!(q.take(t0 + SPAN, 2), Ok(()));
}

#[test]
fn message_says_when_to_come_back() {
    assert!(full(Duration::from_secs(61)).ends_with("ใน 2 นาที"));
    assert!(full(Duration::ZERO).ends_with("ใน 1 นาที"));
}

/// เน็ตหลุดสิบเรื่องติด โควตายังเต็ม · เว็บตอบว่าไม่มีเรื่องหลังค้นหา นับแค่ครั้งที่ตอบ (BUGS ข้อ 1526)
#[test]
fn only_what_the_site_answered_is_spent() {
    use super::super::{fetch_net::NO_ANSWER, net_seen};
    let quota = Mutex::new(Quota::new());
    let left = || MAX - quota.lock().unwrap().asked.len();
    for _ in 0..10 {
        let out: Result<(), String> = with(&quota, || Err(NO_ANSWER.into()));
        assert_eq!(out, Err(NO_ANSWER.to_string()));
    }
    assert_eq!(left(), MAX);
    let _ = with(&quota, || {
        net_seen::note(&Ok(()));
        Err::<(), _>("ไม่มีเรื่องนี้".to_string())
    });
    assert_eq!(left(), MAX - 1);
    let _ = with(&quota, || Ok(()));
    assert_eq!(left(), MAX - 3);
}
