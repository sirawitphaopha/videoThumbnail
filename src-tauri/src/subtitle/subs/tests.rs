//! เทสของ subs.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
/// จับเวลาเปิด VobSub ยาว (BUGS ข้อ 151) แยกช่วงอ่านภาพกับช่วงครอปและบันทึก PNG · ตั้ง MOVIE_SHELF_VOB_IDX
#[test]
fn vobsub_open_timing() {
    let Ok(idx) = std::env::var("MOVIE_SHELF_VOB_IDX") else {
        eprintln!("ข้าม ไม่ได้ตั้ง MOVIE_SHELF_VOB_IDX");
        return;
    };
    let idx = PathBuf::from(idx);
    let sub = idx.with_extension("sub");
    let t0 = std::time::Instant::now();
    let shows = vob_shows(&idx, &sub).unwrap();
    let t1 = t0.elapsed();
    let dir = std::env::temp_dir().join("movie-shelf-vobtiming");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let t2 = std::time::Instant::now();
    let out = save_vob_shows(&dir, &shows, None, &|_| {}).unwrap();
    let t3 = t2.elapsed();
    eprintln!("ภาพ {} อ่าน {:?} ครอปและบันทึก {:?}", out.len(), t1, t3);
    let _ = std::fs::remove_dir_all(&dir);
}

/// ตัวเก็บภาพหลายเธรด (BUGS ข้อ 151) · เขียนครบทุกไฟล์ ภาพตรงชื่อ ความคืบหน้าเพิ่มขึ้นทีละขั้นจนถึง 1 · เขียนไม่ได้บอกผิดพลาด
#[test]
fn save_pngs_writes_all_with_progress() {
    let dir = std::env::temp_dir().join("movie-shelf-savepngs");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let items: Vec<_> = (1..=250u32)
        .map(|k| {
            (
                dir.join(format!("c{k:06}.png")),
                image::RgbaImage::from_pixel(k, 3, image::Rgba([k as u8, 0, 0, 255])),
            )
        })
        .collect();
    let seen = std::cell::RefCell::new(Vec::new());
    save_pngs(items, &|f| seen.borrow_mut().push(f)).unwrap();
    let seen = seen.into_inner();
    assert!(
        seen.windows(2).all(|w| w[0] < w[1]),
        "ความคืบหน้าต้องเพิ่มขึ้นเสมอ"
    );
    assert_eq!(seen.last().copied(), Some(1.0));
    assert!(
        seen.len() >= 50 && seen.len() <= 101,
        "บอกทุก 1% {}",
        seen.len()
    );
    for k in [1u32, 77, 250] {
        let img = image::open(dir.join(format!("c{k:06}.png")))
            .unwrap()
            .to_rgba8();
        assert_eq!(
            (img.width(), img.get_pixel(0, 0)[0]),
            (k, k as u8),
            "ภาพที่ {k} ต้องตรงชื่อ"
        );
    }
    let bad = vec![(
        dir.join("ไม่มีโฟลเดอร์").join("x.png"),
        image::RgbaImage::new(2, 2),
    )];
    assert!(save_pngs(bad, &|_| {}).is_err());
    let _ = std::fs::remove_dir_all(&dir);
}

/// สีของ VobSub · ซับไทยทดสอบ 480p วาดใหม่ด้วยตัวแดงบนพื้นใส จำนวนภาพเท่าเดิม ภาพเป็นสีแดง · คืนจานสีของไฟล์แล้วภาพกลับเหมือนเดิม
#[test]
fn vobsub_custom_colors() {
    let idx = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("ocr")
        .join("th-480.idx");
    if !idx.exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มี th-480.idx"
        );
        return;
    }
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let work = std::env::temp_dir().join("movie-shelf-vobcolor");
    let _ = std::fs::remove_dir_all(&work);
    std::fs::create_dir_all(&work).unwrap();
    let first = images_with(&tools, &work, &idx, 0, &|_| {}).unwrap();
    let before = std::fs::read(&first[0].file).unwrap();
    let red = [
        [0, 0, 0, 0],
        [255, 0, 0, 255],
        [255, 0, 0, 255],
        [255, 0, 0, 255],
    ];
    let v = vobsub_recolor(&work, &idx, 0, Some(red)).unwrap();
    assert_eq!(v.len(), first.len(), "จำนวนภาพต้องเท่าเดิม");
    let img = image::open(&v[0].file).unwrap().to_rgba8();
    let reds = img
        .pixels()
        .filter(|p| p[3] > 0)
        .all(|p| p[0] == 255 && p[1] == 0 && p[2] == 0);
    assert!(reds && img.pixels().any(|p| p[3] > 0), "ภาพต้องเป็นสีแดงทั้งหมด");
    // รายการภาพที่อ่านจากที่เก็บได้ภาพใหม่
    assert_eq!(
        images_with(&tools, &work, &idx, 0, &|_| {}).unwrap().len(),
        first.len()
    );
    let shown = vobsub_preview(&work, &idx, 0, 1, Some(red)).unwrap();
    let png = shown.strip_prefix("data:image/png;base64,").unwrap();
    let png = crate::audio::audiograph::unb64(png).unwrap();
    assert_eq!(
        image::load_from_memory(&png).unwrap().to_rgba8(),
        img,
        "ภาพตัวอย่างต้องเป็นสีที่เลือก"
    );
    let back = vobsub_recolor(&work, &idx, 0, None).unwrap();
    assert_eq!(
        std::fs::read(&back[0].file).unwrap(),
        before,
        "คืนจานสีของไฟล์แล้วภาพเหมือนเดิม"
    );
    assert!(vobsub_recolor(&work, &PathBuf::from("ไม่มี.idx"), 0, None).is_err());
    let _ = std::fs::remove_dir_all(&work);
}

