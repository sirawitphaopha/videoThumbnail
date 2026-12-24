use super::*;

const HIGH: usize = 54;

/// ภาพจากสูตร ค่าที่ (กว้าง สูง) เป็นส่วนของภาพ 0 ถึง 1
fn picture(at: f64, value: impl Fn(f64, f64) -> f64) -> Small {
    let dot = |i: usize| {
        let (x, y) = (i % WIDE, i / WIDE);
        let part = |v: usize, of: usize| (v as f64 + 0.5) / of as f64;
        value(part(x, WIDE), part(y, HIGH)).clamp(0.0, 255.0) as u8
    };
    Small {
        at,
        light: (0..WIDE * HIGH).map(dot).collect(),
    }
}

fn hills(x: f64, y: f64) -> f64 {
    120.0 + 60.0 * (x * 9.0).sin() + 50.0 * (y * 7.0 + x * 3.0).cos()
}

fn whole(p: &Small) -> Grid {
    grid(&p.light, Area::whole(HIGH)).unwrap()
}

#[test]
fn same_picture_is_one_and_others_are_far() {
    let own = whole(&picture(0.0, hills));
    assert!((own.alike(&own) - 1.0).abs() < 1e-4);
    // อีกเจ้าทำภาพมืดลงและคอนทราสต์จัดขึ้น ยังเป็นภาพเดียวกัน
    let graded = whole(&picture(0.0, |x, y| hills(x, y) * 0.7 + 10.0));
    assert!(own.alike(&graded) > 0.995);
    let other = whole(&picture(0.0, |x, y| 200.0 * x * y + 20.0));
    assert!(own.alike(&other) < 0.5);
}

#[test]
fn one_colour_has_nothing_to_compare() {
    let flat = picture(0.0, |_, _| 90.0);
    assert_eq!(grid(&flat.light, Area::whole(HIGH)), None);
}

/// ไฟล์หนึ่งมีขอบดำบนล่าง อีกไฟล์ตัดออกแล้ว
#[test]
fn bars_are_cut_before_comparing() {
    let barred = picture(0.0, |x, y| {
        let inner = (y - 0.13) / 0.74;
        if (0.0..1.0).contains(&inner) {
            hills(x, inner)
        } else {
            0.0
        }
    });
    let area = Area::without_bars(std::slice::from_ref(&barred), HIGH);
    assert_eq!(
        (area.top, area.bottom, area.left, area.right),
        (7, 47, 0, WIDE)
    );
    let own = whole(&picture(0.0, hills));
    let cut = grid(&barred.light, area).unwrap();
    assert!(own.alike(&cut) > 0.99, "{}", own.alike(&cut));
    assert!(own.alike(&whole(&barred)) < 0.9);
}

/// ฉากมืดที่มีไฟดวงเดียวไม่ใช่หนังที่มีขอบดำหนา
#[test]
fn one_lamp_in_the_dark_is_not_bars() {
    let lamp = picture(0.0, |x, y| {
        if (0.45..0.55).contains(&x) && (0.4..0.6).contains(&y) {
            220.0
        } else {
            0.0
        }
    });
    let black = picture(0.0, |_, _| 0.0);
    for frames in [vec![lamp], vec![black], vec![]] {
        assert_eq!(Area::without_bars(&frames, HIGH), Area::whole(HIGH));
    }
}

/// ทุกช่องกินจุดรวมกันได้หนึ่งพอดี ไม่ว่าจะแบ่งลงตัวไหม
#[test]
fn shares_add_up() {
    for (from, to, parts) in [(0, 96, 32), (7, 47, 18), (3, 20, 18), (0, 5, 32)] {
        for part in shares(from, to, parts) {
            let sum: f32 = part.iter().map(|p| p.1).sum();
            assert!((sum - 1.0).abs() < 1e-3, "{from} {to} {parts} {sum}");
            assert!(part.iter().all(|p| (from..to).contains(&p.0)));
        }
    }
}
