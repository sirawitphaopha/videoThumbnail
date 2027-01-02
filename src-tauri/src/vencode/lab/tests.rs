//! ห้องลองค่าทั้งห้องกับหนังที่ทำเอง
use crate::app::finish::Trouble;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::picture::Borders;

fn values(cells: &[LabCell]) -> Vec<&str> {
    cells.iter().map(|c| c.value.as_str()).collect()
}

/// ฉากนอกช่วงที่ตัดไว้ไม่เริ่ม บอกว่าฉากไหน (AUDIT encode ข้อ 50)
#[test]
fn a_scene_outside_the_cut_never_starts() {
    let dir = TempDir::new("lab-cut");
    let path = film(dir.path(), "หนัง.mkv", "320x180", 6);
    let bench = Bench::new();
    let mut order = ask("lab-cut", &path, &["30"], &[]);
    order.scenes = vec![scene(2.0, 3.0), scene(4.5, 5.5)];
    order.job = Some(EncodeJob {
        cut: Some([1.0, 5.0]),
        ..order.job.unwrap_or_default()
    });
    let problem = bench.run(&order).unwrap_err();
    assert!(problem.detail[0].contains("ฉากที่ 2"), "{problem:?}");
    order.scenes.pop();
    assert_eq!(bench.run(&order).unwrap()[0].state, CellState::Done);
}

/// สามระดับ สองฉาก สองแบบวัด · crf ต่ำกว่าได้ไฟล์ใหญ่กว่าและคะแนนดีกว่า ภาพของทุกระดับเป็นเฟรมเดียวกัน
#[test]
fn a_whole_room_from_start_to_finish() {
    let dir = TempDir::new("lab-room");
    let path = film(dir.path(), "หนัง.mkv", "320x180", 6);
    let bench = Bench::new();
    let kinds = [ScoreKind::Ssimulacra2, ScoreKind::Vmaf];
    let mut order = ask("lab-1", &path, &["16", "26", "36"], &kinds);
    order.scenes = vec![scene(1.0, 2.0), scene(4.0, 5.0)];
    let cells = bench.run(&order).unwrap();
    assert_eq!(values(&cells), ["16", "26", "36"]);
    for cell in &cells {
        assert_eq!((cell.state, cell.why.as_str()), (CellState::Done, ""));
        let whole = cell.whole.unwrap();
        assert!(whole.low <= whole.bytes && whole.bytes <= whole.high);
        assert!(cell.fps > 0.0 && cell.seconds > 0.0);
        let measured: Vec<ScoreKind> = cell.scores.iter().map(|s| s.kind).collect();
        assert_eq!(measured, kinds);
        assert_eq!((cell.scores[0].frames, cell.scores[1].frames), (48, 46));
        let inside = |at: f64| (1.0..2.0).contains(&at) || (4.0..5.0).contains(&at);
        assert!(
            cell.scores[0].worst.iter().all(|s| inside(s.at)),
            "{:?}",
            cell.scores[0]
        );
        assert_eq!(cell.shots.len(), 2);
        for (shot, first) in cell.shots.iter().zip(&cells[0].shots) {
            assert!(Path::new(&shot.file).is_file() && Path::new(&shot.path).is_file());
            assert_eq!((shot.frame, shot.width, shot.height), (Some(12), 320, 180));
            assert!((shot.pts - first.pts).abs() < 1e-6);
        }
        let films = cell
            .shots
            .iter()
            .map(|s| std::fs::metadata(&s.path).unwrap().len());
        assert_eq!(cell.bytes, films.sum::<u64>());
    }
    for w in cells.windows(2) {
        assert!(w[0].bytes > w[1].bytes && w[0].whole.unwrap().bytes > w[1].whole.unwrap().bytes);
        for (better, worse) in w[0].scores.iter().zip(&w[1].scores) {
            assert!(better.mean > worse.mean, "{better:?} {worse:?}");
        }
    }
    // หน้าเทียบถามแล้วรู้ว่าไฟล์นี้มาจากช่วงไหน
    let film = Path::new(&cells[1].shots[1].path);
    let origin = trials().into_iter().find(|o| o.path == film).unwrap();
    assert_eq!((origin.from, origin.label.as_str()), (4.0, "crf 26"));
    assert_eq!(origin.src, order.path);
    // ลำดับที่บอกหน้าจอ เริ่ม มีขนาดกับภาพ แล้วเสร็จ
    let told = bench.told.lock().unwrap();
    let states: Vec<(&str, CellState, bool)> = told
        .iter()
        .map(|c| (c.value.as_str(), c.state, c.whole.is_some()))
        .collect();
    let of = |v: &'static str| {
        [
            (v, CellState::Work, false),
            (v, CellState::Work, true),
            (v, CellState::Done, true),
        ]
    };
    assert_eq!(states, [of("16"), of("26"), of("36")].concat());
    assert_eq!(*told.last().unwrap(), cells[2]);
    let steps = bench.steps.lock().unwrap();
    let pct: Vec<f64> = steps.iter().map(|s| s.pct).collect();
    assert!(pct.is_sorted() && pct[pct.len() - 1] >= 100.0, "{pct:?}");
    assert!(steps.iter().any(|s| s.phase == "กำลังลอง crf 26 ฉากที่จำไว้"));
    assert!(steps.iter().any(|s| s.phase == "กำลังวัด VMAF ของ crf 36"));
    assert!(bench.leftovers().is_empty(), "{:?}", bench.leftovers());
    bench.street().clear("lab-1");
    assert!(!Path::new(&cells[0].shots[0].path).exists());
    assert!(!Path::new(&cells[0].shots[0].file).exists());
}