#[test]
fn frame_time_stays_inside_the_movie() {
    for seed in [0u64, 1, 75, 76, 12345, u64::MAX] {
        for attempt in 0..3 {
            let t = super::frame_time(1000.0, seed, attempt);
            assert!(
                (120.0..=870.0).contains(&t),
                "seed {seed} รอบ {attempt} ได้ {t}"
            );
        }
    }
    assert_ne!(
        super::frame_time(1000.0, 5, 0),
        super::frame_time(1000.0, 5, 1),
        "ลองรอบใหม่ต้องได้เวลาใหม่"
    );
    assert_eq!(
        super::frame_time(0.0, 5, 0),
        1.0,
        "ไม่รู้ความยาวเรื่อง ใช้วินาทีแรก"
    );
}

use super::*;

/// เดาชุดอักษร · ไทย TIS-620 จริง · ฝรั่งเศส Windows-1252 ไม่โดนเดาเป็นไทย · UTF-8 ที่ขาดกลางตัวอักษรท้ายบัฟเฟอร์ยังเป็น UTF-8 (ผู้ช่วยตรวจขั้น 10 ข้อ 4)
#[test]
fn charset_guess_thai_french_truncated_utf8() {
    let thai: Vec<u8> = vec![0xCA, 0xC7, 0xD1, 0xCA, 0xB4, 0xD5, b' ', 0xA4, 0xE8, 0xD0]; // สวัสดี ค่ะ
    assert_eq!(guess_charset(&thai), "CP874");
    let french = b"Caf\xE9 \xE0 l'\xE9t\xE9 tr\xE8s \xE7a";
    assert_eq!(guess_charset(french), "CP1252");
    assert_eq!(decode_text(french).0, "Café à l'été très ça");
    let utf8 = "สวัสดี".as_bytes();
    assert_eq!(
        guess_charset(&utf8[..utf8.len() - 1]),
        "UTF-8",
        "ขาดไบต์ท้ายยังเป็น UTF-8"
    );
    assert_eq!(decode_text(&thai).1, "TIS-620");
}

fn tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}
fn av(name: &str) -> Option<PathBuf> {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("เสียงซับ")
        .join(name);
    match dunce::canonicalize(&p) {
        Ok(p) => Some(p),
        Err(_) if std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref() == Ok("1") => None,
        Err(e) => panic!(
            "ไม่มีไฟล์ทดสอบ {} ({e}) · รัน node scripts/make-test-media.mjs ก่อน",
            p.display()
        ),
    }
}
fn work() -> PathBuf {
    let d = std::env::temp_dir().join(format!("movie-shelf-subs-{}", std::process::id()));
    std::fs::create_dir_all(&d).unwrap();
    d
}

