use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use super::*;
use crate::app::testkit::TempDir;
use crate::intro::find::STEP;

/// โฟลเดอร์ปลอม ทุกตอนมีเพลงเดียวกันที่วินาทีต่างกัน
#[derive(Default)]
struct Fake {
    count: usize,
    named: bool,
    reads: AtomicUsize,
    snaps: AtomicUsize,
    busy: AtomicBool,
    shut: AtomicBool,
    told: Mutex<Vec<PathBuf>>,
    bad: Option<usize>,
    /// ไดรฟ์สะดุด อ่านได้แค่ตอนนี้ตอนเดียว ศูนย์คืออ่านได้ทุกตอน
    only: AtomicUsize,
    /// ไดรฟ์สะดุดบางตอน อ่านได้ตั้งแต่ตอนแรกถึงตอนนี้ ศูนย์คืออ่านได้ทุกตอน
    upto: AtomicUsize,
    /// ไดรฟ์ถอดอยู่ ลายของไฟล์เปลี่ยน ความยาวอ่านไม่ได้ เห็นแค่เรื่องที่ถาม
    away: AtomicBool,
}
fn film(n: usize) -> PathBuf {
    PathBuf::from(format!("D:\\ก\\{n}.mkv"))
}
fn number(p: &Path) -> usize {
    p.file_stem().unwrap().to_str().unwrap().parse().unwrap()
}
fn noise(seed: u64, n: usize) -> Vec<u32> {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    let mut next = || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        (x >> 16) as u32
    };
    (0..n).map(|_| next()).collect()
}
fn secs(s: f64) -> usize {
    (s / STEP).round() as usize
}

impl World for Arc<Fake> {
    fn episodes(&self, asked: &Path) -> Vec<PathBuf> {
        if !self.here(asked) {
            return vec![asked.to_path_buf()];
        }
        (1..=self.count).map(film).collect()
    }
    fn stamp(&self, film: &Path) -> String {
        let body = if self.here(film) { "9|t" } else { "0|None" };
        format!("{}|{body}", film.display())
    }
    fn hear(&self, film: &Path, side: Side) -> Result<Heard, String> {
        self.reads.fetch_add(1, Ordering::SeqCst);
        let n = number(film);
        let only = self.only.load(Ordering::SeqCst);
        let upto = self.upto.load(Ordering::SeqCst);
        if self.bad == Some(n) || (only > 0 && only != n) || (upto > 0 && n > upto) {
            return Err("ไฟล์เสีย".into());
        }
        let tail = side == Side::Tail;
        let own = 100 * n as u64 + u64::from(tail);
        let song = noise(if tail { 8 } else { 7 }, secs(90.0));
        let print = [
            noise(own, secs(10.0 * n as f64)),
            song,
            noise(own + 50, secs(200.0)),
        ]
        .concat();
        let at = if tail { 1000.0 } else { 0.0 };
        Ok(Heard { at, print })
    }
    fn chapters(&self, _: &Path) -> Result<[Option<[f64; 2]>; 2], String> {
        Ok([self.named.then_some([5.0, 95.0]), None])
    }
    fn length(&self, film: &Path) -> Option<f64> {
        self.here(film).then_some(1420.0)
    }
    fn voice(&self, film: &Path, _: f64) -> Option<Vec<String>> {
        let own = (0..20).map(|n| format!("{}-{n}", number(film))).collect();
        self.here(film).then_some(own)
    }
    fn here(&self, _: &Path) -> bool {
        !self.away.load(Ordering::SeqCst)
    }
    fn snap(&self, _: &Path, at: f64) -> f64 {
        self.snaps.fetch_add(1, Ordering::SeqCst);
        // ภาพตัดทุกสิบวินาที
        (at / 10.0).round() * 10.0
    }
    fn tell(&self, film: &Path) {
        self.told.lock().unwrap().push(film.to_path_buf());
    }
    fn busy(&self) -> bool {
        self.busy.load(Ordering::SeqCst)
    }
    fn closing(&self) -> bool {
        self.shut.load(Ordering::SeqCst)
    }
}

