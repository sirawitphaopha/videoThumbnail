use super::*;
use std::path::PathBuf;

/// BUGS ข้อ 164.3 · ตัวถอดของ codec ใช้ได้เฉพาะไฟล์ชนิดนั้นตรง ๆ แทร็กแรก ffmpeg ใช้ได้ทุกไฟล์
#[test]
fn decoder_fits_only_its_own_file() {
    let p = |s: &str| PathBuf::from(s);
    assert!(fits("flac", &p("D:\\เพลง\\a.FLAC"), 0));
    assert!(
        !fits("flac", &p("D:\\หนัง\\a.mkv"), 0),
        "FLAC ใน MKV ใช้ flac.exe ไม่ได้"
    );
    assert!(
        !fits("flac", &p("D:\\เพลง\\a.flac"), 1),
        "แทร็กที่สองไม่มีในไฟล์ FLAC"
    );
    assert!(
        fits("mac", &p("a.ape"), 0)
            && fits("takc", &p("a.tak"), 0)
            && fits("lame", &p("a.mp3"), 0)
            && fits("wvunpack", &p("a.wv"), 0)
    );
    assert!(!fits("lame", &p("a.flac"), 0));
    assert!(fits("ffmpeg", &p("a.mkv"), 3));
}

/// เวลาแบบที่ flac กับ wvunpack อ่านได้ และตัวเลือกข้ามไปกลางไฟล์
#[test]
fn stream_args_skip_and_until() {
    assert_eq!(hms(0.0), "0:00.000");
    assert_eq!(hms(75.5), "1:15.500");
    assert_eq!(hms(3725.25), "1:02:05.250");
    let a: Vec<String> = stream_args("flac", Path::new("D:\\a.flac"), 75.5, 4.0)
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    assert_eq!(
        a,
        [
            "-d",
            "-c",
            "-s",
            "--skip=1:15.500",
            "--until=+0:04.000",
            "D:\\a.flac"
        ]
    );
    let w: Vec<String> = stream_args("wvunpack", Path::new("D:\\a.wv"), 0.0, 4.0)
        .iter()
        .map(|x| x.to_string_lossy().to_string())
        .collect();
    assert_eq!(
        w.last().map(String::as_str),
        Some("-"),
        "wvunpack ส่งเสียงทาง stdout"
    );
    assert!(w.contains(&"--skip=0:00.000".to_string()));
}

/// ชื่อไฟล์ชั่วคราวของ lame กับ Takc ขึ้นต้น play- ให้ตัวกวาดตอนเปิดโปรแกรมลบได้ · ตัวถอดต่างกันได้คนละไฟล์
#[test]
fn whole_file_temp_is_swept() {
    let w = Path::new("C:\\tmp");
    let a = temp_of(w, "lame", Path::new("D:\\a.mp3"));
    let b = temp_of(w, "takc", Path::new("D:\\a.mp3"));
    let n = a.file_name().unwrap().to_string_lossy().to_string();
    assert!(n.starts_with("play-") && n.ends_with(".wav"));
    assert!(
        crate::app::tools::TMP_SWEEP
            .iter()
            .any(|p| n.starts_with(p))
    );
    assert_ne!(a, b);
}

/// ถอดทั้งไฟล์ด้วย lame หรือ Takc ทีละงาน คำขอซ้อนของไฟล์เดียวกันไม่เขียนไฟล์ .partial.wav ชื่อเดียวกันพร้อมกัน (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 19)
/// สองคำขอพร้อมกันกับตัวถอดจริงทำในเทสไม่ได้ ตรวจที่ซอร์สว่า whole ถือล็อกก่อนเช็กไฟล์ ลบบรรทัดนั้นแล้วเทสนี้แดง
#[test]
fn whole_decode_holds_lock_before_touching_files() {
    let src = include_str!("play_whole.rs"); // ถอดทั้งไฟล์ย้ายไป play_whole.rs (BUGS ข้อ 977.7)
    let at = src.find("fn whole(").expect("มีฟังก์ชัน whole");
    let body = &src[at..at + src[at..].find("\n}").expect("ท้ายฟังก์ชัน")];
    let lock = body
        .find("lock_or_recover(&WHOLE)")
        .expect("ต้องถือล็อก WHOLE");
    let exists = body.find("out.exists()").expect("เช็กไฟล์ที่ถอดแล้ว");
    assert!(lock < exists, "ถือล็อกก่อนเช็กและเขียนไฟล์");
}

/// AUDIT ข้อ 58 · ไฟล์ WAV ที่ถอดไว้ฟังเก็บไม่เกินสองไฟล์ · ที่ว่างที่ต้องมีก่อนถอด
#[test]
fn play_temps_capped() {
    let dir = std::env::temp_dir().join(format!("t453-play-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap_or_else(|e| panic!("{e}"));
    let mk = |n: &str, age: u64| {
        let p = dir.join(n);
        std::fs::write(&p, b"x").unwrap_or_else(|e| panic!("{e}"));
        let f = std::fs::File::options()
            .write(true)
            .open(&p)
            .unwrap_or_else(|e| panic!("{e}"));
        f.set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(age))
            .unwrap_or_else(|e| panic!("{e}"));
        p
    };
    let a = mk("play-a.wav", 400);
    let b = mk("play-b.wav", 300);
    let c = mk("play-c.wav", 200);
    let keep = mk("play-new.wav", 0);
    let part = mk("play-x.partial.wav", 500);
    let other = mk("sub-1.png", 900);
    assert_eq!(prune_play(&dir, &keep), 2);
    assert!(keep.exists() && c.exists(), "เหลือไฟล์ใหม่กับไฟล์ที่ใช้ล่าสุด");
    assert!(!a.exists() && !b.exists());
    assert!(part.exists() && other.exists(), "ไม่แตะไฟล์กำลังถอดกับไฟล์อื่น");
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(whole_need("lame", 100 << 20), (1200 << 20) + (64 << 20));
    assert_eq!(whole_need("takc", 100 << 20), (300 << 20) + (64 << 20));
}