/// ซับรูป .sup ที่ภาพแรกไม่ได้อยู่ที่ศูนย์ เวลาของภาพต้องเป็นเวลาจริงของไฟล์ · ให้ ffmpeg เลื่อนซับตัวอย่างไปเริ่มที่ 100 วินาที
/// (เดิมไม่ใส่ -copyts ffmpeg เลื่อนภาพแรกเป็น 0 วินาที ตัวดูซับรูปกับหน้าต่างแปลงซับภาพบอกเวลาผิดทุกภาพ เจอ 15 พ.ย. 2569
///  ไฟล์ VobSub ตัวอย่างไม่โดนเลื่อนเพราะเวลาเริ่มของไฟล์เป็นศูนย์ ใช้พิสูจน์บั๊กนี้ไม่ได้)
/// ตัวอ่าน PGS ตรง ๆ ได้ภาพชุดเดียวกับทางเดิมที่ให้ ffmpeg วาด · จำนวนภาพ เวลาเริ่ม เวลาจบ ตำแหน่ง ขนาด ตรงกัน
/// (พี่กันทัก 15 พ.ย. 2569 "เราเปิดดู PGS นานมากกก") · ไฟล์ .sup ตัวอย่างของ ffmpeg กับแทร็ก PGS ในหนังทดสอบซับรูป
#[test]
fn sup_reader_matches_render() {
    let base = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media");
    for (path, ff) in [
        (base.join("ซับตัวอย่าง-ffmpeg").join("pgs_sub.sup"), 0u64),
        (base.join("สร้าง").join("เสียงซับ").join("ซับรูป (2024).mkv"), 2),
    ] {
        if !path.exists() {
            continue;
        }
        let w = work().join(format!("supcmp-{ff}"));
        let _ = std::fs::remove_dir_all(&w);
        std::fs::create_dir_all(w.join("raw")).unwrap();
        let fast = images_from_sup(&tools(), &w, &path, ff, &|_| {}).expect("ทางเร็วต้องอ่าน PGS ได้");
        let slow = images_by_render(&tools(), &w, &w.join("raw"), &path, ff, &|_| {}).unwrap();
        assert_eq!(fast.len(), slow.len(), "{} จำนวนภาพ", path.display());
        for (a, b) in fast.iter().zip(&slow) {
            assert!(
                (a.start - b.start).abs() < 0.05,
                "เริ่ม {} กับ {}",
                a.start,
                b.start
            );
            assert_eq!(
                a.end.is_some(),
                b.end.is_some(),
                "ภาพ {} เวลาจบ {:?} กับ {:?}",
                a.n,
                a.end,
                b.end
            );
            if let (Some(x), Some(y)) = (a.end, b.end) {
                assert!((x - y).abs() < 0.05, "จบ {x} กับ {y}");
            }
            assert_eq!(a.canvas, b.canvas);
            // ทางเดิมเผื่อขอบ 4 จุดรอบตัวหนังสือ ตำแหน่งกับขนาดจึงต่างได้ไม่เกินนั้น
            assert!(
                a.at[0].abs_diff(b.at[0]) <= 8 && a.at[1].abs_diff(b.at[1]) <= 8,
                "ตำแหน่ง {:?} กับ {:?}",
                a.at,
                b.at
            );
            assert!(
                a.w.abs_diff(b.w) <= 16 && a.h.abs_diff(b.h) <= 16,
                "ขนาด {}×{} กับ {}×{}",
                a.w,
                a.h,
                b.w,
                b.h
            );
        }
        let _ = std::fs::remove_dir_all(&w);
    }
}

/// วัดเวลากับไฟล์จริงที่ส่งมา (ตั้ง MOVIE_SHELF_SUP เป็นที่อยู่ไฟล์ .sup) · อ่านอย่างเดียว ไม่แตะไฟล์
#[test]
fn sup_reader_speed_on_real_file() {
    let Ok(p) = std::env::var("MOVIE_SHELF_SUP") else {
        return;
    };
    let path = PathBuf::from(p);
    let w = work().join("supspeed");
    let _ = std::fs::remove_dir_all(&w);
    std::fs::create_dir_all(w.join("raw")).unwrap();
    let t = std::time::Instant::now();
    let fast = images_from_sup(&tools(), &w, &path, 0, &|_| {}).expect("ทางเร็วต้องอ่านได้");
    let tf = t.elapsed().as_secs_f64();
    eprintln!("ทางใหม่ {} ภาพ {:.1} วินาที", fast.len(), tf);
    if std::env::var("MOVIE_SHELF_SUP_SLOW").is_ok() {
        let t = std::time::Instant::now();
        let slow = images_by_render(&tools(), &w, &w.join("raw"), &path, 0, &|_| {}).unwrap();
        eprintln!(
            "ทางเดิม {} ภาพ {:.1} วินาที",
            slow.len(),
            t.elapsed().as_secs_f64()
        );
    }
    let _ = std::fs::remove_dir_all(&w);
}

#[test]
fn image_times_are_real_file_times() {
    let sup = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("ซับตัวอย่าง-ffmpeg")
        .join("pgs_sub.sup");
    if !sup.exists() {
        return;
    }
    let w = work().join("imgtime");
    let _ = std::fs::remove_dir_all(&w);
    std::fs::create_dir_all(&w).unwrap();
    let late = w.join("late.sup");
    let args: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-y".into(),
        "-itsoffset".into(),
        "100".into(),
        "-i".into(),
        sup.into(),
        "-map".into(),
        "0:s".into(),
        "-c".into(),
        "copy".into(),
        "-f".into(),
        "sup".into(),
        late.clone().into(),
    ];
    run_tool_timeout(&tools(), "ffmpeg", &args, Duration::from_secs(60)).unwrap();
    let v = images(&tools(), &w, &late, 0).unwrap();
    assert!(!v.is_empty());
    assert!(
        (v[0].start - 100.0).abs() < 0.1,
        "ภาพแรก {} ต้องราว 100 วินาที",
        v[0].start
    );
    let _ = std::fs::remove_dir_all(&w);
}

