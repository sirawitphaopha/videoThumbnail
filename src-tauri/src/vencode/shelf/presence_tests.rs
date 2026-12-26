use std::sync::Condvar;
use std::sync::atomic::AtomicBool;

use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::shelf::testkit::quickest;

/// ประตูของไดรฟ์ที่หลับ เปิดแล้วไดรฟ์จึงตอบ · ไม่ใช้เวลาหลับจริง เครื่องที่กำลังคอมไพล์ช้ากว่าที่กะได้หลายเท่า
#[derive(Default)]
struct Gate {
    open: Mutex<bool>,
    moved: Condvar,
}

impl Gate {
    fn set(&self, open: bool) {
        *self.open.lock().unwrap() = open;
        self.moved.notify_all();
    }
    fn pass(&self) {
        let open = self.open.lock().unwrap();
        drop(self.moved.wait_while(open, |open| !*open).unwrap());
    }
}

/// ดิสก์ปลอม ไดรฟ์ H หลับอยู่ ไดรฟ์ X ไม่ได้ต่อ ไฟล์ที่ชื่อมี หาย ไม่อยู่
#[derive(Clone, Default)]
struct Fake {
    awake: Arc<Gate>,
    asked: Arc<AtomicUsize>,
    lost: Arc<AtomicBool>,
}

impl Disk for Fake {
    fn drive(&self, root: &Path) -> bool {
        self.asked.fetch_add(1, Ordering::SeqCst);
        if root.starts_with("H:\\") {
            self.awake.pass();
        }
        !root.starts_with("X:\\")
    }
    fn file(&self, path: &Path) -> bool {
        !(path.to_string_lossy().contains("หาย") || self.lost.load(Ordering::SeqCst))
    }
}

struct Bench {
    presence: Arc<Presence>,
    disk: Fake,
    late: Arc<AtomicUsize>,
}

const SHORT: Duration = Duration::from_millis(50);

fn bench() -> Bench {
    let disk = Fake::default();
    let late = Arc::<AtomicUsize>::default();
    let count = late.clone();
    let late_fn = move || {
        count.fetch_add(1, Ordering::SeqCst);
    };
    Bench {
        presence: Presence::new(Box::new(disk.clone()), Box::new(late_fn)),
        disk,
        late,
    }
}

impl Bench {
    fn look(&self, paths: &[&str], wait: Duration) -> Vec<Away> {
        let all = paths.iter().map(PathBuf::from).collect();
        let seen = self.presence.look(all, wait);
        paths.iter().map(|p| seen[Path::new(p)]).collect()
    }
    fn late(&self) -> usize {
        self.late.load(Ordering::SeqCst)
    }
    /// ไดรฟ์ที่หลับตื่นมาตอบจนครบ แล้วหลับต่อ
    fn wake(&self) {
        self.disk.awake.set(true);
        let started = Instant::now();
        while !self.presence.asking.lock().unwrap().is_empty() {
            assert!(started.elapsed() < Duration::from_secs(60));
            std::thread::sleep(Duration::from_millis(5));
        }
        self.disk.awake.set(false);
    }
}

/// ไดรฟ์ที่หลับไม่ทำให้ไดรฟ์อื่นรอ และได้คำตอบว่ายังไม่รู้ ไม่ใช่หาย
#[test]
fn a_sleeping_drive_holds_nobody_up() {
    let b = bench();
    let paths = [
        "D:\\ก.mkv",
        "D:\\หาย.mkv",
        "X:\\ข.mkv",
        "H:\\ค.mkv",
        "\\\\nas\\หนัง\\ง.mkv",
    ];
    let started = Instant::now();
    let seen = b.look(&paths, Duration::from_secs(3));
    // ไดรฟ์ H ไม่ตอบเลยจนกว่าเปิดประตู ถ้ารอมันจะไม่มีวันจบ
    assert!(started.elapsed() < Duration::from_secs(30));
    assert_eq!(
        seen,
        [Away::No, Away::Gone, Away::Drive, Away::Slow, Away::No]
    );
    assert_eq!(b.late(), 0);
    // เรียกซ้ำระหว่างที่ยังไม่ตอบ ไม่ถามไดรฟ์เดิมซ้อน
    let asked = b.disk.asked.load(Ordering::SeqCst);
    assert_eq!(b.look(&["H:\\ค.mkv"], SHORT), [Away::Slow]);
    assert_eq!(b.disk.asked.load(Ordering::SeqCst), asked);
    b.wake();
    assert_eq!(b.late(), 1, "ตอบแล้วบอกให้ถามใหม่ครั้งเดียว");
}

