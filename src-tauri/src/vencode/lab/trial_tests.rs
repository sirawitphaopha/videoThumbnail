use crate::app::finish::Trouble;
use std::cell::RefCell;

use super::super::testkit::{film, scene};
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::{ctx, numbered, numbers};
use crate::vencode::{codecs, source};

/// ได้เฟรมครบตามฉาก เฟรมแรกคือเฟรมที่ขอ และจบก่อน to · หนึ่งรอบกับสองรอบได้เท่ากัน
#[test]
fn a_trial_holds_exactly_the_scene() {
    let dir = TempDir::new("lab-trial");
    let path = numbered(dir.path(), "n.mkv", "", crate::scene::testkit::X264);
    let src = source::read(&tools(), &path).unwrap();
    let (kit, work) = (tools(), TempDir::new("lab-trial-work"));
    let cx = ctx(&kit, work.path());
    let mut job = EncodeJob {
        src: path.to_string_lossy().into(),
        ..EncodeJob::default()
    };
    job.spec.video.encoder = "x264".into();
    for passes in [1, 2] {
        job.spec.video.rate.crf = 1.0;
        if passes == 2 {
            job.spec.video.rate.mode = "bitrate".into();
        }
        let v = VideoJob::new(&job, &src).unwrap();
        let to = dir.path().join(format!("out{passes}.mkv"));
        let parts = RefCell::new(vec![]);
        let on = |part: f64, _: &Progress| parts.borrow_mut().push(part);
        let trial = encode(&v, &job, &scene(1.0, 2.0), (3000, &to), &cx, &on).unwrap();
        assert_eq!(numbers(&to), (24..48).collect::<Vec<u32>>());
        assert_eq!(trial.bytes, std::fs::metadata(&to).unwrap().len());
        assert!(parts.borrow().is_sorted(), "ความคืบหน้าถอยหลัง");
        let cwd = trial.cwd().to_path_buf();
        assert!(cwd.is_dir());
        drop(trial);
        assert!(!cwd.exists());
    }
}

/// การ์ด AMD ทำทีละเรื่องทั้งโปรแกรม ห้องลองค่าต้องรอเหมือนกัน หยุดระหว่างรอได้
#[test]
fn an_amd_card_is_waited_for() {
    use std::sync::atomic::{AtomicBool, Ordering};
    let dir = TempDir::new("lab-amd");
    let path = film(dir.path(), "a.mkv", "320x180", 1);
    let src = source::read(&tools(), &path).unwrap();
    let (kit, work) = (tools(), TempDir::new("lab-amd-work"));
    let mut job = EncodeJob {
        src: path.to_string_lossy().into(),
        ..EncodeJob::default()
    };
    job.spec.video.encoder = "hevc_amf".into();
    let v = VideoJob::new(&job, &src).unwrap();
    let halt = AtomicBool::new(false);
    let said = RefCell::new(vec![]);
    let emit = |step: super::super::super::Step| {
        said.borrow_mut().push(step.phase);
        halt.store(true, Ordering::SeqCst);
    };
    let cx = Ctx {
        stop: &|| halt.load(Ordering::SeqCst),
        emit: &emit,
        ..ctx(&kit, work.path())
    };
    let busy = card_turn::wait(codecs::find("av1_amf").unwrap(), &ctx(&kit, work.path()));
    let to = dir.path().join("out.mkv");
    let ended = encode(&v, &job, &scene(0.0, 1.0), (0, &to), &cx, &|_, _| {});
    drop(busy);
    let Err(problem) = ended else {
        panic!("ต้องรอจนถูกหยุด");
    };
    assert_eq!(problem.kind, Trouble::Cancelled);
    assert!(said.borrow()[0].contains("รอการ์ดจอ AMD"), "{said:?}");
    assert!(!to.exists());
}