fn desk(dir: &TempDir, fake: Fake) -> (Arc<Desk>, Arc<Fake>) {
    let fake = Arc::new(fake);
    let world = Box::new(fake.clone());
    (Arc::new(Desk::new(dir.path().to_path_buf(), world)), fake)
}
fn many(count: usize) -> Fake {
    Fake {
        count,
        ..Fake::default()
    }
}
fn wait(what: &str, done: impl Fn() -> bool) {
    for _ in 0..600 {
        if done() {
            return;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    panic!("รอนานเกินไป {what}");
}

#[test]
fn a_search_finds_both_songs_and_is_not_repeated() {
    let dir = TempDir::new("intro-desk");
    let (desk, fake) = desk(&dir, many(4));
    assert_eq!(desk.ask(&film(2), false).unwrap().state, "working");
    desk.search(&film(2)).unwrap();
    let got = desk.ask(&film(2), false).unwrap();
    let by = By::Sound;
    assert_eq!(got.state, "ready");
    assert_eq!(
        got.op.unwrap(),
        Song {
            span: Some([20.0, 110.0]),
            by
        }
    );
    assert_eq!(
        got.ed.unwrap(),
        Song {
            span: Some([1020.0, 1110.0]),
            by
        }
    );
    let reads = fake.reads.load(Ordering::SeqCst);
    desk.search(&film(2)).unwrap();
    assert_eq!(fake.reads.load(Ordering::SeqCst), reads, "หาแล้วไม่อ่านไฟล์ซ้ำ");
}

#[test]
fn chapters_and_hands_come_before_listening() {
    let dir = TempDir::new("intro-named");
    let named = Fake {
        named: true,
        ..many(4)
    };
    let (desk, _) = desk(&dir, named);
    desk.set(&film(1), Side::Tail, None).unwrap();
    desk.search(&film(1)).unwrap();
    let got = desk.ask(&film(1), false).unwrap();
    assert_eq!(
        got.op.unwrap(),
        Song {
            span: Some([5.0, 95.0]),
            by: By::Chapter
        }
    );
    assert_eq!(
        got.ed.unwrap(),
        Song {
            span: None,
            by: By::Hand
        },
        "คนบอกว่าไม่มี"
    );
    // ลืมแล้วหาใหม่ได้
    desk.forget(&film(1), Side::Tail).unwrap();
    assert_eq!(desk.ask(&film(1), false).unwrap().state, "working");
    for bad in [[9.0, 9.5], [f64::NAN, 80.0], [-1.0, 80.0], [80.0, 20.0]] {
        assert!(
            desk.set(&film(1), Side::Head, Some(bad)).is_err(),
            "{bad:?}"
        );
    }
}

#[test]
fn a_film_on_its_own_is_said_to_be_alone() {
    let dir = TempDir::new("intro-alone");
    let (desk, fake) = desk(&dir, many(1));
    desk.search(&film(1)).unwrap();
    assert_eq!(desk.ask(&film(1), false).unwrap().state, "alone");
    assert_eq!(
        fake.reads.load(Ordering::SeqCst),
        0,
        "ไม่มีตอนให้เทียบ ไม่ต้องอ่านเสียง"
    );
}

/// ตอนข้างเคียงเสียตอนเดียว ตอนที่เหลือยังหาได้ ส่วนตอนที่เสียบอกเหตุ
#[test]
fn one_broken_episode_does_not_stop_the_others() {
    let dir = TempDir::new("intro-bad");
    let broken = Fake {
        bad: Some(3),
        ..many(4)
    };
    let (desk, fake) = desk(&dir, broken);
    desk.begin();
    desk.ask(&film(2), false).unwrap();
    wait("ทุกตอนได้คำตอบ", || {
        fake.told.lock().unwrap().len() >= 4
    });
    fake.shut.store(true, Ordering::SeqCst);
    assert_eq!(fake.told.lock().unwrap()[0], film(2), "เรื่องที่ดูอยู่ก่อน");
    for n in [1, 2, 4] {
        let got = desk.ask(&film(n), false).unwrap();
        assert!(got.op.is_some_and(|s| s.span.is_some()), "ตอน {n}");
    }
    let bad = desk.ask(&film(3), false).unwrap();
    assert_eq!((bad.state, bad.why.as_str()), ("failed", "ไฟล์เสีย"));
    assert_eq!(
        desk.ask(&film(3), true).unwrap().state,
        "working",
        "ลองใหม่ได้"
    );
}

/// กำลังแปลงหนังอยู่ หาให้เฉพาะเรื่องที่ดู ตอนอื่นรอ
#[test]
fn heavy_work_makes_the_rest_wait_and_stop_empties_the_line() {
    let dir = TempDir::new("intro-busy");
    let (desk, fake) = desk(&dir, many(3));
    fake.busy.store(true, Ordering::SeqCst);
    desk.begin();
    desk.ask(&film(1), false).unwrap();
    wait("เรื่องที่ดู", || {
        fake.told.lock().unwrap().len() == 1
    });
    std::thread::sleep(Duration::from_millis(400));
    assert_eq!(fake.told.lock().unwrap().len(), 1, "ตอนอื่นต้องรอ");
    desk.stop();
    fake.busy.store(false, Ordering::SeqCst);
    desk.bell.notify_all();
    std::thread::sleep(Duration::from_millis(400));
    fake.shut.store(true, Ordering::SeqCst);
    assert_eq!(fake.told.lock().unwrap().len(), 1, "เลิกแล้วไม่ทำต่อ");
}

/// เปิดเรื่องที่ตั้งเพลงเองไว้ตอนไดรฟ์ไม่ได้ต่อ ทั้งเรื่องเดี่ยวและทั้งซีซัน · ต่อกลับแล้วของเดิมต้องอยู่ครบ (BUGS ข้อ 1525)
#[test]
fn a_missing_drive_never_erases_what_people_set() {
    for count in [1, 4] {
        let dir = TempDir::new("intro-away");
        let (desk, fake) = desk(&dir, many(count));
        let mine = Some([30.0, 120.0]);
        desk.set(&film(1), Side::Head, mine).unwrap();
        fake.away.store(true, Ordering::SeqCst);
        let why = desk.ask(&film(1), false).unwrap_err();
        assert!(why.contains("ไดรฟ์"), "{why}");
        assert!(desk.search(&film(1)).is_err());
        assert!(desk.set(&film(1), Side::Tail, None).is_err());
        assert!(desk.forget(&film(1), Side::Head).is_err());
        fake.away.store(false, Ordering::SeqCst);
        let op = desk.ask(&film(1), false).unwrap().op.unwrap();
        assert_eq!((op.span, op.by), (mine, By::Hand), "{count} ตอน");
    }
}

/// เรื่องที่ยังไม่เคยหา ไดรฟ์ไม่ได้ต่อแล้วไม่จำว่าไม่มีเพลง ต่อกลับมาหาได้ตามปกติ
#[test]
fn nothing_is_remembered_about_a_film_that_is_not_there() {
    let dir = TempDir::new("intro-unseen");
    let (desk, fake) = desk(&dir, many(4));
    fake.away.store(true, Ordering::SeqCst);
    assert!(desk.search(&film(2)).is_err());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    fake.away.store(false, Ordering::SeqCst);
    desk.search(&film(2)).unwrap();
    assert!(
        desk.ask(&film(2), false)
            .unwrap()
            .op
            .unwrap()
            .span
            .is_some()
    );
}

/// ตอนข้างเคียงอ่านไม่ได้พร้อมกัน ห้ามจำว่าไม่มีเพลง อ่านได้แล้วต้องหาเจอ (BUGS ข้อ 1526)
#[test]
fn neighbours_that_cannot_be_read_are_asked_again() {
    let dir = TempDir::new("intro-deaf");
    let (desk, fake) = desk(&dir, many(4));
    fake.only.store(2, Ordering::SeqCst);
    assert!(desk.search(&film(2)).is_err());
    fake.only.store(0, Ordering::SeqCst);
    desk.search(&film(2)).unwrap();
    let got = desk.ask(&film(2), false).unwrap();
    assert_eq!(got.state, "ready");
    assert!(got.op.is_some_and(|s| s.span.is_some()));
    // อ่านได้ตอนเดียวจากสามตอน ตอนเดียวตัดสินไม่ได้ และรอบหน้าต้องหาใหม่เอง
    let dir = TempDir::new("intro-half-deaf");
    let (desk, fake) = self::desk(&dir, many(4));
    fake.upto.store(2, Ordering::SeqCst);
    desk.search(&film(2)).unwrap();
    assert!(
        desk.ask(&film(2), false)
            .unwrap()
            .op
            .is_none_or(|s| s.span.is_none())
    );
    fake.upto.store(0, Ordering::SeqCst);
    desk.search(&film(2)).unwrap();
    let got = desk.ask(&film(2), false).unwrap();
    assert!(got.op.is_some_and(|s| s.span.is_some()));
}
