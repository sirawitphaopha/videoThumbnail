use std::sync::atomic::AtomicUsize;

use super::*;
use crate::app::testkit::TempDir;

/// คลังปลอม เลขเรื่องที่หารสิบเท่ากันคือเรื่องเดียวกัน · 1xx คือคลังผู้ใหญ่
#[derive(Default)]
struct Fake {
    films: Mutex<Vec<Film>>,
    reads: AtomicUsize,
    busy: AtomicBool,
    /// แก้ไฟล์แล้วเลขนี้เปลี่ยน
    edits: AtomicUsize,
    songs: bool,
}
fn film(n: usize) -> Film {
    Film {
        id: format!("id{n}"),
        path: format!("D:\\หนัง\\{n:03}.MKV"),
        duration: 3600.0,
    }
}
fn number(f: &Film) -> usize {
    f.id[2..].parse().unwrap()
}
fn looks(seed: u64, from: f64, count: usize) -> Vec<Look> {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    let mut next = || {
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        u128::from(x >> 8)
    };
    (0..count)
        .map(|n| Look {
            at: from + 4.0 * n as f64,
            hash: next() << 70 | next() << 30 | next(),
        })
        .collect()
}

impl World for Arc<Fake> {
    fn films(&self, adult: bool) -> Vec<Film> {
        let all = self.films.lock().unwrap();
        all.iter()
            .filter(|f| (number(f) >= 100) == adult)
            .cloned()
            .collect()
    }
    fn stamp(&self, film: &Film) -> String {
        format!("{}-{}", film.id, self.edits.load(Ordering::SeqCst))
    }
    fn read(&self, film: &Film) -> Result<Vec<Look>, String> {
        self.reads.fetch_add(1, Ordering::SeqCst);
        let n = number(film);
        match n {
            99 => Err("ไฟล์เสีย".into()),
            98 => panic!("ไฟล์แปลก"),
            _ => Ok(looks(
                (n % 100 / 10) as u64 + 1,
                180.0 + (n % 10) as f64,
                60,
            )),
        }
    }
    fn opening(&self, _: &Film) -> Option<[f64; 2]> {
        self.songs.then_some([180.0, 360.0])
    }
    fn busy(&self) -> bool {
        self.busy.load(Ordering::SeqCst)
    }
    fn closing(&self) -> bool {
        false
    }
    fn tell(&self) {}
}

