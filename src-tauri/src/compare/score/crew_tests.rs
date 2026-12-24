use super::super::super::Size;
use super::super::side::Light;
use super::*;

fn sight(width: u32, height: u32) -> Sight {
    Sight {
        size: Size { width, height },
        light: Light::Sdr,
        deep: false,
    }
}

/// ภาพใหญ่ทำพร้อมกันน้อยลง ภาพหนึ่งกินแรมหลายร้อย MB ระหว่างคิด
#[test]
fn big_pictures_use_fewer_hands() {
    let cores = std::thread::available_parallelism().unwrap().get();
    let most = cores.saturating_sub(2).max(1);
    assert_eq!(hands(&sight(320, 180)), most);
    assert_eq!(hands(&sight(1920, 1080)), most.min(4));
    assert_eq!(hands(&sight(3840, 2160)), 1);
    assert_eq!(hands(&sight(7680, 4320)), 1);
    assert_eq!(hands(&sight(0, 0)), most, "ขนาดเพี้ยนต้องไม่หารศูนย์");
}

/// คนหนึ่งล้ม ที่เหลือเลิกตาม ไม่ค้างรอ และเหตุแรกไม่ถูกกลบ
#[test]
fn a_failure_ends_the_whole_crew() {
    let sight = sight(64, 48);
    let judge = Judge {
        score: |a: &[u8], b: &[u8]| sight.score(ScoreKind::Ssimulacra2, a, b),
        scored: Mutex::default(),
        failed: Mutex::default(),
        quit: AtomicBool::new(false),
    };
    let mut given = 0;
    let mut frame = || {
        given += 1;
        let dots = vec![0; if given == 3 { 10 } else { 64 * 48 * 3 }];
        let at = f64::from(given);
        Ok((given < 500).then_some(Frame { at, dots }))
    };
    let mut same = 0;
    let mut other = || {
        same += 1;
        let at = f64::from(same);
        let dots = vec![0; 64 * 48 * 3];
        Ok(Some(Frame { at, dots }))
    };
    let mut pairs = Pairs::new(&mut frame, &mut other, 0.1);
    let (send, take) = sync_channel(1);
    let take = Mutex::new(take);
    std::thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| judge.work(&take));
        }
        deal(&mut pairs, send, &mut |_| {}).unwrap();
    });
    assert!(judge.failed.lock_or_recover().is_some());
    assert!(judge.scored.lock_or_recover().len() < 100, "ล้มแล้วยังทำต่อ");
}

/// ห้องสมุดให้คะแนนล้มทุกภาพ ต้องได้เหตุผลกลับมา ไม่ค้าง
#[test]
fn a_crashing_scorer_does_not_hang_the_crew() {
    let judge = Judge {
        score: |_: &[u8], _: &[u8]| panic!("ล้มเพื่อเทส"),
        scored: Mutex::default(),
        failed: Mutex::default(),
        quit: AtomicBool::new(false),
    };
    let numbered = || {
        let mut n = 0;
        move || {
            n += 1;
            let at = f64::from(n);
            Ok((n <= 50).then(|| Frame {
                at,
                dots: vec![0; 3],
            }))
        }
    };
    let (mut base, mut film) = (numbered(), numbered());
    let mut pairs = Pairs::new(&mut base, &mut film, 0.1);
    let (send, take) = sync_channel(1);
    let take = Mutex::new(take);
    std::thread::scope(|s| {
        for _ in 0..4 {
            s.spawn(|| judge.work(&take));
        }
        deal(&mut pairs, send, &mut |_| {}).unwrap();
    });
    let why = judge.failed.lock_or_recover().take();
    assert_eq!(why.as_deref(), Some("ตัวให้คะแนนหยุดทำงานกลางภาพ"));
}
