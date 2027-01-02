use std::sync::atomic::AtomicBool;
use std::sync::mpsc::{Receiver, Sender, channel};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{X264, ffmpeg, numbered};

struct Fake {
    tools: PathBuf,
    closing: AtomicBool,
    heard: Mutex<Sender<()>>,
}

impl Ear for Fake {
    fn tools(&self) -> &Path {
        &self.tools
    }
    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
    fn heard(&self, _: &Path) {
        let _ = self.heard.lock().unwrap().send(());
    }
}

struct Bench {
    dir: TempDir,
    waves: Arc<Waves>,
    ear: Arc<Fake>,
    heard: Receiver<()>,
}

fn bench() -> Bench {
    let dir = TempDir::new("wave");
    let (tell, heard) = channel();
    let ear = Arc::new(Fake {
        tools: tools(),
        closing: AtomicBool::default(),
        heard: Mutex::new(tell),
    });
    let waves = Arc::new(Waves::new(dir.path().join("scene-wave")));
    Bench {
        dir,
        waves,
        ear,
        heard,
    }
}

impl Bench {
    fn ask(&self, film: &Path, from: f64, to: f64, points: usize) -> Result<Wave, Miss> {
        let ear: Arc<dyn Ear> = self.ear.clone();
        self.waves.ask(&ear, film, Reach { from, to, points })
    }
}

/// เสียงเริ่มช้ากว่าภาพครึ่งวินาที ดังตั้งแต่วินาทีที่ loud นาน 0.2 วินาที
fn beep(dir: &TempDir, name: &str, seconds: u32, loud: f64) -> PathBuf {
    let film = dir.path().join(name);
    let (a, b) = (loud - 0.5, loud - 0.3);
    ffmpeg(
        &format!(
            "-f lavfi -i color=s=64x48:r=5:d={seconds} -itsoffset 0.5 -f lavfi -i sine=f=300:d={seconds}:r=44100,volume='if(between(t,{a},{b}),4,0)':eval=frame -map 0:v -map 1:a -c:v libx264 -g 5 -c:a aac"
        ),
        &film,
    );
    film
}

/// ช่องที่ดัง ช่องแรกกับช่องสุดท้าย
fn loud(wave: &Wave) -> (usize, usize) {
    let is_loud = |p: &f32| *p > 0.1;
    let first = wave.peaks.iter().position(is_loud).unwrap();
    let last = wave.peaks.iter().rposition(is_loud).unwrap();
    (first, last)
}

#[test]
fn the_sound_is_where_the_picture_says_it_is() {
    let b = bench();
    for name in ["a.mkv", "a.mp4", "a.ts"] {
        let film = beep(&b.dir, name, 4, 2.0);
        // ช่องละหนึ่งในยี่สิบวินาที เสียงดังวินาทีที่ 2 ถึง 2.2
        for (from, to, points, first) in
            [(0.0, 4.0, 80, 40), (1.0, 3.0, 40, 20), (1.75, 2.75, 20, 5)]
        {
            let wave = b.ask(&film, from, to, points).unwrap();
            assert!(wave.done);
            assert_eq!(wave.peaks.len(), points);
            let (a, z) = loud(&wave);
            // ขอบของก้อน AAC เหลื่อมได้หนึ่งช่อง
            assert!(
                a.abs_diff(first) <= 1 && z.abs_diff(first + 3) <= 1,
                "{name} {from} {a} {z}"
            );
        }
    }
}

#[test]
fn a_zoom_finer_than_the_sound_has_no_holes() {
    let b = bench();
    let film = beep(&b.dir, "a.mkv", 4, 2.0);
    let wave = b.ask(&film, 2.05, 2.09, 1000).unwrap();
    assert_eq!(wave.peaks.len(), 1000);
    // จุดที่คลื่นผ่านศูนย์มีได้ไม่กี่ช่อง
    let holes = wave.peaks.iter().filter(|p| **p == 0.0).count();
    assert!(holes < 100, "{holes}");
}

#[test]
fn a_film_without_sound_has_no_peaks() {
    let b = bench();
    let film = numbered(b.dir.path(), "a.mkv", "", X264);
    let wave = b.ask(&film, 0.0, 3.0, 100).unwrap();
    assert_eq!((wave.peaks.len(), wave.done), (0, true));
}

#[test]
fn a_range_past_the_end_is_silent() {
    let b = bench();
    let film = beep(&b.dir, "a.mkv", 4, 2.0);
    let wave = b.ask(&film, 3.0, 9.0, 60).unwrap();
    assert_eq!(wave.peaks, [0.0; 60]);
}

#[test]
fn a_bad_range_is_refused() {
    let b = bench();
    let film = b.dir.path().join("a.mkv");
    for (from, to, points) in [
        (2.0, 1.0, 9),
        (1.0, 1.0, 9),
        (-1.0, 1.0, 9),
        (f64::NAN, 1.0, 9),
        (0.0, f64::INFINITY, 9),
        (0.0, 1.0, 0),
    ] {
        let made = b.ask(&film, from, to, points);
        assert_eq!(
            made,
            Err(Miss::Broken("ช่วงของคลื่นเสียงไม่ถูกต้อง".into())),
            "{from} {to}"
        );
    }
}

