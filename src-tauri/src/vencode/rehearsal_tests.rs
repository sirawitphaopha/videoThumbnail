use std::cell::RefCell;

use super::super::picture_kit::set;
use super::super::testkit::{ffmpeg, job};
use super::*;
use crate::app::testkit::{TempDir, tools};

/// หนังสี่นาที เฟรมน้อย ภาพเล็ก สร้างเร็ว
fn long(dir: &Path) -> std::path::PathBuf {
    let out = dir.join("ยาว.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=128x72:r=10:d=240 -f lavfi -i sine=f=440:d=240:r=48000 -c:v libx264 -preset ultrafast -g 50 -c:a ac3",
        &[],
        &out,
    );
    out
}

/// ซ้อมหนึ่งครั้ง คืนผลกับข้อความที่ขึ้นจอ โฟลเดอร์ชั่วคราวต้องไม่เหลืออะไร
fn tried(j: &EncodeJob, dir: &Path) -> (Result<(), ApplyProblem>, Vec<String>) {
    let work = dir.join("ที่ทำงาน");
    std::fs::create_dir_all(&work).unwrap();
    let said = RefCell::new(vec![]);
    let made = pass(
        j,
        &Ctx {
            tools: &tools(),
            work: &work,
            user_encoders: &work,
            priority: "normal",
            expect: None,
            stop: &|| false,
            emit: &|step| {
                assert!(step.pct <= 0.0, "แถบของเรื่องยังไม่เดิน");
                said.borrow_mut().push(step.phase);
            },
        },
    );
    assert_eq!(
        std::fs::read_dir(&work).unwrap().count(),
        0,
        "ไฟล์ที่ซ้อมต้องหาย"
    );
    let mut said = said.into_inner();
    said.dedup();
    (made, said)
}

/// ค่าที่ดีผ่านในรอบเดียว ค่าที่จะล้มรู้ก่อนเริ่ม พร้อมเหตุผลของขั้นที่ล้ม และไม่มีไฟล์ในโฟลเดอร์ของผู้ใช้
#[test]
fn a_job_that_would_fail_is_caught_in_two_seconds() {
    let dir = TempDir::new("venc-rehearsal");
    let src = long(dir.path());
    let out = dir.path().join("ปลายทาง");
    std::fs::create_dir_all(&out).unwrap();
    let mut j = job(&src, &out, "x264", "mkv");
    let (made, said) = tried(&j, dir.path());
    made.unwrap_or_else(|p| panic!("{} {:?}", p.title, p.detail));
    assert_eq!(said, ["กำลังซ้อมสองวินาทีก่อนแปลงจริง"]);
    // ทิ้งสามในสี่เฟรมหลังเข้ารหัส จำนวนเฟรมผิด ตัวตรวจจับได้หลังเข้ารหัสจบเท่านั้น
    j.spec.picture.filters = set(r#"{ "fps": { "mode": "cfr", "value": "5" } }"#);
    j.spec.video.extra = r"-g 1 -bsf:v noise=drop=mod(n\,4)".into();
    let (made, said) = tried(&j, dir.path());
    let why = made.unwrap_err();
    assert!(why.title.contains("ซ้อม"), "{}", why.title);
    assert!(why.detail.len() > 1, "{:?}", why.detail);
    assert_eq!(said.len(), 2, "จุดแรกไม่ผ่านต้องลองอีกจุด {said:?}");
    assert_eq!(std::fs::read_dir(&out).unwrap().count(), 0);
}

fn info(secs: f64) -> SourceInfo {
    let mut s = super::super::testkit::paper();
    s.duration = secs;
    s
}

#[test]
fn short_films_copies_and_scenes_go_straight_to_work() {
    let film = info(7200.0);
    let good = EncodeJob::default();
    let at = trial(&good, &film, 0.5).unwrap().cut;
    assert_eq!(at, Some([3600.0, 3602.0]));
    assert!(trial(&good, &info(100.0), 0.5).is_none());
    let mut copy = good.clone();
    copy.spec.video.encoder = "copy".into();
    assert!(trial(&copy, &film, 0.5).is_none());
    let mut scene = good.clone();
    scene.scene = Some(crate::scene::SceneJob::Join(
        crate::scene::coded::JoinJob::default(),
    ));
    assert!(trial(&scene, &film, 0.5).is_none());
    // ตัดช่วงมา ซ้อมในช่วงนั้น
    let mut part = good.clone();
    part.cut = Some([1000.0, 2000.0]);
    assert_eq!(
        trial(&part, &film, 0.5).unwrap().cut,
        Some([1500.0, 1502.0])
    );
    part.cut = Some([1000.0, 1060.0]);
    assert!(trial(&part, &film, 0.5).is_none());
}

/// ตั้งไว้ 4 GB ทั้งเรื่อง สองวินาทีต้องใช้บิตเรตของทั้งเรื่อง ไม่ใช่อัด 4 GB ลงสองวินาที
#[test]
fn a_size_for_the_whole_film_becomes_its_bitrate() {
    let film = info(7200.0);
    let mut j = EncodeJob::default();
    j.spec.video.rate.mode = "size".into();
    j.spec.video.rate.size_mb = 4000.0;
    let rate = trial(&j, &film, 0.5).unwrap().spec.video.rate;
    assert_eq!(rate.mode, "bitrate");
    assert!((3000..4600).contains(&rate.kbps), "{}", rate.kbps);
}
