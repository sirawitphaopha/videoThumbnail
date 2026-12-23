use super::*;
use crate::vencode::filters::Clock;
use crate::vencode::testkit::paper;

fn aimed(filters: &str, at: f64) -> Aim {
    let src = paper();
    let mut job = EncodeJob::default();
    job.spec.picture.filters = serde_json::from_str(filters).unwrap();
    let mut v = VideoJob::new(&job, &src).unwrap();
    v.clock = Clock {
        origin: 0.0,
        lead: 0.0,
        secs: 100.0,
    };
    let times: Vec<f64> = (0..2400)
        .map(|i| (f64::from(i) / 24.0 * 1000.0).round() / 1000.0)
        .collect();
    aim(&v, at, &times)
}

/// เวลาที่ขอตกในเฟรมไหน ได้เฟรมนั้น ไม่ใช่เฟรมถัดไป · เลยท้ายเรื่องได้เฟรมสุดท้าย
#[test]
fn the_frame_on_screen_at_that_moment_is_chosen() {
    assert_eq!(aimed("{}", 0.0).frame, 0);
    assert_eq!(aimed("{}", 1.0).frame, 24);
    assert_eq!(aimed("{}", 1.041).frame, 24);
    assert_eq!(aimed("{}", 1.042).frame, 25, "เวลาที่ปัดเป็นมิลลิวินาทีของเฟรมถัดไป");
    assert_eq!(aimed("{}", 999.0).frame, 2399);
    assert_eq!(
        aimed(r#"{ "fps": { "mode": "cfr", "value": "12" } }"#, 1.05).frame,
        12
    );
}

/// ตัวกรองที่ไม่ดูเฟรมอื่น ป้อนเฟรมเดียว · ตัวที่จำเฟรมก่อน ป้อนย้อนพอ และไม่ย้อนก่อนต้นเรื่อง
#[test]
fn the_run_up_matches_the_filters() {
    let start = |f: &str, at: f64| (aimed(f, at).start * 24.0).round() as i64;
    assert_eq!(start("{}", 50.0), 1200);
    assert_eq!(start(r#"{ "rotate": 90 }"#, 50.0), 1200);
    assert_eq!(start(r#"{ "noise": { "kind": "hqdn3d" } }"#, 50.0), 1152);
    assert_eq!(start(r#"{ "noise": { "kind": "hqdn3d" } }"#, 1.0), 0);
    for at in [50.0, 50.1, 50.2, 50.3] {
        assert_eq!(
            start(r#"{ "scan": "ivtc" }"#, at) % 5,
            0,
            "คืนฟิล์มต้องเริ่มที่ต้นรอบห้าเฟรม"
        );
    }
}
