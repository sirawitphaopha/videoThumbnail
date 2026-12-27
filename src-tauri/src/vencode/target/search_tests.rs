use super::*;
use crate::vencode::codecs::{Codec, table};

/// คะแนนที่ได้ รับ 0 คือชัดสุดถึง 1 คือเลขที่ภาพแย่สุด
type Curve = Box<dyn Fn(f64) -> f64>;

fn by_quality() -> impl Iterator<Item = &'static Codec> {
    table().codecs.iter().filter(|c| c.takes(&"crf".into()))
}

/// ไล่จนจบกับเส้นคะแนน curve
fn walk(range: CrfRange, target: f64, curve: &dyn Fn(f64) -> f64) -> (Search, Vec<(f64, f64)>) {
    let mut search = Search::new(range, target);
    let mut rounds = vec![];
    while let Some(value) = search.ask() {
        assert!(rounds.len() < 20, "วนไม่จบ {rounds:?}");
        let away = if range.higher_is_better {
            range.max - value
        } else {
            value - range.min
        };
        let got = curve(away / (range.max - range.min));
        search.learn(value, got);
        rounds.push((value, got));
    }
    (search, rounds)
}

/// คะแนนแบบต่าง ๆ ที่ตัววัดให้จริง โค้งแบน โค้งรูปตัวเอส เส้นตรง ทำได้ไม่ถึงร้อย และสั่นไม่เรียงตามเลข
fn curves(hard: f64) -> Vec<(&'static str, Curve)> {
    let bend = move |x: f64| 100.0 - 0.12 * (x * 51.0 * hard).powf(1.6);
    vec![
        ("โค้ง", Box::new(bend)),
        (
            "ตัวเอส",
            Box::new(move |x| 100.0 / (1.0 + ((x * 51.0 * hard - 38.0) / 5.0).exp())),
        ),
        ("ตรง", Box::new(move |x| 98.0 - 56.0 * x * hard)),
        ("ไม่ถึงร้อย", Box::new(move |x| bend(x) - 8.0)),
        ("สั่น", Box::new(move |x| bend(x) + (x * 1900.0).sin() * 1.2)),
        ("เท่ากันหมด", Box::new(|_| 91.0)),
        ("กลับทาง", Box::new(|x| 60.0 + 30.0 * x)),
    ]
}

/// ทุกตัวเข้ารหัส ทุกเส้น ทุกคะแนน · จบในหกรอบ ลงขั้น ไม่ลองซ้ำ ตอบค่าที่ลองแล้วซึ่งถึงคะแนนและไฟล์เล็กสุด
#[test]
fn every_encoder_ends_with_an_honest_answer() {
    let mut walked = 0;
    for codec in by_quality() {
        let range = codec.crf;
        for hard in [0.4, 0.8, 1.0, 1.4, 1.9] {
            for (name, curve) in curves(hard) {
                for target in (30..=100).step_by(5).map(f64::from) {
                    let (search, rounds) = walk(range, target, &curve);
                    let here = format!("{} {name} ยาก {hard} ตั้ง {target} {rounds:?}", codec.id);
                    assert!((1..=MOST).contains(&rounds.len()), "{here}");
                    for (n, (value, _)) in rounds.iter().enumerate() {
                        assert_eq!(range.refuses(codec.label, *value), None, "{here}");
                        assert!(!rounds[..n].iter().any(|r| r.0 == *value), "ลองซ้ำ {here}");
                    }
                    // ไกลจากค่าที่ชัดสุดเท่าไหร่ มากคือไฟล์เล็กกว่า
                    let best = if range.higher_is_better {
                        range.max
                    } else {
                        range.min
                    };
                    let away = |value: f64| (value - best).abs();
                    let reached = || rounds.iter().filter(|r| r.1 >= target);
                    match search.chosen() {
                        Some(at) => {
                            assert!(rounds[at].1 >= target, "{here}");
                            assert!(reached().all(|r| away(r.0) <= away(rounds[at].0)), "{here}");
                        }
                        None => {
                            assert_eq!(reached().count(), 0, "{here}");
                            assert!(rounds.iter().any(|r| r.0 == best), "ไม่ได้ลองค่าที่ชัดสุด {here}");
                            let top = rounds.iter().map(|r| r.1).fold(f64::MIN, f64::max);
                            assert_eq!(rounds[search.best().unwrap()].1, top, "{here}");
                        }
                    }
                    walked += 1;
                }
            }
        }
    }
    assert!(walked > 5000, "{walked}");
}

