use super::*;

fn item(n: usize, film: u64, duration: f64) -> Item {
    let mut x = film.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    let mut next = || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        u128::from(x >> 8)
    };
    let looks = (0..60).map(|k| Look {
        at: 180.0 + n as f64 + 4.0 * f64::from(k),
        hash: next() << 70 | next() << 30 | next(),
    });
    Item {
        key: format!("{n:04}"),
        stamp: "ก".into(),
        duration,
        looks: looks.collect(),
    }
}

/// ทุกคู่ถูกเทียบครั้งเดียว เจอคู่ครบ เวลาตรงทิศกับกุญแจ ไม่ว่าเรื่องไหนมาก่อน
#[test]
fn every_pair_is_found_once_in_any_order() {
    let items = [
        item(3, 7, 3600.0),
        item(1, 7, 3610.0),
        item(2, 8, 3600.0),
        item(4, 7, 5000.0),
    ];
    for split in 0..=items.len() {
        let mut judged = Judged::default();
        let all = |judged: &mut Judged, items: &[Item]| {
            let known: Vec<bool> = items
                .iter()
                .map(|i| judged.knows(&i.key, &i.stamp))
                .collect();
            let at = |i: &Item| items.iter().position(|x| x.key == i.key).unwrap();
            catch_up(
                items,
                |i| known[at(i)],
                |i, found| {
                    judged.learn(i, found);
                    true
                },
            );
        };
        all(&mut judged, &items[..split]);
        all(&mut judged, &items);
        let [(pair, at)] = judged.pairs.iter().collect::<Vec<_>>()[..] else {
            panic!("{split} {:?}", judged.pairs);
        };
        assert_eq!(*pair, pair_key("0001", "0003"));
        assert!((at[1] - at[0] - 2.0).abs() < 0.01, "{at:?}");
        assert!(items.iter().all(|i| judged.knows(&i.key, "ก")));
    }
}

/// ไฟล์ที่ถูกแทนที่ด้วยเรื่องอื่น คู่เดิมหายไป
#[test]
fn a_replaced_film_loses_its_old_pairs() {
    let (a, b) = (item(1, 7, 3600.0), item(2, 7, 3600.0));
    let mut judged = Judged::default();
    judged.learn(&a, vec![]);
    judged.learn(&b, matches(&b, [&a].into_iter()));
    assert_eq!(judged.pairs.len(), 1);
    let new = Item {
        stamp: "ข".into(),
        ..item(2, 9, 3600.0)
    };
    assert!(!judged.knows(&new.key, &new.stamp));
    judged.learn(&new, matches(&new, [&a].into_iter()));
    assert!(judged.pairs.is_empty() && judged.knows("0002", "ข"));
}

/// คลังพันเรื่องเทียบครบในเวลาที่รอได้ และจำเฉพาะคู่ที่ตรง
#[test]
fn a_thousand_films_stay_small() {
    let items: Vec<Item> = (0..1000)
        .map(|n| item(n, n as u64 / 2 + 1, 7000.0 + (n % 50) as f64))
        .collect();
    let mut judged = Judged::default();
    let begun = std::time::Instant::now();
    catch_up(
        &items,
        |_| false,
        |i, found| {
            judged.learn(i, found);
            true
        },
    );
    assert_eq!(judged.pairs.len(), 500);
    // เพดานหลวม เครื่องที่ทำงานอื่นอยู่ก็ผ่าน จับเฉพาะตอนช้าลงเป็นเท่าตัวของเดิมหลายเท่า
    let took = begun.elapsed();
    assert!(took < std::time::Duration::from_secs(60), "{took:?}");
}
