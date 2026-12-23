use crate::vencode::problems::problems;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{EncodeJob, Problem, Zone};
use crate::vencode::testkit::paper;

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

fn about(j: &EncodeJob, s: &SourceInfo) -> Vec<Problem> {
    let mut all = problems(j, s);
    all.retain(|p| p.field == "zones");
    all
}

/// ข้อเดียว เริ่มไม่ได้ไหม และมีคำนี้
#[track_caller]
fn one(j: &EncodeJob, block: bool, word: &str) {
    let all = about(j, &paper());
    assert!(
        matches!(all.as_slice(), [p] if p.block == block && p.text.contains(word)),
        "{word}\n{all:#?}"
    );
}

#[test]
fn good_zones_have_nothing_to_say() {
    let zones = [
        zone(90.0, 100.0, "bitrate", 0.5),
        zone(0.0, 10.0, "qp", 30.0),
        zone(10.0, 20.0, "qp", 0.0),
    ];
    for encoder in ["x264", "x265"] {
        assert_eq!(about(&job(encoder, &zones), &paper()), [], "{encoder}");
    }
}

#[test]
fn bad_times_do_not_start() {
    let half = |from, to| zone(from, to, "bitrate", 0.5);
    one(
        &job("x264", &[half(5.0, 5.0)]),
        true,
        "ช่วงที่เริ่ม 00:05.000 เวลาจบต้องอยู่หลังเวลาเริ่ม",
    );
    one(&job("x264", &[half(-1.0, 5.0)]), true, "เวลาจบต้องอยู่หลัง");
    one(&job("x264", &[half(f64::NAN, 5.0)]), true, "เวลาจบต้องอยู่หลัง");
    one(
        &job("x264", &[half(90.0, 100.5)]),
        true,
        "ช่วงที่จบ 01:40.500 เกินความยาวเรื่อง 01:40.000",
    );
    assert_eq!(
        about(&job("x264", &[half(90.0, 100.001)]), &paper()),
        [],
        "ปัดเป็นมิลลิวินาที"
    );
    // เรียงบนจอสลับกันได้ ดูจากเวลา
    one(
        &job("x265", &[half(20.0, 30.0), half(10.0, 20.5)]),
        true,
        "ช่วงที่เริ่ม 00:20.000 ซ้อนกับช่วงก่อนหน้า",
    );
}

#[test]
fn bad_amounts_do_not_start() {
    for (mode, value, word) in [
        ("qp", 52.0, "0 ถึง 51"),
        ("qp", 20.5, "จำนวนเต็ม"),
        ("qp", f64::NAN, "0 ถึง 51"),
        ("bitrate", 0.0, "0.01 ถึง 100"),
        ("bitrate", 101.0, "0.01 ถึง 100"),
        ("", 1.0, "ยังไม่ได้เลือก"),
    ] {
        one(&job("x264", &[zone(1.0, 2.0, mode, value)]), true, word);
    }
}

#[test]
fn encoders_and_modes_that_cannot_say_so() {
    let zones = [zone(1.0, 2.0, "qp", 30.0)];
    one(
        &job("svt-av1", &zones),
        true,
        "SVT-AV1 ตั้งคุณภาพแยกช่วงเวลาไม่ได้ ใช้ได้กับ x264 และ x265",
    );
    one(&job("copy", &zones), true, "คัดลอกภาพเดิม ตั้งคุณภาพแยก");
    let mut j = job("x264", &zones);
    j.spec.video.rate.mode = "lossless".into();
    one(&j, true, "ไม่เสียคุณภาพ");
    let mut j = job("x264", &zones);
    j.spec.picture.filters.dedup = true;
    one(&j, true, "ตั้งเฟรมเรตคงที่");
}

#[test]
fn zones_that_do_nothing_are_told() {
    let mut j = job("x265", &[zone(1.0, 2.0, "qp", 30.0)]);
    j.cut = Some([10.0, 20.0]);
    one(&j, false, "อยู่นอกช่วงที่ตัด");
    j.zones = vec![zone(20.0, 30.0, "qp", 30.0)];
    one(&j, false, "ช่วงที่เริ่ม 00:20.000 อยู่นอกช่วงที่ตัด");
    one(
        &job("x265", &[zone(1.0, 1.01, "qp", 30.0)]),
        false,
        "สั้นกว่าหนึ่งเฟรม",
    );
    let mut j = job("x264", &[zone(1.0, 2.0, "qp", 28.0)]);
    j.spec.video.bits = 10;
    one(&j, false, "QP 28 ในช่วงเวลาจึงเป็น 40 ในคำสั่ง");
}