/// VobSub ในหนัง MKV อ่านเองด้วย vobsub.rs ได้ภาพชุดเดียวกับทางเดิมที่ให้ ffmpeg วาด (BUGS ข้อ 144)
/// จำนวนภาพ เวลาเริ่ม ตำแหน่ง ตรงกัน · ความคืบหน้าไปถึง 100 · ผลเก็บคู่ไฟล์ track.idx track.sub ไว้ให้ OCR
#[test]
fn vobsub_in_movie_matches_render() {
    let Some(mkv) = av("ซับรูป (2024).mkv") else {
        return;
    };
    let ff = (0..8u64)
        .find(|i| crate::subtitle::vobsub::is_vobsub_stream(&tools(), &mkv, *i))
        .expect("หนังทดสอบต้องมีแทร็ก VobSub");
    let w = work().join("vobmkv");
    let _ = std::fs::remove_dir_all(&w);
    std::fs::create_dir_all(&w).unwrap();
    let top = std::sync::atomic::AtomicI64::new(-1);
    let t = std::time::Instant::now();
    let fast = images_with(&tools(), &w, &mkv, ff, &|p| {
        top.fetch_max(p as i64, std::sync::atomic::Ordering::Relaxed);
    })
    .unwrap();
    eprintln!(
        "ทางใหม่ {} ภาพ ใน {:.2} วินาที",
        fast.len(),
        t.elapsed().as_secs_f64()
    );
    assert_eq!(
        top.load(std::sync::atomic::Ordering::Relaxed),
        100,
        "ความคืบหน้าต้องจบที่ 100"
    );
    assert!(
        fast[0].file.parent().unwrap().join("track.idx").is_file(),
        "ต้องเก็บคู่ไฟล์ไว้ให้ OCR"
    );
    let raw = w.join("slow");
    std::fs::create_dir_all(raw.join("raw")).unwrap();
    let slow = images_by_render(&tools(), &raw, &raw.join("raw"), &mkv, ff, &|_| {}).unwrap();
    eprintln!("ทางเดิม {} ภาพ", slow.len());
    // ทุกภาพของทางเดิมต้องมีในทางใหม่ เวลากับตำแหน่งตรงกัน · ทางใหม่นับตามไฟล์ .idx แบบ Subtitle Edit
    // ภาพที่ทางเดิมไม่มีต้องเป็นภาพสั้นกว่า 0.1 วินาทีที่ ffmpeg รวมกับภาพข้าง ๆ (ไฟล์ทดสอบมีคู่ภาพห่างกันราว 10 มิลลิวินาที)
    for b in &slow {
        let a = fast
            .iter()
            .find(|a| (a.start - b.start).abs() < 0.05)
            .unwrap_or_else(|| panic!("ทางใหม่ไม่มีภาพที่ {} วินาที", b.start));
        assert!(
            a.at[0].abs_diff(b.at[0]) <= 2 && a.at[1].abs_diff(b.at[1]) <= 2,
            "ภาพ {} ตำแหน่ง {:?} กับ {:?}",
            a.n,
            a.at,
            b.at
        );
    }
    for a in &fast {
        if slow.iter().any(|b| (a.start - b.start).abs() < 0.05) {
            continue;
        }
        let near = |v: &[SubImg]| {
            v.iter()
                .filter(|x| (x.start - a.start).abs() < 4.0)
                .map(|x| (x.start, x.end, x.at, x.w, x.h))
                .collect::<Vec<_>>()
        };
        assert!(
            a.end.is_some_and(|e| e - a.start < 0.1),
            "ภาพ {} ที่ {} วินาทีมีแค่ทางใหม่ และไม่ใช่ภาพสั้น · ทางใหม่ใกล้ ๆ {:?} · ทางเดิมใกล้ ๆ {:?}",
            a.n,
            a.start,
            near(&fast),
            near(&slow)
        );
    }
    let _ = std::fs::remove_dir_all(&w);
}

/// ซับ VobSub ไทย 720 × 480 ที่ make-test-media สร้างพร้อมคำตอบ · เปิดไฟล์ .idx ตรงได้ครบทุกภาพ ขนาดจอตามไฟล์ ทุกภาพมีเวลาจบ
#[test]
fn vobsub_pair_file_reads_all() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("ocr");
    let idx = dir.join("th-480.idx");
    if !idx.exists() {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มี {} รัน node scripts/make-test-media.mjs ก่อน",
            idx.display()
        );
        return;
    }
    let want = std::fs::read_to_string(dir.join("th-480.truth.txt"))
        .unwrap()
        .lines()
        .filter(|l| !l.trim().is_empty())
        .count();
    let w = work().join("vobpair");
    let _ = std::fs::remove_dir_all(&w);
    let v = images(&tools(), &w, &idx, 0).unwrap();
    assert_eq!(v.len(), want, "จำนวนภาพต้องเท่าคำตอบ");
    assert!(
        v.iter()
            .all(|i| i.canvas == [720, 480] && i.end.is_some_and(|e| e > i.start))
    );
    let _ = std::fs::remove_dir_all(&w);
}

