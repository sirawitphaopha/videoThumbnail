//! สองโปรแกรมที่ต่อท่อกัน ตัวไหนล้มต้องได้ข้อความของตัวนั้น และไม่มีอะไรค้าง (BUGS ข้อ 1113)
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use super::Miss;
use super::makers::{Dial, Maker};
use super::press::{Bench, Machine, press};
use super::roll::Roll;
use super::spec::{AnimSpec, FpsMode, Kind, Play};
use super::testkit::*;
use crate::app::testkit::tools;

struct Set {
    room: Room,
    roll: Roll,
    spec: AnimSpec,
}

fn set(kind: Kind) -> Set {
    let room = Room::new();
    let film = film(room.path(), "a.mkv");
    let mut spec = spec(kind, 0.0, 3.0);
    spec.fps.mode = FpsMode::Same;
    let roll = room.roll(&film, &spec).unwrap();
    Set { room, roll, spec }
}

impl Set {
    fn machine(&self, out: &Path) -> Machine {
        let dial = Dial {
            level: 60,
            width: self.roll.size.w,
        };
        let maker = Maker::of(&self.spec, &tools());
        maker.machines(&self.spec, &self.roll, dial, out).remove(0)
    }

    fn press(&self, machine: &Machine, stop: &(dyn Fn() -> bool + Sync)) -> Result<u64, Miss> {
        let bench = Bench {
            tools: &tools(),
            cwd: self.room.path(),
            stop,
            done: &|_| {},
        };
        press(&bench, &self.roll, Play::Forward, machine)
    }
}

/// ตัวทำไฟล์ล้มตั้งแต่เริ่ม ท่อขาดกลางทาง ข้อความต้องเป็นของมัน ไม่ใช่ของตัวอ่านที่ถูกตัดท่อ
#[test]
fn the_maker_that_failed_is_named() {
    let set = set(Kind::Gif);
    let mut machine = set.machine(&set.room.path().join("ไม่มีโฟลเดอร์นี้").join("a.gif"));
    let Err(Miss::Broken(why)) = set.press(&machine, &|| false) else {
        panic!("ต้องไม่สำเร็จ")
    };
    assert!(!why.contains("พักไว้") && why.contains("ไม่เจอ"), "{why}");
    machine.args = vec!["--ไม่มีตัวเลือกนี้".into()];
    let Err(Miss::Broken(why)) = set.press(&machine, &|| false) else {
        panic!("ต้องไม่สำเร็จ")
    };
    assert!(why.contains("gifski"), "{why}");
}

/// ม้วนอ่านไม่ได้ ข้อความเป็นของม้วน และตัวทำไฟล์ถูกปิดด้วย
#[test]
fn a_bad_roll_is_named() {
    let mut set = set(Kind::Webp);
    let out = set.room.path().join("a.webp");
    let machine = set.machine(&out);
    set.roll.file = set.room.path().join("หาย.mkv");
    let start = Instant::now();
    let Err(Miss::Broken(why)) = set.press(&machine, &|| false) else {
        panic!("ต้องไม่สำเร็จ")
    };
    assert!(why.contains("พักไว้"), "{why}");
    assert!(start.elapsed() < Duration::from_secs(60));
    // ปิดแล้วจริง ไฟล์ไม่มีใครถือ
    let _ = std::fs::remove_file(&out);
    assert!(!out.exists());
}

#[test]
fn a_missing_tool_is_named() {
    let set = set(Kind::Gif);
    let mut machine = set.machine(&set.room.path().join("a.gif"));
    machine.tool = "ไม่มีเครื่องมือนี้";
    assert!(
        matches!(set.press(&machine, &|| false), Err(Miss::Broken(why)) if why.contains("ไม่มีเครื่องมือนี้"))
    );
}

/// หยุดระหว่างที่ตัวทำไฟล์ช้าจนท่อเต็ม การเขียนที่ค้างต้องหลุดทันที · ตัวนี้รับภาพช้ากว่าจริงห้าสิบเท่า ปล่อยไว้ใช้สองนาทีครึ่ง
#[test]
fn stop_ends_a_slow_maker_at_once() {
    let set = set(Kind::Avif);
    let mut machine = set.machine(&set.room.path().join("a.avif"));
    let slow =
        "-v error -readrate 0.02 -f rawvideo -pix_fmt yuv420p -s 160x90 -r 24 -i pipe:0 -f null -";
    machine.args = slow.split(' ').map(Into::into).collect();
    let stop = AtomicBool::new(false);
    std::thread::scope(|s| {
        s.spawn(|| {
            std::thread::sleep(Duration::from_millis(1500));
            stop.store(true, Ordering::SeqCst);
        });
        let start = Instant::now();
        let end = set.press(&machine, &|| stop.load(Ordering::SeqCst));
        assert_eq!(end, Err(Miss::Stopped));
        let took = start.elapsed();
        assert!(took < Duration::from_secs(8), "{took:?}");
    });
}

/// บอกจำนวนเฟรมที่ป้อนจริง
#[test]
fn counts_what_went_in() {
    let set = set(Kind::Webp);
    let machine = set.machine(&set.room.path().join("a.webp"));
    assert_eq!(set.press(&machine, &|| false), Ok(72));
}