/// ไดรฟ์ที่ช้าทุกครั้งใช้คำตอบครั้งก่อน และไม่ปลุกหน้าจอวนไม่จบ · คำตอบเปลี่ยนเมื่อไหร่จึงปลุก
#[test]
fn an_always_slow_drive_does_not_wake_the_page_forever() {
    let b = bench();
    let ask = || b.look(&["H:\\ค.mkv"], SHORT);
    assert_eq!(ask(), [Away::Slow]);
    b.wake();
    assert_eq!(b.late(), 1);
    assert_eq!(ask(), [Away::No], "จำคำตอบครั้งก่อนไว้");
    b.wake();
    assert_eq!(b.late(), 1);
    b.disk.lost.store(true, Ordering::SeqCst);
    ask();
    b.wake();
    assert_eq!(b.late(), 2);
    assert_eq!(ask(), [Away::Gone]);
    b.wake();
}

/// ไฟล์จริงสองพันไฟล์ตอบครบในครั้งเดียว โฟลเดอร์ที่ชื่อเหมือนไฟล์ไม่นับว่าไฟล์อยู่
#[test]
fn two_thousand_real_files_answer_at_once() {
    let dir = TempDir::new("shelf-presence");
    let all: Vec<PathBuf> = (0..2000)
        .map(|n| dir.path().join(format!("{n}.mkv")))
        .collect();
    for path in all.iter().step_by(2) {
        std::fs::write(path, "").unwrap();
    }
    std::fs::create_dir(&all[1]).unwrap();
    let presence = Presence::new(Box::new(RealDisk), Box::new(|| ()));
    let took = quickest(Duration::from_millis(500), || {
        let seen = presence.look(all.iter().cloned().collect(), Duration::from_secs(60));
        for (n, path) in all.iter().enumerate() {
            let want = if n % 2 == 0 { Away::No } else { Away::Gone };
            assert_eq!(seen[path], want, "{n}");
        }
    });
    assert!(took < Duration::from_millis(500), "{took:?}");
}

/// หน้าที่สองถามไดรฟ์ที่หน้าแรกรออยู่ คนละไฟล์กัน ต้องได้คำตอบของตัวเองด้วย (AUDIT encode ข้อ 41)
#[test]
fn a_second_question_waits_its_turn_on_the_same_drive() {
    let b = bench();
    assert_eq!(b.look(&["H:\\ทั่วไป.mkv"], SHORT), [Away::Slow]);
    assert_eq!(
        b.look(&["H:\\ผู้ใหญ่.mkv", "H:\\หาย.mkv"], SHORT),
        [Away::Slow, Away::Slow]
    );
    b.wake();
    assert_eq!(b.late(), 2, "ปลุกหน้าจอให้ทั้งสองคำถาม");
    assert_eq!(
        b.look(&["H:\\ผู้ใหญ่.mkv", "H:\\หาย.mkv"], SHORT),
        [Away::No, Away::Gone],
        "จำคำตอบไว้แล้ว ไม่ต้องสลับหน้าใหม่"
    );
    b.wake();
}

/// ไดรฟ์ตื่นทันเวลา คนที่ถามทีหลังได้คำตอบในรอบเดียวกัน
#[test]
fn a_waiting_question_is_answered_as_soon_as_the_drive_wakes() {
    let b = bench();
    assert_eq!(b.look(&["H:\\ก.mkv"], SHORT), [Away::Slow]);
    let gate = b.disk.awake.clone();
    let opener = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(200));
        gate.set(true);
    });
    assert_eq!(b.look(&["H:\\ข.mkv"], Duration::from_secs(60)), [Away::No]);
    opener.join().unwrap();
}