#[test]
fn decodes_and_parses() {
    // TIS-620 ส ว ั ส ด ี
    let (s, cs) = decode_text(&[0xCA, 0xC7, 0xD1, 0xCA, 0xB4, 0xD5]);
    assert_eq!((s.as_str(), cs.as_str()), ("สวัสดี", "TIS-620"));
    let (u, cu) = decode_text(&[0xFF, 0xFE, b'A', 0, 0x01, 0x0E]);
    assert_eq!((u.as_str(), cu.as_str()), ("Aก", "UTF-16"));
    assert_eq!(decode_text("ดาว".as_bytes()).1, "UTF-8");
    let srt = "1\r\n00:00:01,000 --> 00:00:04,500\r\n<i>สวัสดี</i>\r\nบรรทัดสอง\r\n\r\n2\r\n00:01:02,250 --> 00:01:03,000\r\nB\r\n";
    let c = parse(srt, kind_of(srt, "srt"));
    assert_eq!(c.len(), 2);
    assert_eq!(
        c[0],
        Cue {
            n: 1,
            start: 1.0,
            end: 4.5,
            text: "สวัสดี\nบรรทัดสอง".into()
        }
    );
    assert!((c[1].start - 62.25).abs() < 1e-9);
    let vtt = "WEBVTT\n\nNOTE ทดสอบ\n\n00:01.000 --> 00:04.000 align:start\n<c.red>Hello</c>\n\nx\n01:00:00.500 --> 01:00:01.000\nB";
    let v = parse(vtt, kind_of(vtt, "txt"));
    assert_eq!(
        (v.len(), v[0].text.as_str(), v[1].start),
        (2, "Hello", 3600.5)
    );
    let ass = "[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:05.00,0:00:06.50,Default,,0,0,0,,{\\c&H0000FF&}สอง, มีจุลภาค\\Nบรรทัด\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,หนึ่ง";
    let a = parse(ass, kind_of(ass, "ass"));
    assert_eq!(a.len(), 2);
    assert_eq!(
        (a[0].n, a[0].text.as_str(), a[1].text.as_str(), a[1].end),
        (1, "หนึ่ง", "สอง, มีจุลภาค\nบรรทัด", 6.5)
    );
}

/// ไฟล์ MKV ที่เพิ่มเข้ามา (ไม่ใช่หนังในหน้า) ดึงแทร็กซับด้วย mkvextract ไม่อ่านไบต์ทั้งไฟล์ (ผู้ช่วยตรวจขั้น 10 ข้อ 6)
#[test]
fn added_container_sub_is_extracted() {
    let Some(mkv) = av("ฟอนต์แนบ (2024).mkv") else {
        return;
    };
    let o = crate::app::tools::run_tool(
        &tools(),
        "mkvmerge",
        [std::ffi::OsStr::new("-J"), mkv.as_os_str()],
    )
    .unwrap();
    let j: serde_json::Value = serde_json::from_slice(&o.stdout).unwrap();
    let tid = j["tracks"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| {
            t["type"] == "subtitles" && t["codec"].as_str().unwrap_or("") == "SubStationAlpha"
        })
        .and_then(|t| t["id"].as_u64())
        .expect("หนังทดสอบมีซับ ASS");
    let s = text_of(&tools(), &work(), &mkv, false, tid, tid).unwrap();
    assert!(
        !s.cues.is_empty() && s.charset == "UTF-8" && s.kind == "ass",
        "{} บรรทัด {} {}",
        s.cues.len(),
        s.charset,
        s.kind
    );
}

