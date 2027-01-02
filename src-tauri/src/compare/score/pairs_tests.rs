use super::*;

/// เฟรมปลอมที่เวลาเหล่านี้ จุดภาพบอกลำดับ
fn reel(times: &[f64]) -> impl FnMut() -> Result<Option<Frame>, Miss> {
    let mut all: Vec<Frame> = (0u8..)
        .zip(times)
        .map(|(n, at)| Frame {
            at: *at,
            dots: vec![n],
        })
        .collect();
    all.reverse();
    move || Ok(all.pop())
}

fn pair(base: &[f64], film: &[f64], reach: f64) -> Vec<(u8, u8)> {
    let (mut a, mut b) = (reel(base), reel(film));
    let mut pairs = Pairs::new(&mut a, &mut b, reach);
    let mut found = vec![];
    while let Some((a, b)) = pairs.next().unwrap() {
        found.push((a.dots[0], b.dots[0]));
    }
    found
}

fn every(beat: f64, count: usize) -> Vec<f64> {
    (0..count).map(|n| n as f64 * beat).collect()
}

const BEAT: f64 = 1.0 / 24.0;

/// เวลาใน MKV ปัดเป็นมิลลิวินาที ยังได้เฟรมเดียวกันทุกเฟรม
#[test]
fn rounded_times_still_match() {
    let exact = every(BEAT, 50);
    let rounded: Vec<f64> = exact
        .iter()
        .map(|t| (t * 1000.0).round() / 1000.0)
        .collect();
    let found = pair(&exact, &rounded, BEAT / 2.0);
    assert_eq!(found.len(), 50);
    assert!(found.iter().all(|(a, b)| a == b), "{found:?}");
}

/// เฟรมที่ขาดข้างหนึ่งไม่ถูกแทนด้วยเฟรมข้างเคียง และเฟรมหลังจากนั้นยังตรง
#[test]
fn a_lost_frame_does_not_shift_the_rest() {
    let base = every(BEAT, 10);
    let mut film = base.clone();
    film.remove(4);
    let found = pair(&base, &film, BEAT / 2.0);
    let want = [
        (0, 0),
        (1, 1),
        (2, 2),
        (3, 3),
        (5, 4),
        (6, 5),
        (7, 6),
        (8, 7),
        (9, 8),
    ];
    assert_eq!(found, want);
    let back = pair(&film, &base, BEAT / 2.0);
    assert_eq!(back.len(), 9);
    assert_eq!(back[4], (4, 5));
}

/// ไฟล์ที่เทียบเริ่มทีหลังหรือจบก่อน ได้เฉพาะช่วงที่มีทั้งคู่
#[test]
fn only_the_shared_stretch_is_paired() {
    let base = every(BEAT, 10);
    let late: Vec<f64> = base[6..].to_vec();
    assert_eq!(
        pair(&base, &late, BEAT / 2.0),
        [(6, 0), (7, 1), (8, 2), (9, 3)]
    );
    assert_eq!(pair(&base, &base[9..], BEAT / 2.0), [(9, 0)]);
    assert_eq!(pair(&base, &base[..2], BEAT / 2.0), [(0, 0), (1, 1)]);
    assert!(pair(&base, &[], BEAT / 2.0).is_empty());
    assert!(pair(&[], &base, BEAT / 2.0).is_empty());
}

/// 24 เป็น 60 เฟรมแบบทำเฟรมซ้ำ ต้องได้เฟรมที่แสดงภาพเดียวกัน ไม่ใช่เฟรมที่เวลาใกล้สุดซึ่งยังเป็นภาพก่อนหน้า
#[test]
fn repeated_frames_pair_with_their_own_picture() {
    let (slow, fast) = (24.0_f64, 60.0_f64);
    let base = every(1.0 / slow, 24);
    // นาฬิกาของข้างที่ถี่กว่าถูกเลื่อนมาแล้ว (side.rs clock)
    let lag = (1.0 / slow - 1.0 / fast) / 2.0;
    let film: Vec<f64> = every(1.0 / fast, 60).iter().map(|t| t - lag).collect();
    // ตัวจัดเฟรมเรตของ ffmpeg ให้ภาพที่ n ขึ้นจอที่ช่องใกล้เวลาของมันที่สุด
    let first_slot: Vec<f64> = base.iter().map(|t| (t * fast).round()).collect();
    let shows = |slot: u8| first_slot.partition_point(|s| *s <= f64::from(slot)) - 1;
    let found = pair(&base, &film, 0.5 / fast);
    assert!(found.len() >= 23, "{}", found.len());
    for (a, b) in found {
        assert_eq!(usize::from(a), shows(b), "เฟรม {a} ได้ช่อง {b}");
    }
}

/// ลดเฟรมเรตเหลือครึ่ง ได้เฉพาะเฟรมที่ยังอยู่
#[test]
fn dropped_frames_are_skipped() {
    let base = every(BEAT, 10);
    let film = every(BEAT * 2.0, 5);
    let found = pair(&base, &film, BEAT / 2.0);
    assert_eq!(found, [(0, 0), (2, 1), (4, 2), (6, 3), (8, 4)]);
}

/// เฟรมที่อ่านเวลาไม่ออกข้ามไป ไม่ทำให้เฟรมถัดไปค้าง
#[test]
fn a_frame_without_a_time_is_passed_over() {
    let base = every(BEAT, 6);
    let mut film = base.clone();
    film[2] = f64::NAN;
    let found = pair(&base, &film, BEAT / 2.0);
    assert_eq!(found, [(0, 0), (1, 1), (3, 3), (4, 4), (5, 5)]);
}

/// นับเฉพาะเฟรมที่หายกลางเรื่อง ต้นหรือท้ายที่อีกไฟล์ไม่มีไม่ใช่เฟรมหาย (BUGS ข้อ 1532)
#[test]
fn only_frames_lost_in_the_middle_are_counted() {
    let base = every(BEAT, 12);
    let alone = |film: &[f64]| {
        let (mut a, mut b) = (reel(&base), reel(film));
        let mut pairs = Pairs::new(&mut a, &mut b, BEAT / 2.0);
        while pairs.next().unwrap().is_some() {}
        pairs.alone
    };
    assert_eq!(alone(&base), 0);
    assert_eq!(alone(&base[3..9]), 0);
    let holed: Vec<f64> = [1, 2, 5, 6, 8].map(|n| base[n]).to_vec();
    assert_eq!(alone(&holed), 3);
    assert_eq!(alone(&[]), 0);
}
