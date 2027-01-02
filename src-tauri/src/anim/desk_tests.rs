use super::super::spec::Kind;
use super::super::testkit::{Room, film, paper, spec};
use super::*;

fn long(play: Play, width: u32) -> AnimSpec {
    AnimSpec {
        from: 100.0,
        to: 130.0,
        width,
        play,
        ..AnimSpec::default()
    }
}

fn part(spec: &AnimSpec) -> Option<(f64, f64)> {
    let plan = Plan::new(spec, paper(1920, 1080, 24.0)).unwrap();
    part_of(spec, &plan, 3.0).map(|p| (p.from, p.to))
}

/// ช่วงสั้นลองทั้งช่วง ยาวแล้วลองฝั่งที่ไฟล์เล่นก่อน ไม่เกินสามวินาที
#[test]
fn long_ranges_try_the_part_that_plays_first() {
    let mut short = long(Play::Forward, 480);
    short.to = 103.0;
    assert_eq!(part(&short), None);
    let (from, to) = part(&long(Play::Forward, 480)).unwrap();
    assert_eq!(from, 100.0);
    assert!((1.0..=3.0).contains(&(to - from)), "{to}");
    let (from, to) = part(&long(Play::Back, 480)).unwrap();
    assert_eq!(to, 130.0);
    assert!((1.0..=3.0).contains(&(to - from)), "{from}");
    // เฟรมแรกของส่วนที่ลองเป็นเฟรมที่ไฟล์เต็มมีด้วย ครึ่งหนึ่งของ 24 คือเฟรมคู่
    let (from, _) = part(&long(Play::Back, 480)).unwrap();
    let skipped = (from - 100.0) * 12.0;
    assert!((skipped - skipped.round()).abs() < 1e-6, "{from}");
}

/// ได้ยาวเท่าที่ขอ ขอเกินช่วงคือลองทั้งช่วง ขอสั้นแค่ไหนก็ยังพอเห็นว่าขยับ (BUGS ข้อ 1359)
#[test]
fn the_sample_is_as_long_as_asked() {
    let spec = long(Play::Forward, 480);
    let plan = Plan::new(&spec, paper(1920, 1080, 24.0)).unwrap();
    let seconds = |sample| part_of(&spec, &plan, sample).map(|p| p.to - p.from);
    for want in [1.0, 3.0, 10.0, 29.0] {
        let got = seconds(want).unwrap();
        assert!((got - want).abs() < 0.05, "{want} {got}");
    }
    assert_eq!(seconds(30.0), None);
    assert_eq!(seconds(3600.0), None);
    let few = seconds(0.01).unwrap();
    assert!(few * plan.rate.fps() >= 7.9, "{few}");
}

#[test]
fn whole_size_is_a_range_only_when_guessed() {
    let all = Whole::of(1000, 1.0);
    assert_eq!((all.low, all.bytes, all.high), (1000, 1000, 1000));
    let some = Whole::of(1000, 10.0);
    assert_eq!((some.low, some.bytes, some.high), (7000, 10_000, 14_000));
}

/// เปลี่ยนคุณภาพใช้ม้วนเดิม เปลี่ยนภาพถ่ายใหม่ · ปิดหน้าต่างแล้วไม่เหลืออะไร
#[test]
fn a_roll_is_reused_until_the_window_closes() {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let kept = || {
        let kept = room.desk.roll.lock_or_recover();
        kept.as_ref().map(|k| k.roll.file.clone())
    };
    let mut s = spec(Kind::Gif, 0.0, 1.0);
    let first = room.attempt(&film, &s).unwrap();
    let roll = kept().unwrap();
    assert!(roll.is_file());
    s.quality = 30;
    let second = room.attempt(&film, &s).unwrap();
    assert_eq!(kept(), Some(roll.clone()));
    assert_ne!(first.file, second.file);
    s.width = 120;
    room.attempt(&film, &s).unwrap();
    assert_ne!(kept(), Some(roll.clone()));
    assert!(!roll.exists(), "ม้วนเก่าต้องคืนที่ว่าง");
    // หน้าต่างอื่นปิด ของหน้าต่างนี้ยังอยู่
    room.desk.forget("อื่น");
    assert!(Path::new(&second.file).is_file() && kept().is_some());
    for quality in [40, 50, 60] {
        s.quality = quality;
        room.attempt(&film, &s).unwrap();
    }
    assert!(!Path::new(&first.file).exists(), "ไฟล์ลองเก่าไม่สะสม");
    let left = std::fs::read_dir(room.shelf()).unwrap().count();
    assert_eq!(left, KEEP + 1, "{:?}", room.listing());
    room.desk.forget("ลอง");
    assert!(kept().is_none());
    assert_eq!(std::fs::read_dir(room.shelf()).unwrap().count(), 0);
}

/// ปิดหน้าต่างระหว่างลอง ไม่ว่าจังหวะไหน ไม่มีม้วนหรือไฟล์ลองค้างไว้โดยไม่มีหน้าต่าง
#[test]
fn closing_while_trying_leaves_nothing() {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let path = film.to_string_lossy();
    let s = spec(Kind::Webp, 0.0, 1.0);
    let ask = Ask {
        id: "ลอง",
        path: &path,
        spec: &s,
    };
    let left = || std::fs::read_dir(room.shelf()).map_or(0, Iterator::count);
    let mut stopped = 0;
    for turn in 0..40 {
        let closed = AtomicBool::new(false);
        let stop = || closed.load(Ordering::SeqCst);
        let end = std::thread::scope(|scope| {
            let trying = scope
                .spawn(|| room.with(&stop, |cx| room.desk.attempt(&ask, 3.0, &room.shelf(), cx)));
            std::thread::sleep(Duration::from_millis(turn * 15));
            // ลำดับเดียวกับ anim_stop ยกธงหยุดก่อน แล้วค่อยทิ้งของ
            closed.store(true, Ordering::SeqCst);
            room.desk.forget(ask.id);
            trying.join().unwrap()
        });
        match end {
            Err(Miss::Stopped) => stopped += 1,
            Ok(_) => {}
            Err(why) => panic!("{why:?}"),
        }
        assert_eq!(left(), 0, "{turn} {:?}", room.listing());
    }
    assert!(stopped > 0);
}

/// ช่วงที่หนังเสีย ภาพครบทุกเฟรมแต่แตก ต้องบอกตอนบันทึก (BUGS ข้อ 1526)
#[test]
fn broken_pictures_are_told() {
    assert_eq!(flaw_note(0), None);
    assert!(flaw_note(3).unwrap().contains("3 จุด"));
}