fn desk(dir: &TempDir, films: &[usize], songs: bool) -> (Arc<Desk>, Arc<Fake>) {
    let fake = Arc::new(Fake {
        films: Mutex::new(films.iter().map(|n| film(*n)).collect()),
        songs,
        ..Fake::default()
    });
    let world = Box::new(fake.clone());
    (
        Arc::new(Desk::new(Files(dir.path().to_path_buf()), world)),
        fake,
    )
}
fn finish(desk: &Arc<Desk>, adult: bool) -> Found {
    desk.start(adult).unwrap();
    for _ in 0..600 {
        let now = desk.found(adult).unwrap();
        if !now.running {
            return now;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    panic!("ไล่ไม่จบ");
}
fn ids(found: &Found) -> Vec<[String; 2]> {
    found.pairs.iter().map(|p| p.ids.clone()).collect()
}
fn two(a: usize, b: usize) -> [String; 2] {
    [film(a).id, film(b).id]
}

#[test]
fn pairs_stay_inside_their_own_library() {
    let dir = TempDir::new("lookalike-desk");
    // 11 กับ 12 เรื่องเดียวกัน 111 กับ 112 ด้วย แต่อยู่อีกคลัง
    let (desk, fake) = desk(&dir, &[11, 12, 21, 98, 99, 111, 112], false);
    let before = desk.found(false).unwrap();
    assert_eq!((before.done, before.total, before.pairs.len()), (0, 5, 0));
    let found = finish(&desk, false);
    assert_eq!((found.done, found.total), (5, 5));
    assert_eq!(ids(&found), [two(11, 12)]);
    // ภาพที่ให้เทียบเป็นเวลาของไฟล์ที่ถูกตัว
    let at = found.pairs[0].at;
    assert!((at[1] - at[0] - 1.0).abs() < 0.01, "{at:?}");
    let mut why: Vec<&str> = found.failed.iter().map(|f| f.why.as_str()).collect();
    why.sort_unstable();
    assert_eq!(why, ["อ่านภาพไม่ได้", "ไฟล์เสีย"]);
    assert_eq!(ids(&finish(&desk, true)), [two(111, 112)]);
    let reads = fake.reads.load(Ordering::SeqCst);
    finish(&desk, false);
    assert_eq!(fake.reads.load(Ordering::SeqCst), reads, "กดซ้ำไม่อ่านใหม่");
}

#[test]
fn it_goes_on_from_where_it_stopped_even_after_a_restart() {
    let dir = TempDir::new("lookalike-resume");
    let (first, _) = desk(&dir, &[11, 21], false);
    finish(&first, false);
    let (again, fake) = desk(&dir, &[11, 21, 12], false);
    assert_eq!(again.found(false).unwrap().done, 2);
    assert_eq!(ids(&finish(&again, false)), [two(11, 12)]);
    assert_eq!(fake.reads.load(Ordering::SeqCst), 1, "อ่านเฉพาะเรื่องใหม่");
    // ไฟล์เปลี่ยน ลายเดิมใช้ไม่ได้
    fake.edits.store(1, Ordering::SeqCst);
    let now = again.found(false).unwrap();
    assert_eq!((now.done, now.pairs.len()), (0, 0));
}

#[test]
fn saying_not_the_same_is_remembered_and_can_be_taken_back() {
    let dir = TempDir::new("lookalike-not");
    let (first, _) = desk(&dir, &[11, 12], false);
    finish(&first, false);
    first.set_apart("id12", "id11", true).unwrap();
    assert!(first.found(false).unwrap().pairs[0].apart);
    let (again, _) = desk(&dir, &[11, 12], false);
    assert!(
        again.found(false).unwrap().pairs[0].apart,
        "เปิดโปรแกรมใหม่ยังจำ"
    );
    again.set_apart("id11", "id12", false).unwrap();
    assert!(!again.found(false).unwrap().pairs[0].apart);
}

#[test]
fn a_known_opening_is_not_evidence() {
    let dir = TempDir::new("lookalike-song");
    let (desk, _) = desk(&dir, &[11, 12], true);
    assert_eq!(ids(&finish(&desk, false)), Vec::<[String; 2]>::new());
}

#[test]
fn it_waits_for_the_encoder_and_stops_when_told() {
    let dir = TempDir::new("lookalike-wait");
    let (desk, fake) = desk(&dir, &[11, 12, 111], false);
    fake.busy.store(true, Ordering::SeqCst);
    desk.start(false).unwrap();
    for _ in 0..100 {
        if desk.found(false).unwrap().waiting {
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let now = desk.found(false).unwrap();
    assert!(now.waiting && now.running);
    assert_eq!(fake.reads.load(Ordering::SeqCst), 0);
    assert!(desk.start(true).is_err(), "ทำทีละคลัง");
    assert!(desk.found(true).unwrap().other);
    desk.stop();
    for _ in 0..200 {
        if !desk.found(false).unwrap().running {
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let end = desk.found(false).unwrap();
    assert!(!end.running && !end.waiting);
}

/// ห่อ MP4 เป็น MKV แล้วเลขเรื่องเปลี่ยน คู่ที่บอกแล้วว่าไม่ใช่เรื่องเดียวกันต้องไม่ขึ้นมาถามซ้ำ
#[test]
fn what_people_said_follows_a_rewrapped_film() {
    let dir = TempDir::new("lookalike-renumber");
    let (desk, _) = desk(&dir, &[21, 22], false);
    let [a, b] = two(21, 22);
    desk.set_apart(&a, &b, true).unwrap();
    desk.set_apart("อื่น", "อีกเรื่อง", true).unwrap();
    desk.renumber(&HashMap::from([(b, "0ใหม่".into())])).unwrap();
    let said = desk.files.apart().unwrap();
    let want = [pair_key(&a, "0ใหม่"), pair_key("อื่น", "อีกเรื่อง")];
    assert_eq!(said, Apart::from(want));
}