#[test]
fn a_long_range_reads_the_film_once_and_remembers_it() {
    let mut b = bench();
    let film = beep(&b.dir, "a.mkv", 700, 650.0);
    // ตอบเลยไม่รออ่านจบ แล้วบอกเมื่อได้เพิ่ม
    let mut wave = b.ask(&film, 0.0, 700.0, 700).unwrap();
    while !wave.done {
        b.heard.recv_timeout(Duration::from_secs(120)).unwrap();
        wave = b.ask(&film, 0.0, 700.0, 700).unwrap();
    }
    assert_eq!(loud(&wave), (650, 650));
    // ไม่มี ffmpeg แล้ว ซูมเข้ามาใช้ของที่จำไว้ ละเอียดกว่าที่จำไว้ต้องอ่านใหม่
    let (tell, _) = channel();
    b.ear = Arc::new(Fake {
        tools: b.dir.path().to_path_buf(),
        closing: AtomicBool::default(),
        heard: Mutex::new(tell),
    });
    let near = b.ask(&film, 640.0, 660.0, 200).unwrap();
    assert_eq!(loud(&near).0, 100);
    assert!(b.ask(&film, 640.0, 641.0, 1000).is_err());
}

#[test]
fn what_was_read_survives_closing_the_program() {
    let b = bench();
    let film = beep(&b.dir, "a.mkv", 4, 2.0);
    let print = print_of(&film);
    let peaks: Vec<u8> = (0..400).map(|n| if n == 200 { 255 } else { 0 }).collect();
    b.waves.save(&print, &peaks);
    let fresh = Waves::new(b.dir.path().join("scene-wave"));
    let known = fresh
        .known(
            &print,
            &Reach {
                from: 0.0,
                to: 4.0,
                points: 4,
            },
        )
        .unwrap();
    assert_eq!((known.peaks, known.done), (vec![0.0, 0.0, 1.0, 0.0], true));
    // ไฟล์ที่เก็บเสียหรือเป็นของไฟล์อื่น อ่านใหม่
    assert!(
        fresh
            .known(
                "อื่น",
                &Reach {
                    from: 0.0,
                    to: 4.0,
                    points: 4
                }
            )
            .is_none()
    );
    std::fs::write(cache_file(&fresh.dir, "เสีย"), "{").unwrap();
    assert!(
        fresh
            .known(
                "เสีย",
                &Reach {
                    from: 0.0,
                    to: 4.0,
                    points: 4
                }
            )
            .is_none()
    );
}

#[test]
fn a_new_zoom_ends_the_old_one() {
    let b = bench();
    let film = beep(&b.dir, "a.mkv", 4, 2.0);
    head_of(&tools(), &film, PATIENCE).unwrap();
    let reach = Reach {
        from: 0.0,
        to: 4.0,
        points: 80,
    };
    let stopped = part(&tools(), &film, &reach, &|| true);
    assert_eq!(stopped, Err(Miss::Stopped));
    // คำขอที่สองเพิ่มเลข คำขอแรกจึงเห็นว่าไม่ใช่ตัวล่าสุด
    b.ask(&film, 0.0, 4.0, 80).unwrap();
    b.ask(&film, 0.0, 4.0, 80).unwrap();
    assert_eq!(b.waves.near.load(Ordering::SeqCst), 2);
}

/// กลางไฟล์อ่านไม่ได้จนกว่าจะปล่อย เหมือนไดรฟ์หลุดตอนอ่านไปครึ่งทาง
struct Torn(std::process::Child);

impl Torn {
    fn new(film: &Path) -> Self {
        use std::io::{BufRead, BufReader};
        let script = format!(
            "$f=[IO.File]::Open('{}','Open','Read','ReadWrite');$f.Lock([long]($f.Length/2),4096);'ok';[Console]::In.ReadLine()",
            film.display()
        );
        let mut child = std::process::Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut line = String::new();
        BufReader::new(child.stdout.take().unwrap())
            .read_line(&mut line)
            .unwrap();
        assert_eq!(line.trim(), "ok");
        Self(child)
    }
}

