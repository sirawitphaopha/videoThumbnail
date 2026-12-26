use std::ffi::OsString;
use std::sync::atomic::AtomicUsize;
use std::time::{Duration, Instant};

use super::sheets::{PER, Sheets, file_of, read, tidy, write};
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};

struct Bench {
    closing: AtomicBool,
    drawn: AtomicUsize,
}

impl Bench {
    fn new() -> Arc<Self> {
        Arc::new(Self {
            closing: AtomicBool::new(false),
            drawn: AtomicUsize::new(0),
        })
    }
}

impl Site for Bench {
    fn tools(&self) -> PathBuf {
        tools()
    }
    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
    fn drawn(&self, _: &Path) {
        self.drawn.fetch_add(1, Ordering::SeqCst);
    }
}

/// หนังที่ความสว่างบอกเวลา คีย์เฟรมห่างกัน every วินาที เฟรมละวินาที
fn clip(dir: &Path, name: &str, seconds: u32, every: u32, more: &str) -> PathBuf {
    let out = dir.join(name);
    let source = format!("nullsrc=s=320x180:r=1:d={seconds},geq=lum=16+mod(N\\,200):cb=128:cr=128");
    let words = format!(
        "-nostdin -v error -y -f lavfi -i {source} -c:v libx264 -preset ultrafast -qp 0 -g {every} -keyint_min {every} -sc_threshold 0 {more}"
    );
    let mut args: Vec<OsString> = words.split_whitespace().map(OsString::from).collect();
    args.push(out.clone().into());
    let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(120)).unwrap();
    assert!(
        tool_succeeded("ffmpeg", &made.status),
        "{}",
        String::from_utf8_lossy(&made.stderr)
    );
    out
}

fn whole(maps: &Arc<Maps>, film: &Path, bench: &Arc<Bench>) -> Shown {
    let started = Instant::now();
    loop {
        let shown = maps.ask(film, bench.clone()).unwrap();
        if shown.done {
            return shown;
        }
        assert!(started.elapsed() < Duration::from_secs(90), "ทำแผนที่ไม่จบ");
        std::thread::sleep(Duration::from_millis(50));
    }
}

/// ภาพทุกช่องต้องเป็นเฟรมของเวลาที่จดไว้
fn check(shown: &Shown) {
    let mut n = 0;
    for sheet in &shown.sheets {
        let picture = image::open(&sheet.path).unwrap().to_luma8();
        let [w, h] = shown.tile;
        for (i, at) in sheet.times.iter().enumerate() {
            let (x, y) = ((i % shown.cols) as u32 * w, (i / shown.cols) as u32 * h);
            let light = f64::from(picture.get_pixel(x + w / 2, y + h / 2).0[0]);
            let want = (at.round() % 200.0) * 255.0 / 219.0;
            assert!(
                (light - want).abs() < 4.0,
                "ช่อง {n} เวลา {at} ได้ {light} อยากได้ {want}"
            );
            n += 1;
        }
    }
}

#[test]
fn every_tile_is_the_frame_of_its_time() {
    let dir = TempDir::new("filmmap");
    let film = clip(dir.path(), "ยาว 100%.mkv", 1250, 5, "");
    let (maps, bench) = (Arc::new(Maps::new(dir.path().join("map %d"))), Bench::new());
    let shown = whole(&maps, &film, &bench);
    let times: Vec<f64> = shown.sheets.iter().flat_map(|s| s.times.clone()).collect();
    assert_eq!(times.len(), 250);
    assert!(times.windows(2).all(|t| (t[1] - t[0] - 5.0).abs() < 0.01));
    assert_eq!((shown.sheets.len(), shown.tile), (3, [160, 90]));
    check(&shown);
    // เปิดครั้งที่สองไม่ทำใหม่
    let before = bench.drawn.load(Ordering::SeqCst);
    let again = Arc::new(Maps::new(dir.path().join("map %d")));
    assert_eq!(again.ask(&film, bench.clone()).unwrap(), shown);
    assert_eq!(bench.drawn.load(Ordering::SeqCst), before);
}

#[test]
fn a_film_of_only_key_frames_is_thinned() {
    let dir = TempDir::new("filmmap-intra");
    let film = clip(dir.path(), "a.mkv", 60, 1, "");
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let shown = whole(&maps, &film, &Bench::new());
    let times = &shown.sheets[0].times;
    assert_eq!(times.len(), 15);
    assert!(times.windows(2).all(|t| t[1] - t[0] >= 3.99));
}

#[test]
fn a_transport_stream_starts_at_zero() {
    let dir = TempDir::new("filmmap-ts");
    let film = clip(dir.path(), "a.ts", 120, 5, "-output_ts_offset 77");
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let shown = whole(&maps, &film, &Bench::new());
    let first = shown.sheets[0].times[0];
    assert!(first < 0.1, "{first}");
    check(&shown);
}

