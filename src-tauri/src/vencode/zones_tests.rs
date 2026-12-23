use super::*;
use crate::vencode::codecs;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::paper;
use crate::vencode::timing::Rational;

fn zone(from: f64, to: f64, mode: &str, value: f64) -> Zone {
    Zone {
        from,
        to,
        mode: mode.into(),
        value,
    }
}

fn job(encoder: &str, zones: &[Zone]) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.video.encoder = encoder.into();
    j.zones = zones.to_vec();
    j
}

fn text(j: &EncodeJob, s: &SourceInfo) -> String {
    VideoJob::new(j, s).unwrap().zone_text()
}

fn filters(j: &mut EncodeJob, json: &str) {
    j.spec.picture.filters = serde_json::from_str(json).unwrap();
}

/// ภาพทีวี 29.97
fn tv() -> SourceInfo {
    let mut s = paper();
    let v = &mut s.video;
    v.rate = Rational {
        num: 30_000,
        den: 1001,
    };
    (v.fps, v.avg_fps, v.peak_fps) = (v.rate.fps(), v.rate.fps(), v.rate.fps());
    s
}

#[test]
fn seconds_become_frames_and_the_end_is_not_included() {
    let two = [
        zone(10.0, 20.5, "qp", 18.0),
        zone(50.0, 60.0, "bitrate", 0.4),
    ];
    for encoder in ["x264", "x265"] {
        assert_eq!(
            text(&job(encoder, &two), &paper()),
            "240,491,q=18/1200,1439,b=0.4"
        );
    }
    // ช่วงติดกัน ไม่มีเฟรมไหนซ้ำหรือขาด · เวลาที่ปัดเป็นมิลลิวินาทีได้เฟรมเดิม
    let near = [
        zone(0.0, 10.042, "qp", 30.0),
        zone(10.042, 12.0, "qp", 20.0),
    ];
    assert_eq!(
        text(&job("x265", &near), &paper()),
        "0,240,q=30/241,287,q=20"
    );
    assert_eq!(text(&job("x265", &[]), &paper()), "");
}

/// ตัดช่วงแล้วเฟรมแรกของไฟล์ใหม่คือ 0 · ช่วงที่คร่อมจุดตัดเหลือเฉพาะข้างใน
#[test]
fn frames_count_from_the_cut() {
    let zones = [
        zone(0.0, 12.0, "qp", 30.0),
        zone(20.0, 30.0, "qp", 18.0),
        zone(1.0, 2.0, "qp", 40.0),
        zone(40.0, 50.0, "qp", 41.0),
    ];
    let mut j = job("x264", &zones);
    j.cut = Some([10.0, 40.0]);
    assert_eq!(text(&j, &paper()), "0,47,q=30/240,479,q=18");
    // จุดตัดอยู่กลางเฟรม ffmpeg เริ่มที่เฟรมถัดไป ช่วงต้องนับจากเฟรมนั้น
    j.cut = Some([10.02, 40.0]);
    assert_eq!(text(&j, &paper()), "0,46,q=30/239,478,q=18");
    // ภาพของต้นฉบับเริ่มช้ากว่าไฟล์
    let mut late = paper();
    late.video.first = 0.5;
    assert_eq!(text(&job("x264", &zones[1..2]), &late), "468,707,q=18");
}

