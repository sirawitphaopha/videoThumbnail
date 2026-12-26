use super::*;

fn noise(seed: u64) -> impl FnMut() -> u64 {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    move || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        x >> 8
    }
}
/// ลายของหนังหนึ่งเรื่อง ภาพทุก step วินาที
fn film(seed: u64, from: f64, to: f64, step: f64) -> Vec<Look> {
    let mut next = noise(seed);
    let count = ((to - from) / step) as usize;
    (0..count)
        .map(|n| Look {
            at: from + n as f64 * step,
            hash: u128::from(next()) << 64 | u128::from(next()) << 20 | u128::from(next()),
        })
        .collect()
}
/// บีบคนละแบบ พลิกไม่กี่บิต เลื่อนเวลา แล้วยืด
fn copy(looks: &[Look], shift: f64, pace: f64) -> Vec<Look> {
    let change = |l: &Look| Look {
        at: l.at * pace + shift,
        hash: l.hash ^ (0b1011 << (l.at as u32 % 90)),
    };
    looks.iter().map(change).collect()
}
const HOUR: f64 = 3600.0;

#[test]
fn the_same_film_is_found_even_when_it_starts_later() {
    let one = film(1, 180.0, 420.0, 4.0);
    for shift in [0.0, 25.0, -40.0] {
        let got = same_film(&one, &copy(&one, shift, 1.0), [HOUR, HOUR + shift]).unwrap();
        assert!(got.secs > 200.0, "{got:?}");
        // ภาพที่ให้ดูเทียบเป็นเฟรมเดียวกันจริง
        assert!((got.at[1] - got.at[0] - shift).abs() < 0.1, "{got:?}");
    }
    // แผ่นยุโรปเร็วกว่าสี่เปอร์เซ็นต์
    let pal = copy(&one, 0.0, 0.96);
    assert!(same_film(&one, &pal, [HOUR, HOUR * 0.96]).is_some());
}

#[test]
fn different_films_are_never_a_pair() {
    let (one, two) = (film(1, 180.0, 420.0, 4.0), film(2, 180.0, 420.0, 4.0));
    assert_eq!(same_film(&one, &two, [HOUR, HOUR]), None);
    assert_eq!(
        same_film(&one, &one, [HOUR, HOUR * 1.2]),
        None,
        "ความยาวต่างกันมาก"
    );
    assert_eq!(same_film(&one, &one, [0.0, 0.0]), None, "ไม่รู้ความยาว");
    assert_eq!(same_film(&[], &one, [HOUR, HOUR]), None);
}

/// สองตอนของเรื่องเดียวกัน มีแค่เพลงเปิดที่เหมือนกัน
#[test]
fn episodes_that_share_an_opening_are_not_a_pair() {
    let song = film(9, 0.0, 120.0, 2.0);
    let episode = |seed: u64, at: f64| {
        let mut all = film(seed, 180.0, at, 4.0);
        all.extend(copy(&song, at, 1.0));
        all.extend(film(seed + 50, at + 120.0, 420.0, 4.0));
        all
    };
    let (one, two) = (episode(1, 200.0), episode(2, 270.0));
    assert_eq!(same_film(&one, &two, [1420.0, 1420.0]), None);
    // หนังสั้นใช้สัดส่วนของความยาว
    let clip = film(3, 0.0, 170.0, 3.0);
    assert!(same_film(&clip, &copy(&clip, 0.0, 1.0), [175.0, 175.0]).is_some());
}

/// กล้องนิ่งในห้องเดียวกัน ภาพเหมือนกันทั้งสี่นาทีทั้งที่คนละเรื่อง ไม่ใช่หลักฐาน (AUDIT encode ข้อ 58)
#[test]
fn a_camera_that_never_moves_is_not_evidence() {
    let still = |kinds: usize| -> Vec<Look> {
        let scenes = film(5, 0.0, kinds as f64, 1.0);
        let one = |n: usize| Look {
            at: 180.0 + 4.0 * n as f64,
            // มุมกล้องเดิมค้างไว้ช่วงละเท่า ๆ กัน คนขยับเปลี่ยนไม่กี่บิต
            hash: scenes[n * kinds / 60].hash ^ (1 << (n % 100)),
        };
        (0..60).map(one).collect()
    };
    for few in 1..VARIED {
        let room = still(few);
        assert_eq!(kinds(room.iter()), few);
        assert_eq!(same_film(&room, &copy(&room, 0.0, 1.0), [HOUR, HOUR]), None);
    }
    let film = still(8);
    assert!(same_film(&film, &copy(&film, 0.0, 1.0), [HOUR, HOUR]).is_some());
}

/// วาดภาพไล่ระดับที่มีก้อนสว่าง ใส่ขอบดำบนล่างหนา bar จุด
fn drawn(seed: u64, bar: usize, bright: f64) -> Vec<u8> {
    let mut next = noise(seed);
    let blobs: Vec<[f64; 3]> = (0..6)
        .map(|_| {
            [
                (next() % 100) as f64 / 100.0,
                (next() % 100) as f64 / 100.0,
                60.0 + (next() % 120) as f64,
            ]
        })
        .collect();
    let mut out = vec![16u8; PIXELS];
    let tall = (H - 2 * bar) as f64;
    for y in bar..H - bar {
        for x in 0..W {
            let (u, v) = (x as f64 / W as f64, (y - bar) as f64 / tall);
            let light: f64 = blobs
                .iter()
                .map(|[cx, cy, l]| l * (-((u - cx).powi(2) + (v - cy).powi(2)) * 14.0).exp())
                .sum();
            out[y * W + x] = ((40.0 + light) * bright).min(255.0) as u8;
        }
    }
    out
}
fn looks(bar: usize, bright: f64) -> Vec<Look> {
    let frames: Vec<Vec<u8>> = (1..=8).map(|n| drawn(n, bar, bright)).collect();
    let timed: Vec<(f64, &[u8])> = frames
        .iter()
        .enumerate()
        .map(|(n, f)| (n as f64, f.as_slice()))
        .collect();
    looks_of(&timed)
}

#[test]
fn black_bars_and_brightness_do_not_change_the_look() {
    let plain = looks(0, 1.0);
    assert_eq!(plain.len(), 8);
    for (what, other) in [
        ("ขอบดำบาง", looks(6, 1.0)),
        ("ขอบดำหนา", looks(12, 1.0)),
        ("สว่างกว่า", looks(0, 1.25)),
    ] {
        for (x, y) in plain.iter().zip(&other) {
            let bits = (x.hash ^ y.hash).count_ones();
            assert!(bits <= BITS, "{what} ภาพที่ {} ต่าง {bits} บิต", x.at);
        }
    }
    let far = plain
        .iter()
        .zip(plain.iter().skip(1))
        .map(|(x, y)| (x.hash ^ y.hash).count_ones());
    assert!(far.min().unwrap() > BITS, "คนละภาพต้องต่างกันพอ");
}

#[test]
fn dark_or_torn_frames_are_left_out() {
    let (dark, good) = (vec![16u8; PIXELS], drawn(4, 0, 1.0));
    let got = looks_of(&[(0.0, &dark), (1.0, &good), (2.0, &good[..50])]);
    assert_eq!(got.iter().map(|l| l.at).collect::<Vec<_>>(), [1.0]);
    assert_eq!(looks_of(&[(0.0, &dark)]), []);
    assert_eq!(looks_of(&[]), []);
}
