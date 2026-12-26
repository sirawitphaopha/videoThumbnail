use super::*;

fn run(start: f64, step: f64, n: usize) -> Vec<f64> {
    (0..n)
        .map(|i| ((start + step * i as f64) * 1000.0).round() / 1000.0)
        .collect()
}

#[test]
fn rates_snap_to_the_ones_people_use() {
    assert_eq!(Rational::near(23.976), r(24_000, 1_001));
    assert_eq!(Rational::near(29.97), r(30_000, 1_001));
    assert_eq!(
        Rational::near(12.5),
        r(12_500, 1_000),
        "ไม่ใช่ค่าที่ใช้กัน เก็บตามที่วัด"
    );
    assert_eq!(
        Rational::constant_for(27.3),
        r(30_000, 1_001),
        "ปัดขึ้น เฟรมไม่หาย"
    );
    assert_eq!(Rational::constant_for(24.0), r(24, 1));
    assert_eq!(Rational::parse("0/0"), Rational::default());
    assert_eq!(Rational::parse("0/0").fps(), 0.0, "ไม่รู้เฟรมเรตต้องไม่หารศูนย์");
    assert_eq!(r(24_000, 1_001).to_string(), "24000/1001");
}

/// MKV ปัดเวลาเป็นมิลลิวินาที 41 42 42 สลับกัน ต้องยังเป็นเฟรมเรตคงที่
#[test]
fn millisecond_rounding_is_still_constant() {
    let step = 1001.0 / 24_000.0;
    let film = Sampled(vec![run(0.0, step, 60), run(600.0, step, 60)]);
    assert_eq!(film.constant(r(24_000, 1_001)), Some(r(24_000, 1_001)));
    let fps = film.fps().unwrap();
    assert!((fps - 23.976).abs() < 0.03, "{fps}");
}

/// เฟรมหายเป็นช่วงแบบไฟล์อัดทีวี เวลายังลงช่องเดิม
#[test]
fn missing_frames_do_not_make_it_variable() {
    let mut t = run(0.0, 0.04, 60);
    t.drain(20..25);
    assert_eq!(Sampled(vec![t]).constant(r(25, 1)), Some(r(25, 1)));
}

/// ภาพสลับเส้นจดหัวไฟล์เป็น 50 แต่มี 25 เฟรม
#[test]
fn field_rate_in_the_header_is_halved() {
    let tv = Sampled(vec![run(0.0, 0.04, 60)]);
    assert_eq!(tv.constant(r(50, 1)), Some(r(25, 1)));
    let ntsc = Sampled(vec![run(0.0, 1001.0 / 30_000.0, 60)]);
    assert_eq!(ntsc.constant(r(60_000, 1_001)), Some(r(30_000, 1_001)));
}

/// MKV ที่ไม่ได้จดเฟรมเรต ffprobe เดาเป็น 1000
#[test]
fn a_header_that_only_guesses_is_ignored() {
    let pal = Sampled(vec![run(0.0, 0.04, 60)]);
    assert_eq!(pal.constant(r(1000, 1)), Some(r(25, 1)));
}

/// อนิเมะที่เนื้อเรื่อง 24 เพลงเปิด 30 หัวไฟล์อ่านได้แค่ 24
#[test]
fn a_section_at_another_rate_is_variable() {
    let mixed = Sampled(vec![run(0.0, 1.0 / 24.0, 60), run(600.0, 1.0 / 30.0, 60)]);
    assert_eq!(mixed.constant(r(24, 1)), None);
    assert_eq!(
        mixed.constant(r(120, 1)),
        None,
        "หัวไฟล์เขียนตัวคูณร่วม 120 ก็ต้องรู้ว่าแปรผัน"
    );
    assert_eq!(
        mixed.constant(Rational::default()),
        None,
        "ไม่รู้เฟรมเรตเลยก็ดูจากเวลาได้"
    );
}