/// ขนาดทั้งเรื่องคือตัวคาดเดิม และของจริงอยู่ในช่วงที่บอก
#[test]
fn the_whole_size_comes_from_the_usual_estimate() {
    let dir = TempDir::new("lab-size");
    let path = film(dir.path(), "a.mkv", "320x180", 30);
    let bench = Bench::new();
    let order = ask("lab-size", &path, &["24"], &[]);
    let cell = bench.run(&order).unwrap().remove(0);
    let out = TempDir::new("lab-size-out");
    let mut job = EncodeJob {
        src: order.path.clone(),
        out_dir: out.path().to_string_lossy().into(),
        spec: order.spec.clone(),
        ..EncodeJob::default()
    };
    job.spec.video.rate.crf = 24.0;
    let real = crate::vencode::testkit::run(&job).unwrap().size as f64;
    let whole = cell.whole.unwrap();
    let within = real >= whole.low as f64 * 0.97 && real <= whole.high as f64 * 1.03;
    assert!(within, "จริง {real} คาด {whole:?}");
    assert!(cell.scores.is_empty());
}

/// ตัดขอบ ย่อ ลดนอยส์ และฝังซับ แล้วเข้ารหัสแบบไม่เสีย ได้เต็มร้อย คือสองข้างผ่านกราฟเดียวกันจริงทุกเฟรม
#[test]
fn a_lossless_trial_is_perfect_through_every_filter() {
    let dir = TempDir::new("lab-lossless");
    let path = film(dir.path(), "a.mkv", "640x360", 4);
    let subs = dir.path().join("ซับ.srt");
    std::fs::write(&subs, "1\n00:00:01,000 --> 00:00:03,000\nสวัสดี\n").unwrap();
    let bench = Bench::new();
    let mut order = ask("lab-less", &path, &["0"], &[ScoreKind::Ssimulacra2]);
    order.scenes = vec![scene(1.5, 2.5)];
    order.spec.video.encoder = "ffv1".into();
    order.spec.video.params.clear();
    order.spec.video.rate.mode = "lossless".into();
    order.vary = LabVary::Field {
        field: "rate.passes".into(),
        values: vec!["1".into()],
    };
    order.spec.picture.short = 180;
    order.spec.picture.filters.noise.kind = "hqdn3d".into();
    order.spec.picture.filters.fade_in = 2.0;
    order.job = Some(EncodeJob {
        crop: Some(Borders {
            top: 20,
            bottom: 60,
            ..Borders::default()
        }),
        burn: Some(crate::vencode::picture::Burn::File {
            path: subs.to_string_lossy().into(),
        }),
        ..EncodeJob::default()
    });
    let cell = bench.run(&order).unwrap().remove(0);
    let score = &cell.scores[0];
    assert_eq!(
        (score.mean, score.min, score.frames),
        (Some(100.0), Some(100.0), 24),
        "{cell:?}"
    );
    assert!(
        score.notes.iter().any(|n| n.starts_with("ตัดขอบต้นฉบับ")),
        "{:?}",
        score.notes
    );
    assert!(score.notes.iter().any(|n| n.starts_with("ย่อต้นฉบับ")));
}