#[test]
fn goes_on_from_where_it_stopped() {
    let dir = TempDir::new("filmmap-resume");
    let film = clip(dir.path(), "a.mkv", 1250, 5, "");
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let bench = Bench::new();
    let full = whole(&maps, &film, &bench);
    // เหลือแผ่นแรกแผ่นเดียว แผ่นที่สองค้างอยู่แต่ยังไม่ได้จด
    let home = maps.home(&film);
    let mut half = read(&home);
    half.times.truncate(PER);
    half.done = false;
    write(&home, &half).unwrap();
    std::fs::write(file_of(&home, 1), "ค้าง").unwrap();
    let first = std::fs::read(file_of(&home, 0)).unwrap();
    let again = whole(&maps, &film, &bench);
    assert_eq!(
        std::fs::read(file_of(&home, 0)).unwrap(),
        first,
        "แผ่นที่เสร็จแล้วไม่ทำใหม่"
    );
    assert_eq!(again, full);
    check(&again);
}

/// สองห้องคนละสี จอดำคั่นสองวินาทีมีคีย์เฟรมของตัวเอง ชิดกับภาพก่อนจนไม่ได้ลงแผ่น (BUGS ข้อ 1231)
#[test]
fn a_dark_gap_between_two_rooms_becomes_a_line() {
    let dir = TempDir::new("filmmap-cuts");
    let film = dir.path().join("a.mkv");
    let room = |color: &str, seconds: u32| format!("color=c={color}:s=320x180:r=1:d={seconds}");
    let graph = format!(
        "{}[a];{}[b];{}[c];[a][b][c]concat=n=3",
        room("0xc88c96", 601),
        room("black", 2),
        room("0x5a78c8", 597)
    );
    let words = "-nostdin -v error -y -f lavfi -i";
    let mut args: Vec<OsString> = words.split(' ').map(OsString::from).collect();
    args.push(graph.into());
    let words = "-c:v libx264 -preset ultrafast -g 5 -keyint_min 1 -sc_threshold 0 -force_key_frames 601,603";
    args.extend(words.split(' ').map(OsString::from));
    args.push(film.clone().into());
    let made = run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(120)).unwrap();
    assert!(tool_succeeded("ffmpeg", &made.status));
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let shown = whole(&maps, &film, &Bench::new());
    let times: Vec<f64> = shown.sheets.iter().flat_map(|s| s.times.clone()).collect();
    assert!(!times.contains(&601.0), "ภาพจอดำไม่ได้ลงแผ่น จึงต้องรู้จากทางอื่น");
    let sure: Vec<f64> = shown.cuts.iter().filter(|c| c.sure).map(|c| c.at).collect();
    assert_eq!(sure, [601.0], "{:?}", shown.cuts);
    // ยังไม่ได้แบ่งซีน ทำต่อจากแผ่นที่ครบแล้ว
    let home = maps.home(&film);
    let mut old = read(&home);
    old.cuts = None;
    write(&home, &old).unwrap();
    let first = std::fs::metadata(file_of(&home, 0)).unwrap().modified();
    assert_eq!(whole(&maps, &film, &Bench::new()), shown);
    let again = std::fs::metadata(file_of(&home, 0)).unwrap().modified();
    assert_eq!(again.unwrap(), first.unwrap());
}

#[test]
fn leaving_and_coming_right_back_still_finishes() {
    let dir = TempDir::new("filmmap-back");
    let film = clip(dir.path(), "a.mkv", 1250, 5, "");
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let bench = Bench::new();
    maps.ask(&film, bench.clone()).unwrap();
    maps.stop(&film);
    // งานเดิมยังเลิกไม่เสร็จ ถามครั้งเดียวแล้วต้องทำต่อเอง ไม่ต้องถามซ้ำ
    assert!(!maps.ask(&film, bench.clone()).unwrap().done);
    let started = Instant::now();
    while !sheets::read(&maps.home(&film)).whole() {
        assert!(started.elapsed().as_secs() < 60, "แผนที่ค้าง ไม่มีใครทำต่อ");
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
}

#[test]
fn a_file_without_pictures_says_why_once_then_tries_again() {
    let dir = TempDir::new("filmmap-bad");
    let film = dir.path().join("a.mkv");
    std::fs::write(&film, "ไม่ใช่หนัง").unwrap();
    let maps = Arc::new(Maps::new(dir.path().join("map")));
    let bench = Bench::new();
    assert!(!maps.ask(&film, bench.clone()).unwrap().done);
    let started = Instant::now();
    while maps.failed.lock_or_recover().is_empty() {
        assert!(started.elapsed() < Duration::from_secs(60));
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(!maps.ask(&film, bench.clone()).unwrap_err().is_empty());
    while !maps.making.lock_or_recover().is_empty() {
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(maps.ask(&film, bench).is_ok(), "ถามอีกครั้งคือลองใหม่");
}

#[test]
fn only_the_oldest_maps_are_dropped() {
    let dir = TempDir::new("filmmap-tidy");
    let home = |n: usize| dir.path().join(format!("เรื่อง{n}"));
    for n in 0..5 {
        std::fs::create_dir_all(home(n)).unwrap();
        write(&home(n), &Sheets::default()).unwrap();
        let note = std::fs::File::options()
            .write(true)
            .open(home(n).join("map.json"))
            .unwrap();
        let at = std::time::SystemTime::UNIX_EPOCH + Duration::from_secs(1000 + n as u64);
        note.set_modified(at).unwrap();
    }
    sheets::touch(&home(0));
    tidy(dir.path(), &home(9), 4);
    let left: Vec<bool> = (0..5).map(|n| home(n).exists()).collect();
    assert_eq!(left, [true, false, false, true, true]);
}