/// เฉลี่ยทั้งเรื่องคือ 25 แต่ช่วงเร็วสุดคือ 30 ทำเป็น 25 แล้วเฟรมช่วงนั้นหาย
#[test]
fn the_fastest_section_sets_the_constant_rate() {
    let mixed = Sampled(vec![
        run(0.0, 1.0 / 24.0, 60),
        run(600.0, 1001.0 / 30_000.0, 60),
    ]);
    let peak = mixed.peak().unwrap();
    assert!((29.9..30.05).contains(&peak), "{peak}");
    assert!(Rational::constant_for(peak).fps() >= 29.97);
    assert_eq!(Sampled(vec![vec![1.0]]).peak(), None);
}

/// ช่วงเวลากับจุดตัดต้องเริ่มที่เฟรมเดียวกัน เวลาคลาดไม่ถึงหนึ่งในสี่เฟรมยังเป็นเฟรมเดิม
#[test]
fn a_time_finds_its_frame() {
    for (secs, frame) in [
        (0.0, 0),
        (1.0, 24),
        (1.01, 24),
        (1.02, 25),
        (0.99, 24),
        (-5.0, 0),
    ] {
        assert_eq!(frame_at(secs, 24.0), frame, "{secs}");
        let first = (cut_start(secs, 24.0) * 24.0 - 1e-3).ceil().max(0.0) as u64;
        assert_eq!(first, frame, "จุดตัดที่ {secs}");
    }
}

#[test]
fn positions_come_from_real_times() {
    let times = [0.0, 0.04, 0.08, 1.0, 1.04];
    let at = |t| position(&times, t, 25.0);
    assert!((at(0.06) - 1.5).abs() < 1e-9);
    assert!((at(0.5) - 3.0).abs() < 1e-9, "ช่วงที่เฟรมขาด นับถึงเฟรมถัดไป");
    assert!((at(1.0) - 3.0).abs() < 1e-9);
    assert!((at(9.0) - 5.0).abs() < 1e-9, "เลยเฟรมสุดท้าย");
    assert!(at(-1.0).abs() < 1e-9);
    assert!(position(&[], 3.0, 25.0).abs() < 1e-9);
}

#[test]
fn packet_times_come_out_in_display_order() {
    // เฟรมหลักของจุดที่สองอยู่ก่อนจุดนั้น เวลาจึงถอยหลังได้
    assert_eq!(
        runs_of("0.000\n0.083\n0.042,\nN/A\n0.125\n20.083\n20.042\n10.000\n10.042\n"),
        [
            vec![0.0, 0.042, 0.083, 0.125],
            vec![20.042, 20.083],
            vec![10.0, 10.042]
        ]
    );
    assert_eq!(
        Sampled(vec![]).constant(r(24, 1)),
        Some(r(24, 1)),
        "อ่านเวลาไม่ได้เลย เชื่อหัวไฟล์"
    );
}

/// ไฟล์ทีวีที่เวลาเริ่มไกลจากศูนย์ ต้องได้ดูทั้งเรื่อง ไม่ใช่ต้นเรื่องซ้ำแปดครั้ง (AUDIT encode ข้อ 35)
#[test]
fn a_recording_that_starts_late_is_seen_to_the_end() {
    assert_eq!(spots(0.0, 20.0), "%+30");
    assert!(spots(40_000.0, 7200.0).starts_with("40000.000%+2,40900.000%+2"));
    let dir = crate::app::testkit::TempDir::new("timing-late");
    let film = dir.path().join("ทีวี.ts");
    crate::vencode::testkit::ffmpeg(
        "-f lavfi -i testsrc=s=160x90:r=25:d=80 -c:v libx264 -preset ultrafast -g 25 -output_ts_offset 5000",
        &[],
        &film,
    );
    let info = crate::vencode::source::read(&crate::app::testkit::tools(), &film).unwrap();
    assert!(info.start > 4999.0, "{}", info.start);
    let seen = sample(
        &crate::app::testkit::tools(),
        &film,
        info.start,
        info.duration,
    )
    .unwrap();
    let last = seen.0.iter().flatten().copied().fold(0.0, f64::max);
    assert!(last > info.start + 65.0, "ดูถึงแค่ {last}");
}
