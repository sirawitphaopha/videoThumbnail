//! หาเลขคุณภาพกับหนังที่ทำเอง ลองจริง วัดจริง แล้วแปลงทั้งเรื่องมาวัดซ้ำ
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use super::testkit::*;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::picture::Borders;
use crate::vencode::spec::{EncodeJob, Zone};
use crate::vencode::testkit as kit;
use crate::vencode::{codecs, source};

/// 🔴 คะแนนของทั้งไฟล์ต่ำกว่าที่ตั้งได้ไม่เกินหนึ่ง และไม่ได้ไฟล์ใหญ่เกินจำเป็น ทั้งสองแบบวัด
#[test]
fn the_whole_film_keeps_the_score() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "หนัง.mkv", 30);
    let before = kit::hash(&src);
    for (encoder, kind, target) in [
        ("x264", ScoreKind::Ssimulacra2, 70.0),
        ("x265", ScoreKind::Vmaf, 90.0),
    ] {
        let out = TempDir::new("aim-out");
        let mut job = aimed(&src, out.path(), encoder, kind, target);
        bench.told.lock().unwrap().clear();
        bench.steps.lock().unwrap().clear();
        let found = bench.hunt(&job).unwrap();
        let here = format!("{encoder} {found:?}");
        let crf = found.crf.unwrap();
        assert_eq!(
            (found.kind, found.target, found.why.as_str()),
            (kind, target, "")
        );
        assert!(
            found.got >= target && found.got == found.mean && found.low1 <= found.mean,
            "{here}"
        );
        assert_eq!(found.scenes.len(), 6, "{here}");
        let mine = found.rounds.iter().find(|r| r.crf == crf).unwrap();
        assert_eq!((mine.got, mine.low1), (found.got, found.low1), "{here}");
        // บอกทุกรอบ รอบก่อนหน้ายังอยู่ครบ
        let told = bench.told.lock().unwrap().clone();
        assert_eq!(told.len(), found.rounds.len());
        for (n, rounds) in told.iter().enumerate() {
            assert_eq!(rounds[..], found.rounds[..=n]);
            assert_eq!(rounds[n].round, n + 1);
        }
        let steps = bench.steps.lock().unwrap().clone();
        let pct: Vec<f64> = steps.iter().map(|s| s.pct).collect();
        assert!(
            pct.is_sorted() && pct.iter().all(|p| (0.0..=100.0).contains(p)),
            "{pct:?}"
        );
        let name = format!(
            "กำลังหา crf รอบที่ 1 ลอง crf {}",
            codecs::find(encoder).unwrap().crf.default
        );
        assert_eq!(steps[0].phase, name);
        assert_eq!(
            steps[steps.len() - 1].phase,
            format!("กำลังคาดขนาดที่ crf {crf}")
        );
        assert_eq!(
            kit::listing(bench.dir.path()),
            ["หนัง.mkv"],
            "ต้องไม่เหลือไฟล์ลอง"
        );

        job.spec.video.rate.crf = crf;
        let made = kit::run(&job).unwrap();
        let real = whole(&src, &made.path, kind).mean.unwrap();
        assert!(
            real >= target - 1.0 && real <= target + 4.0,
            "ทั้งไฟล์ {real} {here}"
        );
        let guess = found.estimate.unwrap();
        let size = made.size as f64;
        assert!(
            size >= guess.low as f64 * 0.9 && size <= guess.high as f64 * 1.1,
            "{size} {guess:?}"
        );
    }
    assert_eq!(kit::hash(&src), before, "ต้นฉบับต้องไม่ถูกแตะ");
}

