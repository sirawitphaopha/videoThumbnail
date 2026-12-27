use std::sync::atomic::AtomicUsize;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use super::*;
use crate::app::testkit::TempDir;
use crate::compare::Size;

fn fresh(frame: u64, bytes: usize) -> Fresh {
    Fresh {
        png: vec![frame as u8; bytes],
        shot: CompareShot {
            path: "หนัง.mkv".into(),
            file: String::new(),
            frame: Some(frame),
            pts: 0.0,
            kind: "I".into(),
            width: 10,
            height: 10,
            shown: Size::default(),
            notes: vec![],
        },
    }
}

/// ทำช้า ๆ จนกว่าจะเสร็จหรือถูกสั่งหยุด
fn slow(stop: Stop, frame: u64, wait: Duration) -> Result<Fresh, Miss> {
    let started = Instant::now();
    while started.elapsed() < wait {
        if stop() {
            return Err(Miss::Stopped);
        }
        std::thread::sleep(Duration::from_millis(2));
    }
    Ok(fresh(frame, 10))
}

/// ขอภาพ หยิบบัตรคิวตอนขอ
fn ask(shots: &Shots, film: &str, key: &str, make: Make) -> Answer {
    let turn = shots.turn();
    shots.ask(&Ask { film, key, turn }, make)
}

const LONG: Duration = Duration::from_secs(20);

#[test]
fn second_ask_uses_the_same_picture() {
    let dir = TempDir::new("cmp-shots");
    let shots = Shots::new(dir.path().join("ภาพ"), ROOM);
    let made = AtomicUsize::new(0);
    let make = |_: Stop| {
        made.fetch_add(1, Ordering::SeqCst);
        Ok(fresh(7, 10))
    };
    let first = ask(&shots, "หนัง", "ก", &make).unwrap();
    assert_eq!(first, ask(&shots, "หนัง", "ก", &make).unwrap());
    assert_eq!(made.load(Ordering::SeqCst), 1);
    assert_eq!(std::fs::read(&first.file).unwrap(), vec![7u8; 10]);
    assert_eq!(shots.ours(&first.file), Some(PathBuf::from(&first.file)));
    assert_eq!(shots.ours("C:\\Windows\\win.ini"), None);
    // มีคนลบไฟล์ชั่วคราว ทำใหม่ ไม่ส่งที่อยู่ที่ไม่มีไฟล์
    std::fs::remove_file(&first.file).unwrap();
    assert_eq!(shots.ours(&first.file), None);
    let again = ask(&shots, "หนัง", "ก", &make).unwrap();
    assert!(Path::new(&again.file).is_file());
    assert_eq!(made.load(Ordering::SeqCst), 2);
}

/// คำขอใหม่ของไฟล์เดียวกันหยุดตัวเก่าทันที ไฟล์อื่นไม่โดนด้วย
#[test]
fn a_new_ask_replaces_the_old_one_of_that_film_only() {
    let dir = TempDir::new("cmp-replace");
    let shots = Shots::new(dir.path().into(), ROOM);
    let (tell, told) = mpsc::channel();
    std::thread::scope(|s| {
        let begin = |film: &'static str, wait: Duration| {
            let (shots, tell) = (&shots, tell.clone());
            s.spawn(move || {
                ask(shots, film, &format!("{film} เก่า"), &|stop| {
                    tell.send(()).unwrap();
                    slow(stop, 1, wait)
                })
            })
        };
        let old = begin("ก", LONG);
        let other = begin("ข", Duration::from_millis(300));
        told.recv().unwrap();
        told.recv().unwrap();
        let started = Instant::now();
        let new = ask(&shots, "ก", "ก ใหม่", &|_| Ok(fresh(2, 10))).unwrap();
        assert_eq!(new.frame, Some(2));
        assert_eq!(old.join().unwrap(), Err(Miss::Stopped));
        assert!(started.elapsed() < Duration::from_secs(5));
        assert_eq!(other.join().unwrap().unwrap().frame, Some(1));
    });
    assert!(shots.jobs.lock().unwrap().is_empty(), "งานที่จบแล้วต้องไม่ค้าง");
}

/// ขอภาพเดิมซ้ำระหว่างที่กำลังทำ รอผลตัวเดียวกัน ไม่ทำสองครั้ง ไม่ยกเลิกกันเอง
#[test]
fn asking_twice_waits_for_the_first() {
    let dir = TempDir::new("cmp-twice");
    let shots = Shots::new(dir.path().into(), ROOM);
    let made = AtomicUsize::new(0);
    let make = |stop: Stop| {
        made.fetch_add(1, Ordering::SeqCst);
        slow(stop, 5, Duration::from_millis(200))
    };
    let answers: Vec<Answer> = std::thread::scope(|s| {
        let one = |_| s.spawn(|| ask(&shots, "ก", "เดิม", &make));
        let all: Vec<_> = (0..4).map(one).collect();
        all.into_iter().map(|t| t.join().unwrap()).collect()
    });
    assert!(answers.iter().all(|a| a.as_ref().unwrap().frame == Some(5)));
    assert_eq!(made.load(Ordering::SeqCst), 1);
}