/// ฉากยาวให้คะแนนเฟรมกระจายทั้งฉากและบอกไว้ · VMAF เร็วพอ วัดครบ ไม่นับเฟรมแรก
#[test]
fn long_scenes_are_scored_by_sampling() {
    let dir = TempDir::new("lab-sample");
    let path = film(dir.path(), "a.mkv", "320x180", 5);
    let kinds = [ScoreKind::Ssimulacra2, ScoreKind::Vmaf];
    let mut order = ask("lab-sample", &path, &["30"], &kinds);
    order.scenes = vec![scene(0.5, 4.5)];
    let cell = Bench::new().run(&order).unwrap().remove(0);
    let [seen, every] = &cell.scores[..] else {
        panic!("{cell:?}")
    };
    assert_eq!((seen.frames, every.frames), (32, 95));
    assert!(
        seen.notes
            .iter()
            .any(|n| n == "วัดหนึ่งในทุก 3 เฟรมกระจายทั้งฉาก")
    );
    assert!(every.notes.iter().all(|n| !n.starts_with("วัดหนึ่งใน")));
}

/// ระดับที่ใช้ไม่ได้ล้มระดับเดียว ระดับอื่นยังทำ
#[test]
fn one_bad_level_does_not_end_the_room() {
    let dir = TempDir::new("lab-bad");
    let path = film(dir.path(), "a.mkv", "320x180", 2);
    let bench = Bench::new();
    let cells = bench
        .run(&ask("lab-bad", &path, &["20", "99", "30"], &[]))
        .unwrap();
    let states: Vec<CellState> = cells.iter().map(|c| c.state).collect();
    assert_eq!(states, [CellState::Done, CellState::Fail, CellState::Done]);
    let bad = &cells[1];
    assert!(!bad.why.is_empty() && bad.whole.is_none() && bad.shots.is_empty());
    assert_eq!(bad.value, "99");
}

/// ค่าอื่นที่ใช้ด้วยกันไม่ได้ เริ่มไม่ได้ทั้งห้อง ไม่ใช่ล้มทีละระดับจนครบ
#[test]
fn a_broken_setup_never_starts() {
    let dir = TempDir::new("lab-setup");
    let path = film(dir.path(), "a.mkv", "320x180", 2);
    let bench = Bench::new();
    let kind = |order: &LabAsk| bench.run(order).unwrap_err().kind;
    let mut order = ask("lab-setup", &path, &["20", "30"], &[]);
    order
        .spec
        .video
        .params
        .insert("aq-mode".into(), "77".into());
    assert_eq!(kind(&order), Trouble::Settings);
    order.spec.video.encoder = "copy".into();
    assert_eq!(kind(&order), Trouble::Settings);
    let mut order = ask("lab-setup", &path, &["20", "30"], &[]);
    order.scenes = vec![scene(3.0, 1.0), scene(f64::NAN, 2.0)];
    assert_eq!(kind(&order), Trouble::Other);
    order = ask("lab-setup", Path::new("D:\\ไม่มี.mkv"), &["20"], &[]);
    assert_eq!(kind(&order), Trouble::BadSource);
    assert!(bench.told.lock().unwrap().is_empty(), "ยังไม่ได้เริ่มต้องไม่มีช่อง");
}