/// ทำไม่ได้บอกคะแนนสูงสุดหลังลองค่าที่ชัดสุดแล้ว ไม่ใช่ข้อผิดพลาด
#[test]
fn an_impossible_score_is_told() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "a.mkv", 3);
    let job = aimed(
        &src,
        bench.dir.path(),
        "x265",
        ScoreKind::Ssimulacra2,
        100.0,
    );
    let found = bench.hunt(&job).unwrap();
    assert_eq!((found.crf, found.estimate.clone()), (None, None));
    assert!(
        found.rounds.iter().any(|r| r.crf == 0.0),
        "{:?}",
        found.rounds
    );
    let top = found.rounds.iter().map(|r| r.got).fold(0.0, f64::max);
    assert_eq!(found.got, top);
    let why = format!("x265 ทำ SSIMULACRA2 ของเรื่องนี้ได้สูงสุด {top:.1} ที่ crf 0 ต่ำกว่า 100 ที่ตั้งไว้");
    assert_eq!(found.why, why);
    assert_eq!(found.notes[0], "เรื่องสั้นกว่า 12 วินาที จึงลองทั้งเรื่อง");
    assert_eq!(found.aimed(), None);
    let problem = found.cannot(&job.src);
    assert_eq!(problem.kind, "score");
    assert_eq!(problem.detail, [why, "ไฟล์ต้นฉบับ a.mkv ไม่ถูกแตะ".to_string()]);
}

/// ตัดช่วง ตัดขอบ ย่อ · ลองเฉพาะในช่วง และวัดเทียบกับภาพที่ตัวเข้ารหัสได้รับจริง
#[test]
fn a_cut_and_cropped_job_is_tried_as_it_will_be() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "a.mkv", 18);
    let mut job = aimed(&src, bench.dir.path(), "x264", ScoreKind::Vmaf, 80.0);
    job.cut = Some([3.31, 16.0]);
    job.crop = Some(Borders {
        top: 20,
        bottom: 20,
        ..Borders::default()
    });
    job.spec.picture.short = 120;
    let found = bench.hunt(&job).unwrap();
    assert!(found.crf.is_some(), "{found:?}");
    assert_eq!(found.scenes.len(), 6);
    assert!(
        found
            .scenes
            .iter()
            .all(|s| s.from >= 3.31 && s.to <= 16.001),
        "{:?}",
        found.scenes
    );
    assert!(
        found.notes.iter().any(|n| n.starts_with("ตัดขอบต้นฉบับ")),
        "{:?}",
        found.notes
    );
    let notes = &found.notes;
    assert!(
        (1..notes.len()).all(|n| !notes[..n].contains(&notes[n])),
        "ซ้ำ {notes:?}"
    );
    job.cut = Some([4.0, 7.0]);
    let short = bench.hunt(&job).unwrap();
    assert_eq!(short.scenes, [Span { from: 4.0, to: 7.0 }]);
    assert_eq!(short.notes[0], "ช่วงที่ตัดสั้นกว่า 12 วินาที จึงลองทั้งช่วง");
}

/// แยกคุณภาพตามช่วงต้องนับเฟรมก่อนเข้ารหัสทุกฉาก ขั้นนั้นเริ่มนับจากศูนย์เอง แถบของการหาต้องไม่ถอยตาม
#[test]
fn zones_never_rewind_the_bar() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "a.mkv", 5);
    let mut job = aimed(&src, bench.dir.path(), "x264", ScoreKind::Vmaf, 80.0);
    job.cut = Some([1.0, 4.0]);
    job.zones = vec![Zone {
        from: 2.0,
        to: 3.0,
        mode: "qp".into(),
        value: 20.0,
    }];
    assert!(bench.hunt(&job).unwrap().crf.is_some());
    let steps = bench.steps.lock().unwrap();
    let pct: Vec<f64> = steps.iter().map(|s| s.pct).collect();
    assert!(pct.is_sorted(), "{pct:?}");
}