/// ไฟล์ทดสอบ SRT ไทย · TIS-620 ได้ข้อความเดียวกัน · ASS เอาแท็กสีออก · VTT · ซับในหนังดึงด้วย mkvextract
#[test]
fn real_files() {
    let Some(th) = av("ดาวตก (2024).th.srt") else {
        return;
    };
    // โฟลเดอร์ของตัวเอง เดิมใช้ work() ตรง ๆ แล้วลบทั้งโฟลเดอร์ตอนจบ รันพร้อม sup_reader_matches_render แล้วโฟลเดอร์ raw ของเทสนั้นหายกลางทาง ได้ 0 ภาพ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.2)
    let w = work().join("realfiles");
    std::fs::create_dir_all(&w).unwrap();
    let a = text_of(&tools(), &w, &th, false, 0, 0).unwrap();
    let b = text_of(
        &tools(),
        &w,
        &av("ดาวตก (2024).tis620.th.srt").unwrap(),
        false,
        0,
        0,
    )
    .unwrap();
    assert_eq!(
        (a.charset.as_str(), b.charset.as_str(), a.cues.len()),
        ("UTF-8", "TIS-620", 3)
    );
    assert_eq!(a.cues, b.cues);
    assert!(a.cues[0].text.contains("ซับไตเติลภาษาไทย"));
    let s = text_of(
        &tools(),
        &w,
        &av("ดาวตก (2024).en.ass").unwrap(),
        false,
        0,
        0,
    )
    .unwrap();
    assert_eq!((s.kind.as_str(), s.cues.len()), ("ass", 2));
    assert!(!s.cues.iter().any(|c| c.text.contains('{')), "{:?}", s.cues);
    let v = text_of(
        &tools(),
        &w,
        &av("ดาวตก (2024).en.vtt").unwrap(),
        false,
        0,
        0,
    )
    .unwrap();
    assert_eq!(
        (v.kind.as_str(), v.cues.len(), v.cues[0].start),
        ("vtt", 2, 1.0)
    );
    // ซับรูปในหนัง PGS ไทย 1 ภาพ (ขึ้น 1.001 หาย 9.009) · VobSub อังกฤษ 46 แพ็กเก็ต เห็นเป็นภาพ 42 ภาพ (อีก 4 แพ็กเก็ตไม่มีรูป ยาว 0.008–0.017 วินาทีหรือภาพว่าง)
    let img = av("ซับรูป (2024).mkv").unwrap();
    let p = images(&tools(), &w, &img, 2).unwrap();
    assert_eq!(p.len(), 1, "{p:?}");
    assert!(
        (p[0].start - 1.001).abs() < 0.01
            && p[0].end.is_some_and(|e| (e - 9.009).abs() < 0.05)
            && p[0].canvas == [1280, 720]
            && p[0].w < 1280,
        "{p:?}"
    );
    let d = images(&tools(), &w, &img, 3).unwrap();
    assert_eq!(d.len(), 42);
    assert!(
        d.windows(2).all(|x| x[0].start < x[1].start)
            && d.iter().all(|i| i.file.exists() && i.w > 0)
    );
    // ครั้งที่สองใช้ผลที่เก็บไว้
    let t0 = std::time::Instant::now();
    assert_eq!(images(&tools(), &w, &img, 3).unwrap().len(), 42);
    assert!(t0.elapsed().as_millis() < 500);
    let f = frame(&tools(), &av("ดาวตก (2024).mkv").unwrap(), 5.0, 240).unwrap();
    assert!(f.starts_with("data:image/jpeg;base64,") && f.len() > 2000);
    let _ = std::fs::remove_dir_all(&w);
}

/// ซับรหัสเก่าภาษาจีน ญี่ปุ่น เกาหลี อ่านถูกด้วย chardetng (BUGS ข้อ 309) · เดิมทุกไฟล์ที่ไม่ใช่ไทยอ่านเป็น Windows-1252 ได้ตัวต่างดาว
#[test]
fn legacy_cjk_subtitles_decode() {
    let jp = "こんにちは、世界。今日はいい天気ですね。字幕のテストです。";
    let zh = "你好，世界。今天天气很好。这是字幕测试。我们去看电影吧。";
    let ko = "안녕하세요 세계. 오늘 날씨가 좋네요. 자막 테스트입니다.";
    for (text, enc, name) in [
        (jp, encoding_rs::SHIFT_JIS, "Shift_JIS"),
        (zh, encoding_rs::GBK, "GBK"),
        (ko, encoding_rs::EUC_KR, "EUC-KR"),
    ] {
        let bytes = enc.encode(text).0.into_owned();
        assert_eq!(guess_charset(&bytes), name, "{name}");
        let (s, cs) = decode_text(&bytes);
        assert_eq!((s.as_str(), cs.as_str()), (text, name));
        // หน้าแก้ซับเปิดแล้วบันทึกกลับได้ไบต์เดิม
        let (s2, e) = crate::subtitle::subdoc::decode(&bytes);
        assert_eq!(e.charset, name);
        assert_eq!(
            crate::subtitle::subdoc::encode(&s2, &e).ok(),
            Some(bytes.clone()),
            "{name} บันทึกกลับต้องได้ไบต์เดิม"
        );
    }
    // ตัวที่ Shift_JIS เก็บไม่ได้ ส่งตัวนั้นกลับมาให้ผู้ใช้รู้
    let e = crate::subtitle::subdoc::Enc {
        charset: "Shift_JIS".into(),
        bom: false,
    };
    assert_eq!(crate::subtitle::subdoc::encode("日本ไทย", &e), Err('ไ'));
    // ซับไทยกับฝรั่งเศสยังได้ผลเดิม
    assert_eq!(
        guess_charset(&[
            0xCA, 0xC7, 0xD1, 0xCA, 0xB4, 0xD5, 0x20, 0xA4, 0xC3, 0xD1, 0xBA
        ]),
        "CP874"
    );
    // ซับไทยหลายบรรทัดแบบไฟล์จริง ไบต์ช่วงไทยทับช่วง GBK ต้องยังได้ไทย
    let th = "1\r\n00:00:01,000 --> 00:00:03,000\r\nก็อตซิลล่าขึ้นฝั่งที่คามาตะแล้วครับ\r\n\r\n2\r\n00:00:03,500 --> 00:00:06,000\r\nนายกรัฐมนตรีสั่งให้อพยพประชาชนทันที\r\n";
    let tb = encoding_rs::WINDOWS_874.encode(th).0.into_owned();
    assert_eq!(guess_charset(&tb), "CP874");
    assert_eq!(decode_text(&tb).0, th);
}