/// ไฟล์ไม่ใหญ่เกินจำเป็น · เกินที่ตั้งไม่ถึงสองคะแนน แม้เส้นคะแนนของ VMAF ที่ดิ่งลงกลางทาง
#[test]
fn the_answer_is_not_wasteful() {
    for codec in by_quality().filter(|c| c.crf.step < 1.0) {
        for hard in [0.5, 0.9, 1.3, 1.8] {
            for (name, curve) in curves(hard).into_iter().take(4) {
                // เส้นรูปตัวเอสแบนทั้งบนและล่าง คะแนนที่คนตั้งกับ VMAF อยู่ช่วงบน
                let low = if name == "ตัวเอส" { 88 } else { 70 };
                for target in (low..=91).step_by(3).map(f64::from) {
                    let (search, rounds) = walk(codec.crf, target, &curve);
                    let Some(at) = search.chosen() else { continue };
                    let over = rounds[at].1 - target;
                    // ขั้นถัดไปไม่มี หรือลองแล้วไม่ถึง ไม่มีอะไรเล็กกว่านี้ให้เลือก · Theora ห่างกันขั้นละเกินสองคะแนนได้
                    let next = search.tried[at].rung + 1;
                    let tight =
                        next > search.ladder.last || search.missed().any(|t| t.rung == next);
                    assert!(
                        over < 2.0 || tight,
                        "{} {name} ยาก {hard} ตั้ง {target} เกิน {over:.2} {rounds:?}",
                        codec.id
                    );
                }
            }
        }
    }
}

/// เส้นบอกว่าแม้ค่าที่ชัดสุดก็ไม่ถึง ลองค่านั้นเลย ไม่ต้องไล่จนครบหกรอบ
#[test]
fn an_impossible_target_is_known_early() {
    let x265 = codecs_crf("x265");
    let (search, rounds) = walk(x265, 100.0, &|x| 96.0 - 40.0 * x);
    assert_eq!(search.chosen(), None);
    assert_eq!(rounds.len(), 3, "{rounds:?}");
    assert_eq!(rounds[2].0, 0.0);
    assert_eq!(search.best(), Some(2));
}

/// หยุดเมื่อเกินไม่ถึงครึ่งคะแนน · เริ่มที่ค่าตั้งต้นของตัวเข้ารหัสเสมอ
#[test]
fn close_enough_stops_at_once() {
    for (got, more) in [(85.0, false), (85.5, false), (85.6, true), (84.9, true)] {
        let mut search = Search::new(codecs_crf("x264"), 85.0);
        assert_eq!(search.ask(), Some(23.0));
        search.learn(23.0, got);
        assert_eq!(search.ask().is_some(), more, "{got}");
    }
}

/// ค่าติดกันหนึ่งขั้นลองแล้วทั้งคู่ ไม่มีอะไรให้ลองอีก
#[test]
fn neighbours_end_the_search() {
    let mut search = Search::new(codecs_crf("vp9"), 85.0);
    for (value, got) in [(31.0, 87.0), (32.0, 83.0)] {
        search.learn(value, got);
    }
    assert_eq!((search.ask(), search.chosen()), (None, Some(0)));
}

/// เลขที่มีทศนิยมไม่มีเศษจากการคูณ และ Theora เลขมากคือชัดกว่า
#[test]
fn values_are_clean_on_every_step() {
    let ladder = Ladder::new(codecs_crf("x265"));
    let texts: Vec<String> = (0..=ladder.last)
        .map(|r| ladder.value(r).to_string())
        .collect();
    assert!(texts.iter().all(|t| t.len() <= 4), "{texts:?}");
    let theora = codecs_crf("theora");
    let ladder = Ladder::new(theora);
    assert_eq!(ladder.value(0), theora.max);
    for codec in by_quality() {
        let ladder = Ladder::new(codec.crf);
        for rung in 0..=ladder.last {
            assert_eq!(ladder.rung(ladder.value(rung)), rung, "{}", codec.id);
        }
    }
}

fn codecs_crf(id: &str) -> CrfRange {
    crate::vencode::codecs::find(id).unwrap().crf
}