/// หยุดกลางรอบ ได้ว่าหยุด ไม่เหลือไฟล์
#[test]
fn stopping_leaves_nothing_behind() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "a.mkv", 14);
    let job = aimed(&src, bench.dir.path(), "x264", ScoreKind::Ssimulacra2, 85.0);
    // หยุดตอนเข้ารหัสฉากแรก กับตอนวัดคะแนน
    for part in [0.2, 0.8] {
        let stop = AtomicBool::new(false);
        bench.steps.lock().unwrap().clear();
        let stopped = || {
            let steps = bench.steps.lock().unwrap();
            let scene = 90.0 / 6.0 / 6.0;
            if steps.last().is_some_and(|s| s.pct >= scene * part) {
                stop.store(true, Ordering::SeqCst);
            }
            stop.load(Ordering::SeqCst)
        };
        assert_eq!(
            bench.hunt_until(&job, &stopped).unwrap_err().kind,
            "cancelled"
        );
        assert_eq!(kit::listing(bench.dir.path()), ["a.mkv"]);
    }
    assert!(bench.told.lock().unwrap().is_empty());
}

/// ค่าที่ใช้ไม่ได้ไม่เริ่ม และชี้ช่องที่ผิด
#[test]
fn what_cannot_be_aimed_is_refused() {
    let problems = |job: &EncodeJob, src: &source::SourceInfo| {
        let found = crate::vencode::problems::problems(job, src);
        let blocks = found.into_iter().filter(|p| p.block);
        blocks.map(|p| (p.field, p.text)).collect::<Vec<_>>()
    };
    let sdr = kit::paper();
    let mut hdr = sdr.clone();
    hdr.video.transfer = "smpte2084".into();
    hdr.video.hdr = "hdr10".into();
    hdr.video.bits = 10;
    hdr.video.pix_fmt = "yuv420p10le".into();
    let job = |encoder: &str, kind, value| {
        aimed(
            Path::new(&sdr.path),
            Path::new("D:\\out"),
            encoder,
            kind,
            value,
        )
    };
    use ScoreKind::{Butteraugli, Ssimulacra2, Vmaf, Xpsnr};
    for (what, job, src, field) in [
        ("ใช้ได้", job("x265", Ssimulacra2, 85.0), &sdr, None),
        ("ขอบล่าง", job("x265", Vmaf, 30.0), &sdr, None),
        ("HDR", job("x265", Ssimulacra2, 85.0), &hdr, None),
        ("การ์ดจอ", job("hevc_nvenc", Vmaf, 95.0), &sdr, None),
        (
            "ต่ำไป",
            job("x265", Vmaf, 29.5),
            &sdr,
            Some("video.rate.score"),
        ),
        (
            "สูงไป",
            job("x265", Vmaf, 100.5),
            &sdr,
            Some("video.rate.score"),
        ),
        (
            "ไม่ใช่เลข",
            job("x265", Vmaf, f64::NAN),
            &sdr,
            Some("video.rate.score"),
        ),
        (
            "แบบวัด",
            job("x265", Xpsnr, 45.0),
            &sdr,
            Some("video.rate.score"),
        ),
        (
            "กลับด้าน",
            job("x265", Butteraugli, 45.0),
            &sdr,
            Some("video.rate.score"),
        ),
        (
            "VMAF กับ HDR",
            job("x265", Vmaf, 95.0),
            &hdr,
            Some("video.rate.score"),
        ),
        (
            "ProRes",
            job("prores", Vmaf, 95.0),
            &sdr,
            Some("video.rate.mode"),
        ),
    ] {
        let fields: Vec<String> = problems(&job, src).into_iter().map(|p| p.0).collect();
        let fields: Vec<&str> = fields
            .iter()
            .map(String::as_str)
            .filter(|f| f.starts_with("video.rate"))
            .collect();
        assert_eq!(fields.first().copied(), field, "{what}");
    }
    // แปลงเป็นภาพธรรมดาแล้ววัดด้วย VMAF ได้
    let mut plain = job("x265", Vmaf, 95.0);
    plain.spec.video.hdr = "sdr".into();
    assert!(problems(&plain, &hdr).is_empty());
    let mut forgot = job("x265", Vmaf, 95.0);
    forgot.spec.video.rate.score = None;
    assert_eq!(problems(&forgot, &sdr)[0].0, "video.rate.score");
    // เลข crf ที่ค้างอยู่เกินช่วงของตัวเข้ารหัส ไม่เกี่ยวกับโหมดนี้
    let mut stale = job("x265", Vmaf, 95.0);
    stale.spec.video.rate.crf = 200.0;
    assert!(problems(&stale, &sdr).is_empty());
    let mut join = job("x265", Vmaf, 95.0);
    join.scene = Some(crate::scene::SceneJob::Join(Default::default()));
    assert_eq!(problems(&join, &sdr)[0].0, "video.rate.mode");
}