impl Drop for Torn {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn half_a_film_is_never_remembered_as_the_whole() {
    let b = bench();
    let film = beep(&b.dir, "a.mkv", 700, 650.0);
    let print = print_of(&film);
    let torn = Torn::new(&film);
    assert_eq!(b.ask(&film, 0.0, 600.0, 600), Err(Miss::Slow));
    b.ask(&film, 0.0, 700.0, 700).unwrap();
    let start = Instant::now();
    while b.waves.whole.lock().unwrap().get(&print).is_some() {
        assert!(start.elapsed() < Duration::from_secs(120), "ยังจำไว้");
        std::thread::sleep(Duration::from_millis(50));
    }
    assert!(!cache_file(&b.waves.dir, &print).exists());
    // ไดรฟ์กลับมา ถามใหม่ได้ทั้งเรื่องโดยไม่ต้องปิดเปิดโปรแกรม
    drop(torn);
    let mut wave = b.ask(&film, 0.0, 700.0, 700).unwrap();
    while !wave.done {
        b.heard.recv_timeout(Duration::from_secs(120)).unwrap();
        wave = b.ask(&film, 0.0, 700.0, 700).unwrap();
    }
    assert_eq!(loud(&wave), (650, 650));
}

/// ไดรฟ์เครือข่ายหลุด ท่อเปิดอยู่แต่ไม่มีอะไรมา · ซูมใหม่หรือนานเกินไปต้องเลิกเอง ที่มาก่อนหน้านั้นครบทุกตัวอย่าง
#[test]
fn a_drive_that_stops_answering_does_not_hold_the_request() {
    use std::io::Write;
    let (sound, mut drive) = std::io::pipe().unwrap();
    drive.write_all(&[1, 2, 3]).unwrap();
    let mut got = vec![];
    let start = Instant::now();
    let slow = follow(
        sound,
        &mut |b| got.extend_from_slice(b),
        &|| false,
        Duration::from_millis(300),
    );
    assert_eq!((slow, got), (Err(Miss::Slow), vec![1, 2]));
    let (sound, _drive) = std::io::pipe().unwrap();
    let asked = Instant::now();
    let over = || asked.elapsed() > Duration::from_millis(100);
    let stopped = follow(sound, &mut |_| {}, &over, Duration::from_secs(60));
    assert_eq!(stopped, Err(Miss::Stopped));
    assert!(start.elapsed() < Duration::from_secs(10));
}

/// เปิดฉากหลายสิบเรื่องในรอบเดียว แรมไม่โตตาม · เรื่องที่เพิ่งใช้อยู่ต่อ
#[test]
fn only_the_last_few_films_stay_in_memory() {
    let mut held = Recent::default();
    for n in 0..HELD {
        held.put(&n.to_string(), &Arc::default());
    }
    assert!(held.get("0").is_some());
    held.put("ใหม่", &Arc::default());
    assert_eq!(held.0.len(), HELD);
    assert!(held.get("0").is_some() && held.get("ใหม่").is_some());
    assert!(held.get("1").is_none());
}

#[test]
fn a_film_that_cannot_be_read_is_told_once() {
    let b = bench();
    let whole = Arc::new(Mutex::new(Whole {
        peaks: vec![],
        end: Some(Err("ไฟล์เสีย".into())),
    }));
    let film = beep(&b.dir, "a.mkv", 4, 2.0);
    b.waves.whole.lock().unwrap().put(&print_of(&film), &whole);
    let far = b.ask(&film, 0.0, 700.0, 70);
    assert_eq!(far, Err(Miss::Broken("ไฟล์เสีย".into())));
    // ช่วงสั้นยังลองอ่านเอง
    assert!(b.ask(&film, 0.0, 4.0, 80).unwrap().done);
}

#[test]
fn quiet_is_not_silent_and_full_is_one() {
    assert_eq!((unpack(pack(0)), unpack(pack(i16::MIN))), (0.0, 1.0));
    assert!(unpack(pack(10)) > 0.0);
    let half = unpack(pack(16_384));
    assert!((half - 0.5).abs() < 0.005, "{half}");
}

#[test]
fn each_slot_keeps_its_loudest() {
    let mut meter = Meter {
        ratio: 0.5,
        heard: 0,
    };
    let mut peaks = vec![];
    let bytes = |list: &[i16]| {
        list.iter()
            .flat_map(|s| s.to_le_bytes())
            .collect::<Vec<u8>>()
    };
    meter.hear(&bytes(&[100, -9000, 0]), &mut peaks);
    meter.hear(&bytes(&[4000, 1]), &mut peaks);
    assert_eq!(peaks, [pack(-9000), pack(4000), pack(1)]);
    // ช่องที่แคบกว่าที่จำไว้ได้ยอดเดิม ไม่ใช่ช่องว่าง
    let fine = shrink(
        &[255; 100],
        &Reach {
            from: 0.0,
            to: 0.1,
            points: 50,
        },
    );
    assert_eq!(fine, [1.0; 50]);
}

/// ตัวถอดล้มทั้งที่ได้เสียงมาบ้าง ไม่ใช่ทั้งเรื่อง (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 84)
#[test]
fn a_decoder_that_fell_has_not_heard_it_all() {
    assert_eq!(Heard::of(true, true), Some(Heard::All));
    assert_eq!(Heard::of(false, true), Some(Heard::All), "หนังไม่มีเสียง");
    assert_eq!(Heard::of(true, false), Some(Heard::Part));
    assert_eq!(Heard::of(false, false), None);
    let src = include_str!("wave.rs").replace('\r', "");
    let kept = src.split("Ok(Heard::Part) =>").nth(1).unwrap();
    assert!(!kept[..kept.find("};").unwrap()].contains("self.save("));
}