/// วัดไม่ได้แบบหนึ่ง ระดับนั้นยังเสร็จ แบบอื่นยังได้
#[test]
fn an_unmeasurable_kind_leaves_the_level_done() {
    let dir = TempDir::new("lab-hdr");
    let path = crate::vencode::testkit::hdr10(dir.path());
    let bench = Bench::new();
    let mut order = ask(
        "lab-hdr",
        &path,
        &["10", "40"],
        &[ScoreKind::Vmaf, ScoreKind::Ssimulacra2],
    );
    order.spec.video.encoder = "x265".into();
    order.scenes = vec![scene(0.0, 0.5)];
    let cells = bench.run(&order).unwrap();
    for cell in &cells {
        assert_eq!(cell.state, CellState::Done, "{}", cell.why);
        assert!(cell.scores[0].mean.is_none() && !cell.scores[0].why.is_empty());
        assert_eq!(cell.scores[1].frames, 12);
    }
    assert!(cells[0].scores[1].mean > cells[1].scores[1].mean);
}

/// หยุดระหว่างระดับที่สอง ระดับแรกยังเปิดได้ ระดับที่ค้างบอกว่าหยุด ไม่มีไฟล์ทำค้าง
#[test]
fn stopping_keeps_what_was_finished() {
    let dir = TempDir::new("lab-stop");
    let path = film(dir.path(), "a.mkv", "320x180", 4);
    let bench = Bench::new();
    let halt = AtomicBool::new(false);
    let order = ask(
        "lab-stop",
        &path,
        &["20", "30", "40"],
        &[ScoreKind::Ssimulacra2],
    );
    let stop = || {
        let told = bench.told.lock().unwrap();
        let second = told.iter().filter(|c| c.value == "30").count();
        halt.fetch_or(second > 0, Ordering::SeqCst) || second > 0
    };
    let ended = bench.run_until(&order, &stop).unwrap_err();
    assert_eq!(
        (ended.kind.as_str(), ended.title.as_str()),
        ("cancelled", "หยุดแล้ว")
    );
    let told = bench.told.lock().unwrap();
    let last = told.last().unwrap();
    assert_eq!((last.value.as_str(), last.state), ("30", CellState::Stop));
    let first = told.iter().find(|c| c.state == CellState::Done).unwrap();
    assert!(Path::new(&first.shots[0].path).is_file() && Path::new(&first.shots[0].file).is_file());
    assert!(bench.leftovers().is_empty(), "{:?}", bench.leftovers());
}

/// ก้อนที่ส่งให้หน้าจอชื่อช่องตรงกับสัญญาทุกตัว
#[test]
fn cells_are_written_as_agreed() {
    let cell = LabCell {
        value: "18".into(),
        state: CellState::Done,
        whole: Some(WholeSize {
            bytes: 3,
            low: 2,
            high: 4,
        }),
        scores: vec![Score::refused(ScoreKind::Vmaf, "เพราะ")],
        ..LabCell::default()
    };
    let said = serde_json::to_value(&cell).unwrap();
    let want = serde_json::json!({
        "value": "18", "state": "done", "bytes": 0,
        "whole": { "bytes": 3, "low": 2, "high": 4 },
        "seconds": 0.0, "fps": 0.0,
        "scores": [{
            "kind": "vmaf", "mean": null, "low1": null, "min": null,
            "worst": [], "frames": 0, "notes": [], "why": "เพราะ"
        }],
        "shots": [], "why": ""
    });
    assert_eq!(said, want);
    let scene: LabScene =
        serde_json::from_str(r#"{"why":"dark","from":612.0,"to":616.0,"name":"","note":""}"#)
            .unwrap();
    assert_eq!(scene.why, SceneWhy::Dark);
}