/// ไม่ได้เลือกวิธีตั้งคะแนน ไฟล์อ่านไม่ได้ ได้เหตุผลคนละแบบ
#[test]
fn a_hunt_that_cannot_start_says_why() {
    let bench = Bench::new();
    let src = film(bench.dir.path(), "a.mkv", 1);
    let mut plain = kit::job(&src, bench.dir.path(), "x264", "mkv");
    // เคยตั้งคะแนนไว้แล้วกลับมาใช้ crf
    plain.spec.video.rate.score = Some(ScoreAim::default());
    let refused = bench.hunt(&plain).unwrap_err();
    assert_eq!(
        (refused.kind.as_str(), refused.detail[0].as_str()),
        ("settings", "ยังไม่ได้เลือกวิธีตั้งคะแนน")
    );
    let broken = bench.dir.path().join("เสีย.mkv");
    std::fs::write(&broken, "ไม่ใช่หนัง").unwrap();
    let job = aimed(&broken, bench.dir.path(), "x264", ScoreKind::Vmaf, 95.0);
    assert_eq!(bench.hunt(&job).unwrap_err().kind, "badsource");
}

/// 84.96 ต้องไม่อ่านว่า 85.0 ต่ำกว่า 85 · ชื่อเลขคุณภาพเป็นของตัวเข้ารหัสนั้น
#[test]
fn a_near_miss_never_reads_as_reached() {
    let aim = ScoreAim::default();
    for (encoder, got, want) in [
        ("x265", 82.44, "82.4 ที่ crf 0"),
        ("x265", 84.96, "84.96 ที่ crf 0"),
        ("hevc_nvenc", 84.9996, "84.9996 ที่ cq 0"),
    ] {
        let best = CrfRound {
            round: 1,
            crf: 0.0,
            got,
            mean: got,
            low1: got,
        };
        let text = short_of(codecs::find(encoder).unwrap(), aim, &best);
        assert!(
            text.contains(want) && text.ends_with("ต่ำกว่า 85 ที่ตั้งไว้"),
            "{text}"
        );
    }
}

/// รูปคำตอบตรงกับสัญญา
#[test]
fn the_answer_has_the_agreed_shape() {
    let round = CrfRound {
        round: 1,
        crf: 24.3,
        got: 85.21,
        mean: 85.21,
        low1: 79.4,
    };
    let found = CrfFound {
        kind: ScoreKind::Ssimulacra2,
        target: 85.0,
        crf: Some(24.3),
        got: 85.21,
        mean: 85.21,
        low1: 79.4,
        rounds: vec![round],
        scenes: vec![Span { from: 4.0, to: 6.0 }],
        estimate: None,
        notes: vec![],
        why: String::new(),
    };
    let json = serde_json::to_value(&found).unwrap();
    let want = serde_json::json!({
        "kind": "ssimulacra2", "target": 85.0, "crf": 24.3, "got": 85.21, "mean": 85.21, "low1": 79.4,
        "rounds": [{ "round": 1, "crf": 24.3, "got": 85.21, "mean": 85.21, "low1": 79.4 }],
        "scenes": [{ "from": 4.0, "to": 6.0 }], "estimate": null, "notes": [], "why": ""
    });
    assert_eq!(json, want);
    assert_eq!(serde_json::from_value::<CrfFound>(json).unwrap(), found);
    let aimed = serde_json::to_value(found.aimed()).unwrap();
    assert_eq!(
        aimed,
        serde_json::json!({ "kind": "ssimulacra2", "target": 85.0, "crf": 24.3, "got": 85.21, "mean": 85.21, "low1": 79.4 })
    );
}