/// ไบต์เสียจุดเดียวกลางซับไทย ทั้งไฟล์ต้องยังเป็น UTF-8 · รหัสไทยเก่ากับยุโรปเก่ายังเดาถูก (BUGS ข้อ 1526)
#[test]
fn one_bad_byte_does_not_change_the_whole_file() {
    let mut b = "1\n00:00:01,000 --> 00:00:02,000\nสวัสดีตอนเช้าวันนี้อากาศดีมาก\n"
        .repeat(4)
        .into_bytes();
    let at = b.iter().position(|c| *c >= 0x80).expect("มีไทย") + 1;
    b.remove(at);
    assert_eq!(guess_charset(&b), "UTF-8");
    let old: Vec<u8> = "สวัสดีตอนเช้าวันนี้อากาศดีมาก"
        .chars()
        .map(|c| (c as u32 - 0x0D60) as u8)
        .collect();
    assert_eq!(guess_charset(&old), "CP874");
    assert_eq!(guess_charset(b"caf\xe9 d\xe9j\xe0 vu"), "CP1252");
}

/// ไฟล์ที่ ffmpeg อ่านไม่จบ ไม่เก็บภาพครึ่งเดียวไว้ใช้ต่อ (BUGS ข้อ 1526)
#[test]
fn a_film_that_stops_halfway_keeps_no_pictures() {
    let t = crate::app::testkit::TempDir::new("render-bad");
    let (dir, raw) = (t.path().join("d"), t.path().join("d/raw"));
    std::fs::create_dir_all(&raw).unwrap();
    let bad = t.path().join("เสีย.mkv");
    std::fs::write(&bad, b"not a film").unwrap();
    let tools = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools");
    let why = images_by_render(&tools, &dir, &raw, &bad, 0, &|_| {}).unwrap_err();
    assert!(why.contains("ไม่จบ"), "{why}");
}

/// เปิดไฟล์ที่มีบรรทัดเวลาใช้ไม่ได้ต้องมีข้อความบอก ไฟล์ครบไม่มี (BUGS ข้อ 1532)
#[test]
fn opening_says_when_lines_were_left_out() {
    let note = |name: &str, raw: &str| note_for(Path::new(""), Path::new(name), raw.as_bytes());
    let bad = "0:00:01.000,0:00:02.000\nดี\n\n0:00:05.000,0:00:04.000\nกลับข้าง\n";
    assert!(note("a.SBV", bad).is_some_and(|n| n.contains("1 บรรทัด")));
    assert_eq!(
        note("a.sbv", "0:00:01.000,0:00:02.000\nดี\n").as_deref(),
        Some("")
    );
    assert_eq!(note("a.srt", bad), None);
}

/// ซับ PGS ที่เปิดข้อความทีละส่วน เห็นเฉพาะส่วนที่แผ่นสั่งให้เห็น · กรอบที่เลยขอบภาพตัดแค่ที่มี (AUDIT รอบ 2 ข้อ 44 · BUGS ข้อ 1533)
#[test]
fn a_cropped_pgs_object_shows_only_its_part() {
    let seg = |t: u32, kind: u8, body: &[u8]| {
        let mut v = b"PG".to_vec();
        v.extend((t * 90_000).to_be_bytes());
        v.extend([0; 4]);
        v.push(kind);
        v.extend((body.len() as u16).to_be_bytes());
        v.extend(body);
        v
    };
    let be = |n: &[u16]| n.iter().flat_map(|x| x.to_be_bytes()).collect::<Vec<u8>>();
    let pcs = |crop: Option<[u16; 4]>| {
        let mut v = be(&[1920, 1080]);
        v.extend([0x10, 0, 1, 0x80, 0, 0, 1, 0, 0, 0]);
        v.push(if crop.is_some() { 0x80 } else { 0 });
        v.extend(be(&[100, 200]));
        v.extend(crop.map(|c| be(&c)).unwrap_or_default());
        v
    };
    // ภาพ 4 × 2 · สองช่องซ้ายสีที่ 1 สองช่องขวาสีที่ 2 ความทึบต่างกันให้แยกออก
    let pal = [0, 0, 1, 235, 128, 128, 255, 2, 235, 128, 128, 100];
    let row = [1, 1, 2, 2, 0, 0];
    let mut obj = vec![0, 0, 0, 0xC0, 0, 0, 16];
    obj.extend(be(&[4, 2]));
    obj.extend(row.iter().chain(&row));
    let shown = |crop| {
        let mut file = seg(1, 0x16, &pcs(crop));
        file.extend(seg(1, 0x14, &pal));
        file.extend(seg(1, 0x15, &obj));
        file.extend(seg(1, 0x80, &[]));
        let got = parse_sup(&file);
        got.first()
            .map(|s| (s.img.dimensions(), s.img.get_pixel(0, 0)[3]))
    };
    assert_eq!(shown(None), Some(((4, 2), 255)));
    assert_eq!(shown(Some([2, 0, 2, 1])), Some(((2, 1), 100)));
    assert_eq!(shown(Some([3, 1, 50, 50])), Some(((1, 1), 100)));
    assert_eq!(shown(Some([9, 0, 2, 2])), None);
}