#[test]
fn filters_that_change_the_frame_rate_are_followed() {
    let mut j = job("x265", &[zone(10.01, 30.03, "qp", 30.0)]);
    let plain = "300,899,q=30";
    assert_eq!(text(&j, &tv()), plain);
    filters(&mut j, r#"{ "scan": "ivtc" }"#);
    assert_eq!(text(&j, &tv()), "240,719,q=30");
    filters(&mut j, r#"{ "scan": "deint", "double": true }"#);
    assert_eq!(text(&j, &tv()), "600,1799,q=30");
    filters(&mut j, r#"{ "fps": { "mode": "cfr", "value": "25" } }"#);
    assert_eq!(text(&j, &tv()), "250,750,q=30");
    // ลบเฟรมซ้ำ ไม่มีทางรู้ก่อนเข้ารหัส · ทำเฟรมเรตคงที่ตามหลังแล้วรู้
    filters(&mut j, r#"{ "dedup": true }"#);
    assert!(!VideoJob::new(&j, &tv()).unwrap().countable());
    assert_eq!(text(&j, &tv()), "");
    filters(
        &mut j,
        r#"{ "dedup": true, "fps": { "mode": "cfr", "value": "30000/1001" } }"#,
    );
    assert_eq!(text(&j, &tv()), plain);
}

/// เฟรมเรตแปรผันกับไฟล์ที่เฟรมขาดเป็นช่วง ต้องนับจากเวลาจริงของทุกเฟรม
#[test]
fn real_times_win_over_the_clock() {
    let mut s = paper();
    s.video.vfr = true;
    (s.video.fps, s.video.avg_fps) = (30.0, 27.0);
    // ห้าวินาทีแรก 24 เฟรม ห้าวินาทีหลัง 30 เฟรม
    let slow = (0..120).map(|n| f64::from(n) / 24.0);
    let fast = (0..150).map(|n| 5.0 + f64::from(n) / 30.0);
    let j = job("x264", &[zone(4.0, 6.0, "qp", 30.0)]);
    let mut v = VideoJob::new(&j, &s).unwrap();
    assert!(v.must_count());
    v.frame_times = slow.chain(fast).collect();
    assert_eq!(v.zone_text(), "96,149,q=30");
    // กล่องที่เก็บเวลาไม่ได้ เฟรมลงช่องเท่ากันแทน
    v.timing = Timing::Constant(Rational { num: 30, den: 1 });
    assert_eq!(v.zone_text(), "120,179,q=30");

    // 24 เฟรมคงที่ แต่วินาทีที่ 2 ถึง 3 หายไปทั้งช่วง
    let s = paper();
    let j = job(
        "x264",
        &[zone(1.0, 2.5, "qp", 30.0), zone(4.0, 5.0, "qp", 20.0)],
    );
    let mut v = VideoJob::new(&j, &s).unwrap();
    let all = (0..240).map(|n| f64::from(n) / 24.0);
    v.frame_times = all.filter(|t| !(2.0..3.0).contains(t)).collect();
    assert_eq!(v.zone_text(), "24,47,q=30/72,95,q=20");
}

/// อ่านทั้งไฟล์เฉพาะเมื่อหัวไฟล์บอกไม่ได้ว่าเฟรมครบ
#[test]
fn the_whole_file_is_read_only_when_needed() {
    let with = |frames, zones: &[Zone]| {
        let mut s = paper();
        s.video.frames = frames;
        let j = job("x264", zones);
        VideoJob::new(&j, &s).unwrap().must_count()
    };
    let one = [zone(1.0, 2.0, "qp", 30.0)];
    assert!(!with(Some(2400), &one), "100 วินาทีที่ 24 เฟรมครบพอดี");
    assert!(with(Some(2300), &one), "เฟรมขาด");
    assert!(with(None, &one));
    assert!(!with(None, &[]), "ไม่ได้ตั้งช่วง ต้องไม่อ่านไฟล์เพิ่ม");
}

/// เลข QP ที่พิมพ์เป็นชุดเดียวกับ crf ไม่ว่าภาพกี่บิต
#[test]
fn ten_bit_x264_counts_twelve_higher() {
    let mut j = job(
        "x264",
        &[zone(0.0, 1.0, "qp", 28.0), zone(1.0, 2.0, "bitrate", 1.5)],
    );
    j.spec.video.bits = 10;
    assert_eq!(text(&j, &paper()), "0,23,q=40/24,47,b=1.5");
    j.spec.video.encoder = "x265".into();
    assert_eq!(text(&j, &paper()), "0,23,q=28/24,47,b=1.5");
}

/// ตัวที่ไม่รับช่วงเวลา ต้องไม่มีคำนี้หลุดไปในคำสั่ง
#[test]
fn encoders_without_zones_never_get_them() {
    let zones = [zone(0.0, 1.0, "qp", 28.0)];
    let with: Vec<&str> = codecs::table()
        .codecs
        .iter()
        .filter(|c| has_zones(c))
        .map(|c| c.id)
        .collect();
    assert_eq!(with, ["x265", "x264"]);
    for codec in codecs::table().codecs {
        if !has_zones(codec) {
            let j = job(codec.id, &zones);
            let line = crate::vencode::cmds::preview(&j, &paper()).unwrap();
            assert!(!line.contains("zones"), "{line}");
        }
    }
}

/// ช่วงเวลาอยู่ในช่องรวมเดียวกับค่าอื่น และเป็นชิ้นที่กดไปถึงช่องได้
#[test]
fn zones_join_the_other_values_as_their_own_piece() {
    let mut j = job("x265", &[zone(0.0, 1.0, "qp", 28.0)]);
    j.spec.video.params.insert("aq-mode".into(), "3".into());
    let parts = crate::vencode::advanced::parts(&j, &paper()).unwrap();
    let run = &parts.runs[0];
    let whole: String = run.iter().map(|p| p.text.as_str()).collect();
    assert!(whole.contains("aq-mode=3:zones=0,23,q=28"), "{whole}");
    assert_eq!(whole, crate::vencode::cmds::preview(&j, &paper()).unwrap());
    let piece = run.iter().find(|p| p.field == ZONES).unwrap();
    assert_eq!(piece.text, "zones=0,23,q=28");
}