/// ภาพที่ทำรอไว้หลีกทางให้คำขอจริง และคำขอจริงของภาพเดียวกันใช้ต่อได้
#[test]
fn work_ahead_gives_way() {
    let dir = TempDir::new("cmp-ahead");
    let shots = Shots::new(dir.path().into(), ROOM);
    let (tell, told) = mpsc::channel();
    std::thread::scope(|s| {
        let tell_one = tell.clone();
        let shots = &shots;
        let ahead = s.spawn(move || {
            shots.ahead("ก", "ถัดไป", &|stop| {
                tell_one.send(()).unwrap();
                slow(stop, 9, LONG)
            });
        });
        told.recv().unwrap();
        assert_eq!(
            ask(shots, "ก", "จริง", &|_| Ok(fresh(1, 10))).unwrap().frame,
            Some(1)
        );
        ahead.join().unwrap();
        // มีคนรอภาพของไฟล์นี้อยู่ ไม่เริ่มทำรอ
        let tell = tell.clone();
        let real = s.spawn(move || {
            ask(shots, "ก", "จริงสอง", &|stop| {
                tell.send(()).unwrap();
                slow(stop, 2, Duration::from_millis(200))
            })
        });
        told.recv().unwrap();
        shots.ahead("ก", "ถัดไป", &|_| panic!("ไม่ควรเริ่ม"));
        assert_eq!(real.join().unwrap().unwrap().frame, Some(2));
    });
    shots.ahead("ก", "ถัดไป", &|_| Ok(fresh(3, 10)));
    let kept = ask(&shots, "ก", "ถัดไป", &|_| panic!("ทำรอไว้แล้ว")).unwrap();
    assert_eq!(kept.frame, Some(3));
}

/// ตัวทำภาพล้มกลางทาง คนที่รอภาพเดียวกันต้องไม่ค้าง และขอใหม่ได้
#[test]
fn a_crash_does_not_leave_anyone_waiting() {
    let dir = TempDir::new("cmp-crash");
    let shots = Shots::new(dir.path().into(), ROOM);
    std::thread::scope(|s| {
        let (tell, told) = mpsc::channel();
        let shots = &shots;
        let bad = s.spawn(move || {
            ask(shots, "ก", "พัง", &|_| {
                tell.send(()).unwrap();
                std::thread::sleep(Duration::from_millis(200));
                panic!("ล้มกลางทาง")
            })
        });
        told.recv().unwrap();
        let waiter = s.spawn(|| ask(shots, "ก", "พัง", &|_| Ok(fresh(1, 10))));
        assert!(bad.join().is_err());
        assert!(matches!(waiter.join().unwrap(), Err(Miss::Broken(_))));
    });
    assert_eq!(
        ask(&shots, "ก", "พัง", &|_| Ok(fresh(4, 10))).unwrap().frame,
        Some(4)
    );
}

/// เต็มเพดานแล้วลบภาพที่ไม่ได้ใช้นานสุด ภาพที่เพิ่งใช้ไม่โดน
#[test]
fn full_folder_drops_the_oldest() {
    let dir = TempDir::new("cmp-room");
    let shots = Shots::new(dir.path().into(), 20 * 1000);
    let put = |n: u64| ask(&shots, "ก", &n.to_string(), &|_| Ok(fresh(n, 1000))).unwrap();
    let files: Vec<String> = (0..20).map(|n| put(n).file).collect();
    let here = |n: usize| Path::new(&files[n]).is_file();
    assert!((0..20).all(here));
    put(0);
    put(20);
    put(21);
    assert!(here(0), "เพิ่งใช้");
    assert!(!here(1) && !here(2) && here(3));
    // ภาพใหญ่ภาพเดียวเกินเพดาน ภาพที่อาจอยู่บนจอยังอยู่ครบ
    ask(&shots, "ข", "ใหญ่", &|_| Ok(fresh(99, 50_000))).unwrap();
    let left = std::fs::read_dir(dir.path()).unwrap().count();
    assert_eq!(left, SHOWN);
    assert!(here(0) && here(19));
}

#[test]
fn nowhere_to_write_is_told() {
    let dir = TempDir::new("cmp-nowhere");
    let file = dir.path().join("ไฟล์");
    std::fs::write(&file, "x").unwrap();
    let shots = Shots::new(file.join("ภาพ"), ROOM);
    let miss = ask(&shots, "ก", "ก", &|_| Ok(fresh(1, 10))).unwrap_err();
    assert!(matches!(miss, Miss::Broken(why) if why.starts_with("เก็บภาพที่ถอดไว้ไม่ได้")));
}

/// คำขอเก่าที่เธรดเริ่มช้ากว่าคำขอใหม่ ต้องไม่ไล่คำขอใหม่ออก
#[test]
fn a_late_old_ask_does_not_replace_the_new_one() {
    let dir = TempDir::new("cmp-late");
    let shots = Shots::new(dir.path().into(), ROOM);
    let (old, new) = (shots.turn(), shots.turn());
    let (tell, told) = mpsc::channel();
    std::thread::scope(|s| {
        let shots = &shots;
        let running = s.spawn(move || {
            let ask = Ask {
                film: "ก",
                key: "ใหม่",
                turn: new,
            };
            shots.ask(&ask, &|stop| {
                tell.send(()).unwrap();
                slow(stop, 2, Duration::from_millis(200))
            })
        });
        told.recv().unwrap();
        let ask = Ask {
            film: "ก",
            key: "เก่า",
            turn: old,
        };
        let late = shots.ask(&ask, &|_| panic!("ไม่ควรเริ่ม"));
        assert_eq!(late, Err(Miss::Stopped));
        assert_eq!(running.join().unwrap().unwrap().frame, Some(2));
    });
}
