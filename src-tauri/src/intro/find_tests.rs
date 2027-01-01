use super::*;

/// เลขสุ่มที่ทำซ้ำได้
fn noise(seed: u64, n: usize) -> Vec<u32> {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    (0..n)
        .map(|_| {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            (x >> 16) as u32
        })
        .collect()
}
fn secs(s: f64) -> usize {
    (s / STEP).round() as usize
}
/// ตอนหนึ่ง เนื้อเรื่องก่อนเพลง เพลง แล้วเนื้อเรื่องต่อ
fn episode(seed: u64, before: f64, song: &[u32], after: f64) -> Vec<u32> {
    let story = noise(seed, secs(before + after));
    let (head, tail) = story.split_at(secs(before));
    [head, song, tail].concat()
}
/// บีบคนละแบบ พลิกบิตบางตัว
fn squeezed(song: &[u32], every: usize) -> Vec<u32> {
    let flip = |(i, v): (usize, &u32)| if i % every == 0 { v ^ 0b101 } else { *v };
    song.iter().enumerate().map(flip).collect()
}
fn at(s: usize) -> f64 {
    s as f64 * STEP
}

#[test]
fn the_same_song_is_found_where_it_really_is() {
    let song = noise(7, secs(90.0));
    let a = episode(1, 100.0, &song, 400.0);
    let b = episode(2, 35.0, &squeezed(&song, 3), 460.0);
    let same = same_song(&a, &b).unwrap();
    for (got, want) in [
        (same.a[0], 100.0),
        (same.a[1], 190.0),
        (same.b[0], 35.0),
        (same.b[1], 125.0),
    ] {
        assert!((at(got) - want).abs() < 0.5, "{} ควรได้ {want}", at(got));
    }
}

/// คนพูดทับเพลงสองวินาที ยังเป็นเพลงเดียว
#[test]
fn talking_over_the_song_does_not_cut_it() {
    let song = noise(7, secs(90.0));
    let mut other = song.clone();
    let talk = noise(99, secs(2.0));
    other[secs(40.0)..secs(40.0) + talk.len()].copy_from_slice(&talk);
    let same = same_song(
        &episode(1, 10.0, &song, 200.0),
        &episode(2, 60.0, &other, 200.0),
    );
    assert!((at(same.unwrap().len()) - 90.0).abs() < 0.5);
}

#[test]
fn things_that_only_look_alike_are_not_songs() {
    let story = |seed| noise(seed, secs(500.0));
    assert_eq!(same_song(&story(1), &story(2)), None, "คนละเสียง");
    // โลโก้ค่าย ภาพคั่นโฆษณา
    let logo = noise(5, secs(12.0));
    let short = [episode(1, 5.0, &logo, 400.0), episode(2, 9.0, &logo, 400.0)];
    assert_eq!(same_song(&short[0], &short[1]), None, "สั้นเกินไป");
    // ตอนรวมฉากเก่า
    let recap = noise(6, secs(300.0));
    let long = [
        episode(1, 5.0, &recap, 200.0),
        episode(2, 40.0, &recap, 200.0),
    ];
    assert_eq!(same_song(&long[0], &long[1]), None, "ยาวเกินไป");
    // เงียบยาวเหมือนกัน
    let quiet = vec![0x2A3B_4C5D; secs(90.0)];
    let hush = [
        episode(1, 5.0, &quiet, 300.0),
        episode(2, 80.0, &quiet, 300.0),
    ];
    assert_eq!(same_song(&hush[0], &hush[1]), None, "เงียบเหมือนกัน");
    assert_eq!(same_song(&[], &story(1)), None);
}

#[test]
fn one_odd_neighbour_cannot_decide_alone() {
    let song = Some([90.0, 180.0]);
    assert_eq!(
        agreed(&[song, None, Some([90.5, 180.2])], 3),
        Some([90.5, 180.2])
    );
    // ฉากเก่าที่ฉายซ้ำตอนเดียว
    assert_eq!(agreed(&[Some([300.0, 370.0]), None, None], 3), None);
    assert_eq!(agreed(&[song, Some([300.0, 370.0]), None, None], 4), None);
    // มีสองตอนในโฟลเดอร์ มีคู่เดียวให้เทียบ
    assert_eq!(agreed(&[song], 1), song);
    // ตั้งใจเทียบสามตอนแต่อ่านได้ตอนเดียว ยังต้องมีสองตอนยืนยัน
    assert_eq!(agreed(&[song], 3), None);
    assert_eq!(agreed(&[], 0), None);
}

/// เพลงเปลี่ยนกลางซีซัน ตอนตรงรอยต่อเทียบกับทั้งสองฝั่ง ได้เพลงของตัวเอง
#[test]
fn a_song_that_changes_mid_season_still_works() {
    let (first, second) = (noise(7, secs(90.0)), noise(8, secs(90.0)));
    let show: Vec<Vec<u32>> = (0..8)
        .map(|n| {
            let song = if n < 4 { &first } else { &second };
            episode(20 + n, 30.0 + 10.0 * n as f64, song, 300.0)
        })
        .collect();
    for (n, me) in show.iter().enumerate() {
        let near = show
            .iter()
            .enumerate()
            .filter(|(o, _)| *o != n && o.abs_diff(n) <= 3);
        let found: Vec<_> = near
            .map(|(_, other)| same_song(me, other).map(|s| s.a.map(at)))
            .collect();
        let [from, to] = agreed(&found, found.len()).unwrap_or_else(|| panic!("ตอน {n} หาไม่เจอ"));
        let want = 30.0 + 10.0 * n as f64;
        assert!(
            (from - want).abs() < 0.6 && (to - want - 90.0).abs() < 0.6,
            "ตอน {n} {from} {to}"
        );
    }
}
