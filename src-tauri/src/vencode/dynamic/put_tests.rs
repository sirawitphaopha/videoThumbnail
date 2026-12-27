use super::*;

#[test]
fn levels_match_the_table_players_check() {
    for (w, h, fps, want) in [
        (1280, 720, 23.976, 1),
        (1920, 1080, 23.976, 3),
        (1920, 804, 24.0, 3),
        (1920, 1080, 59.94, 5),
        (3840, 2160, 23.976, 6),
        (3840, 1608, 24.0, 6),
        (3840, 2160, 29.97, 7),
        (3840, 2160, 50.0, 9),
        (3840, 2160, 119.88, 10),
        (7680, 4320, 60.0, 12),
        (7680, 4320, 240.0, 13),
    ] {
        assert_eq!(level(w, h, fps), want, "{w}×{h} {fps}");
    }
}

/// โปรไฟล์ 8 ระดับ 6 ภาพพื้น HDR10 ตามตัวอย่างในเอกสารของ Dolby
#[test]
fn the_badge_is_written_bit_by_bit() {
    let dv = |profile, compat| Dovi {
        profile,
        compat,
        convert: false,
    };
    let b = badge(dv(8, 1), 6);
    assert_eq!(b.len(), 32);
    assert_eq!(
        b[..13],
        [0, 0, 0, 32, b'd', b'v', b'v', b'C', 1, 0, 0x10, 0x35, 0x10]
    );
    assert!(b[13..].iter().all(|x| *x == 0));
    assert_eq!(&badge(dv(5, 0), 6)[4..8], b"dvcC");
    assert_eq!(&badge(dv(10, 4), 6)[4..8], b"dvvC");
}

/// เฟรมเรตแบบที่ตั้งบนจอ จำนวนเต็มหรือเศษส่วน
fn rate_of(text: &str) -> Rational {
    crate::vencode::picture::FpsRule {
        value: text.into(),
        ..Default::default()
    }
    .rate()
    .unwrap()
}

fn steady(fps: f64, frames: usize) -> Vec<f64> {
    // MKV ปัดเวลาเป็นมิลลิวินาที
    let at = |i: usize| (i as f64 / fps * 1000.0).round() / 1000.0;
    (0..frames).map(at).collect()
}

/// ตัวกรอง fps ของ ffmpeg ตัวจริงเอาเฟรมไหนลงช่องไหน ความสว่างของภาพคือเลขเฟรม (AUDIT encode ข้อ 42)
#[test]
fn metadata_follows_the_frame_the_filter_keeps() {
    let dir = crate::app::testkit::TempDir::new("venc-dyn-pairs");
    for (from, to) in [
        ("24", "60"),
        ("60", "24"),
        ("24", "48"),
        ("24", "12"),
        ("25", "24"),
        ("24000/1001", "60"),
        ("24000/1001", "24"),
        ("50", "24000/1001"),
    ] {
        let fps = |text: &str| rate_of(text).fps();
        let frames = (fps(from) * 4.0).round() as usize;
        let film = dir.path().join("เฟรม.mkv");
        let _ = std::fs::remove_file(&film);
        crate::vencode::testkit::ffmpeg(
            &format!(
                "-f lavfi -i color=c=black:s=16x16:r={from},format=gray,geq=lum=N -frames:v {frames} -c:v ffv1"
            ),
            &[],
            &film,
        );
        let raw = dir.path().join("ภาพ.raw");
        let _ = std::fs::remove_file(&raw);
        // คำสั่งเดียวกับ even ใน filters/pace.rs จัดเวลากลับลงช่องของต้นฉบับก่อน
        let Rational { num, den } = rate_of(from);
        let ticks = u64::from(num) * 1000;
        let graph = format!(
            "settb={den}/{ticks},setpts=STARTPTS+1000*round((PTS-STARTPTS)/1000),fps=fps={to}"
        );
        let out = crate::app::tools::run_tool_timeout(
            &crate::app::testkit::tools(),
            "ffmpeg",
            [
                "-v",
                "error",
                "-i",
                &film.to_string_lossy(),
                "-vf",
                &graph,
                "-f",
                "rawvideo",
                "-pix_fmt",
                "gray",
                &raw.to_string_lossy(),
            ],
            crate::vencode::testkit::PATIENCE,
        )
        .unwrap();
        assert!(out.status.success(), "{out:?}");
        let dots = std::fs::read(&raw).unwrap();
        let real: Vec<usize> = dots.iter().step_by(256).map(|n| usize::from(*n)).collect();
        let beats = Beats {
            source: Some(fps(from)),
            made: Some(fps(to)),
            every: false,
        };
        let times: Vec<f64> = (0..real.len()).map(|i| i as f64 / fps(to)).collect();
        let ours = pairs(&times, &steady(fps(from), frames), &beats).unwrap();
        assert_eq!(ours, real, "{from} เป็น {to}");
    }
}

/// ภาพค้างหนึ่งวินาทีกลางเรื่อง เฟรมที่เติมใช้ของเฟรมก่อนหน้า ไม่ทิ้งข้อมูลทั้งเรื่อง (AUDIT encode ข้อ 43)
#[test]
fn a_held_picture_keeps_its_metadata() {
    let source = [0.0, 0.041, 0.083, 1.083, 1.125];
    let beats = Beats {
        source: None,
        made: Some(24.0),
        every: false,
    };
    let times: Vec<f64> = (0..28).map(|i| f64::from(i) / 24.0).collect();
    let from = pairs(&times, &source, &beats).unwrap();
    assert_eq!(from[..3], [0, 1, 2]);
    assert!(from[3..26].iter().all(|i| *i == 2), "{from:?}");
    assert_eq!(from[26..], [3, 4]);
    // ไฟล์ใหม่ยาวเลยต้นฉบับไปมาก คือไม่ใช่เรื่องเดียวกัน
    let long: Vec<f64> = (0..60).map(|i| f64::from(i) / 24.0).collect();
    assert!(pairs(&long, &source, &beats).is_err());
}

/// เวลาไม่เท่ากันจริงและไม่เปลี่ยนเฟรมเรต ยังใช้เฟรมที่เวลาใกล้สุด
#[test]
fn uneven_times_pair_with_the_nearest() {
    let beats = Beats {
        source: None,
        made: None,
        every: true,
    };
    let source = [0.0, 0.040, 0.090, 0.200, 0.240];
    let times = [0.0, 0.090, 0.201, 0.240];
    assert_eq!(pairs(&times, &source, &beats).unwrap(), [0, 2, 3, 4]);
}

/// คลิปมือถือที่ทิ้งหนึ่งเฟรมช่วงถี่และเติมหนึ่งเฟรมช่วงห่าง จำนวนเท่าเดิมพอดีแต่ลำดับไม่ตรงกัน (AUDIT encode ข้อ 90)
#[test]
fn an_equal_count_is_not_proof_of_the_same_frames() {
    let source = [0.0, 0.1, 0.15, 0.2, 0.3, 0.5, 0.6];
    let times: Vec<f64> = (0..7).map(|i| f64::from(i) / 10.0).collect();
    let mut beats = Beats {
        source: None,
        made: Some(10.0),
        every: false,
    };
    let from = pairs(&times, &source, &beats).unwrap();
    assert_eq!(from, [0, 1, 3, 4, 4, 5, 6]);
    beats.every = true;
    assert_eq!(
        pairs(&times, &source, &beats).unwrap(),
        [0, 1, 2, 3, 4, 5, 6]
    );
}