/// ป้ายวาดของอนิเมะไม่ขึ้นเป็นตัวเลข · เครื่องหมายน้อยกว่าไม่กินข้อความ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 55)
#[test]
fn drawings_and_less_than_signs_read_right() {
    for (raw, want) in [
        (r"{\an7\p1}m 0 0 l 100 0{\p0}ป้าย", "ป้าย"),
        (r"{\p1}m 0 0 l 100 0", ""),
        ("1 < 2 ใช่ไหม", "1 < 2 ใช่ไหม"),
        ("1 < 2 และ 3 > 2", "1 < 2 และ 3 > 2"),
        ("<i>เอียง</i> <font color=\"#fff\">ขาว</font>", "เอียง ขาว"),
        ("{ไม่มีตัวปิด", "{ไม่มีตัวปิด"),
        (r"บน\Nล่าง\hห่าง", "บน\nล่าง ห่าง"),
    ] {
        assert_eq!(clean(raw), want, "{raw}");
    }
}

/// ชุดแสดงหนึ่งชุดของ PGS มีภาพหนึ่งภาพ หรือเป็นชุดที่ซับหาย
fn pgs_set(at: u32, size: Option<(u16, u16)>) -> Vec<u8> {
    let mut out = vec![];
    let mut seg = |kind: u8, body: &[u8]| {
        out.extend(b"PG");
        out.extend((at * 90).to_be_bytes());
        out.extend([0; 4]);
        out.push(kind);
        out.extend((body.len() as u16).to_be_bytes());
        out.extend(body);
    };
    let mut pcs = vec![7, 128, 4, 56, 0x10, 0, 0, 0x80, 0, 0];
    pcs.push(u8::from(size.is_some()));
    if size.is_some() {
        pcs.extend([0, 1, 0, 0, 0, 10, 0, 20]);
    }
    seg(0x16, &pcs);
    if let Some((w, h)) = size {
        seg(0x14, &[0, 0, 1, 235, 128, 128, 255]);
        let mut ods = vec![0, 1, 0, 0xC0, 0, 0, 0];
        ods.extend(w.to_be_bytes());
        ods.extend(h.to_be_bytes());
        for _ in 0..h {
            ods.extend([0, 0x80 | w as u8, 1, 0, 0]);
        }
        seg(0x15, &ods);
    }
    seg(0x80, &[]);
    out
}

/// อ่านทีละภาพได้เท่ากับอ่านทั้งหมด · ไฟล์ขาดท้ายต้องรู้ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 56 57)
#[test]
fn a_sup_cut_short_is_told_apart_from_a_whole_one() {
    let mut whole = vec![];
    for k in 0..5u32 {
        whole.extend(pgs_set(k * 2000, Some((20 + k as u16, 6))));
        whole.extend(pgs_set(k * 2000 + 1000, None));
    }
    let times = |data: &[u8]| {
        let mut got = vec![];
        let ok = read_sup(data, &mut |s| got.push((s.start, s.end, s.img.width())));
        (ok, got)
    };
    let (ok, got) = times(&whole);
    assert!(ok);
    assert_eq!(got.len(), 5);
    assert_eq!(got[4], (8.0, Some(9.0), 24));
    assert_eq!(parse_sup(&whole).len(), 5);
    let mut padded = whole.clone();
    padded.extend([0; 64]);
    assert!(times(&padded).0, "ศูนย์ท้ายไฟล์ไม่ใช่ขาด");
    // ขาดตรงรอยต่อของท่อน และขาดกลางท่อน
    for cut in [50, 45] {
        let (ok, got) = times(&whole[..whole.len() - cut]);
        assert!(!ok && got.len() >= 4, "{cut} {got:?}");
    }
}

/// เปิดไฟล์ .sup ที่ขาดท้ายแล้วจดไว้ · ลบภาพไปหนึ่งไฟล์ เปิดใหม่ต้องถอดใหม่ให้ครบ (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 56)
#[test]
fn missing_picture_files_are_made_again() {
    let t = crate::app::testkit::TempDir::new("sup-again");
    let sup = t.path().join("a.sup");
    let mut data = vec![];
    for k in 0..3u32 {
        data.extend(pgs_set(k * 2000, Some((20, 6))));
        data.extend(pgs_set(k * 2000 + 1000, None));
    }
    std::fs::write(&sup, &data[..data.len() - 5]).unwrap();
    let work = t.path().join("work");
    let open = || images_with(&tools(), &work, &sup, 0, &|_| {}).unwrap();
    let first = open();
    assert_eq!(first.len(), 3);
    assert!(cut_of(&work, &sup, 0));
    std::fs::remove_file(&first[1].file).unwrap();
    assert!(open().iter().all(|i| i.file.is_file()));
}
