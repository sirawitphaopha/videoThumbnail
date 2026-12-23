use super::*;

const ROOM: Room = Room {
    start: Dial {
        level: 90,
        width: 640,
    },
    least: Dial {
        level: 40,
        width: 160,
    },
};

/// ขนาดโตตามคุณภาพและพื้นที่ภาพ · คืนผลกับค่าที่ลองทุกรอบ
fn tried(limit: u64, weight: f64) -> (Fit<u64>, Vec<Dial>) {
    let mut all = vec![];
    let fit = squeeze(ROOM, limit, &mut |dial| {
        all.push(dial);
        let area = f64::from(dial.width).powf(1.8) / f64::from(640).powf(1.8);
        let bytes = (weight * area * (f64::from(dial.level) / 30.0).exp()) as u64;
        Ok::<_, ()>((bytes, bytes))
    });
    (fit.unwrap(), all)
}

const WEIGHT: f64 = 50_000.0;

#[test]
fn small_enough_already_is_made_once() {
    let (fit, all) = tried(2_000_000, WEIGHT);
    assert!(matches!(fit, Fit::Made(dial, _) if dial == ROOM.start));
    assert_eq!(all.len(), 1);
}

/// ลดคุณภาพก่อน ภาพยังกว้างเท่าเดิม และได้ใกล้ที่จำกัด ไม่ลดเกินจำเป็น
#[test]
fn quality_goes_down_first() {
    let (fit, all) = tried(500_000, WEIGHT);
    let Fit::Made(dial, bytes) = fit else {
        panic!("{fit:?}")
    };
    assert_eq!(dial.width, 640);
    assert!((40..90).contains(&dial.level), "{dial:?}");
    assert!((400_000..=500_000).contains(&bytes), "{bytes}");
    assert!(all.len() <= 2 + TURNS);
}

/// คุณภาพต่ำสุดแล้วยังเกิน จึงลดความกว้าง
#[test]
fn width_goes_down_after_quality() {
    let (fit, all) = tried(80_000, WEIGHT);
    let Fit::Made(dial, bytes) = fit else {
        panic!("{fit:?}")
    };
    assert_eq!(dial.level, 40);
    assert!(
        (160..640).contains(&dial.width) && dial.width.is_multiple_of(2),
        "{dial:?}"
    );
    assert!((60_000..=80_000).contains(&bytes), "{bytes}");
    assert!(all.len() <= 3 + TURNS);
}

/// ทำไม่ได้บอกเล็กสุดที่ทำได้จริง ไม่ใช่เลขที่เดา
#[test]
fn impossible_tells_the_smallest() {
    let (fit, all) = tried(1_000, WEIGHT);
    let Fit::Never { dial, bytes } = fit else {
        panic!("{fit:?}")
    };
    assert_eq!(dial, ROOM.least);
    assert_eq!(all.last(), Some(&ROOM.least));
    assert!((10_000..30_000).contains(&bytes), "{bytes}");
}

/// ไม่มีคุณภาพให้ลด เช่น WebP แบบไม่เสียคุณภาพ ลดความกว้างเลย
#[test]
fn no_quality_to_give_means_width() {
    let room = Room {
        start: Dial {
            level: 80,
            width: 640,
        },
        least: Dial {
            level: 80,
            width: 160,
        },
    };
    let mut levels = vec![];
    let fit = squeeze(room, 300_000, &mut |dial| {
        levels.push(dial.level);
        let bytes = u64::from(dial.width) * 1000;
        Ok::<_, ()>((bytes, ()))
    });
    assert!(matches!(fit, Ok(Fit::Made(dial, ())) if dial.width <= 300 && dial.width > 250));
    assert!(levels.iter().all(|l| *l == 80));
}

/// ทุกขนาดที่จำกัด ได้ไฟล์ไม่เกินเสมอ หรือบอกว่าไม่ได้
#[test]
fn never_goes_over_the_limit() {
    for limit in (1_000..1_200_000).step_by(7_331) {
        let (fit, all) = tried(limit, WEIGHT);
        match fit {
            Fit::Made(_, bytes) => assert!(bytes <= limit, "{limit} {bytes}"),
            Fit::Never { bytes, .. } => assert!(bytes > limit, "{limit} {bytes}"),
        }
        assert!(all.len() <= 3 + TURNS, "{limit} ลอง {} รอบ", all.len());
        assert!(all.iter().all(|d| d.width >= 160 && d.level >= 40));
    }
}

/// หยุดกลางทาง หยุดทันที ไม่ลองต่อ
#[test]
fn a_failure_ends_it() {
    let mut turns = 0;
    let fit: Result<Fit<()>, &str> = squeeze(ROOM, 10, &mut |_| {
        turns += 1;
        if turns == 3 {
            Err("หยุด")
        } else {
            Ok((1_000_000, ()))
        }
    });
    assert_eq!((fit, turns), (Err("หยุด"), 3));
}
