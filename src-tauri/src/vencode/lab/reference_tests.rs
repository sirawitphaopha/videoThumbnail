use std::path::Path;

use super::super::testkit::film;
use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::ctx;
use crate::vencode::picture::{Borders, Burn};
use crate::vencode::source;
use crate::vencode::spec::EncodeResult;

fn read(path: &Path) -> SourceInfo {
    source::read(&tools(), path).unwrap()
}

fn job(film: &Path) -> EncodeJob {
    EncodeJob {
        src: film.to_string_lossy().into(),
        ..EncodeJob::default()
    }
}

/// ข้อความตรงกับสิ่งที่ทำ ไม่ได้ทำอะไรไม่มีข้อความ
#[test]
fn notes_say_what_was_done() {
    let dir = TempDir::new("lab-ref");
    let path = film(dir.path(), "a.mkv", "640x360", 1);
    let src = read(&path);
    let mut job = job(&path);
    let told = |job: &EncodeJob| of_job(&VideoJob::new(job, &src).unwrap()).notes;
    assert!(told(&job).is_empty());
    job.spec.picture.short = 180;
    assert_eq!(told(&job), ["ย่อต้นฉบับจาก 640 × 360 เป็น 320 × 180"]);
    job.crop = Some(Borders {
        top: 40,
        bottom: 40,
        ..Borders::default()
    });
    job.spec.picture.short = 0;
    assert_eq!(told(&job), ["ตัดขอบต้นฉบับแบบเดียวกับตอนแปลง เหลือ 640 × 280"]);
    job.crop = None;
    job.spec.picture.filters.noise.kind = "hqdn3d".into();
    assert_eq!(told(&job).len(), 1);
    assert!(told(&job)[0].contains("ตัวกรองที่ตั้งไว้"));
}

/// ลองเก็บ 8 บิตจากต้นฉบับ 10 บิต ภาพที่เอามาเทียบต้องยังเป็น 10 บิต
#[test]
fn the_original_depth_is_kept() {
    let dir = TempDir::new("lab-ref-depth");
    let path = dir.path().join("ten.mkv");
    crate::scene::testkit::ffmpeg(
        "-f lavfi -i testsrc2=s=64x48:r=24:d=1 -pix_fmt yuv422p10le -c:v ffv1",
        &path,
    );
    let src = read(&path);
    let mut job = job(&path);
    job.spec.video.bits = 8;
    job.spec.video.chroma = "420".into();
    let v = VideoJob::new(&job, &src).unwrap();
    assert!(v.graph().ends_with("format=yuv420p"));
    let side = of_job(&v).side;
    assert!(
        side.deep && side.graph.ends_with("format=yuv422p10le"),
        "{}",
        side.graph
    );
}

/// แปลง HDR เป็นภาพธรรมดา ภาพที่เทียบเป็นภาพธรรมดาแล้ว · แก้ป้ายสีแล้วอ่านตามป้ายใหม่
#[test]
fn colours_are_those_after_the_graph() {
    let mut src = crate::vencode::testkit::paper();
    src.video.hdr = "hdr10".into();
    src.video.transfer = "smpte2084".into();
    src.video.matrix = "bt2020nc".into();
    src.video.bits = 10;
    let mut job = EncodeJob::default();
    let paint = |job: &EncodeJob| of_job(&VideoJob::new(job, &src).unwrap()).side.paint;
    assert!(paint(&job).light().is_hdr());
    job.spec.video.hdr = "sdr".into();
    let plain = paint(&job);
    assert!(!plain.light().is_hdr());
    assert_eq!(
        (plain.matrix.as_str(), plain.primaries.as_str()),
        ("bt709", "bt709")
    );
    job.spec.video.hdr = "keep".into();
    job.spec.video.color.matrix = "bt709".into();
    assert_eq!(paint(&job).matrix, "bt709");
}

/// ไฟล์ที่แปลงแล้ว ทำตามเฉพาะทรงภาพ ตัวกรองที่เปลี่ยนเนื้อภาพไม่ทำ แต่บอก
#[test]
fn a_made_film_is_compared_with_the_unfiltered_original() {
    let dir = TempDir::new("lab-ref-made");
    let path = film(dir.path(), "a.mkv", "640x360", 2);
    let src = read(&path);
    let (tools, work) = (tools(), TempDir::new("lab-ref-work"));
    let cx = ctx(&tools, work.path());
    let scratch = Scratch::new(work.path(), "t", work.path()).unwrap();
    let mut made = Encoded {
        src: src.path.clone(),
        cut: Some([0.5, 1.5]),
        result: EncodeResult::default(),
        ..Encoded::default()
    };
    made.spec.picture.short = 180;
    made.spec.picture.filters.noise.kind = "hqdn3d".into();
    made.spec.video.exe = "ตัวที่เอาออกไปแล้ว".into();
    made.burn = Some(Burn::File {
        path: "D:\\ไม่มีแล้ว.srt".into(),
    });
    let found = of_encoded(&made, &src, &cx, &scratch).unwrap().unwrap();
    assert!(!found.side.graph.contains("hqdn3d") && !found.side.graph.contains("subtitles"));
    assert_eq!(found.side.size.height, 180);
    assert!((found.from - 0.5).abs() < 0.03, "{}", found.from);
    assert!(
        found.notes.iter().any(|n| n.contains("นับรวมในคะแนน")),
        "{:?}",
        found.notes
    );
    made.spec.video.encoder = "copy".into();
    assert!(of_encoded(&made, &src, &cx, &scratch).unwrap().is_none());
}

/// แปลงจริงแล้ววัดทั้งไฟล์ ตัดขอบไม่เท่ากัน ย่อ ลดเฟรมเรต และตัดช่วง รู้เองทุกอย่างจากที่จดไว้
#[test]
fn a_made_film_is_scored_against_its_own_frames() {
    use crate::compare::score::ScoreKind;
    use crate::compare::score::testkit::{KINDS, score_made};
    let dir = TempDir::new("lab-ref-whole");
    let path = film(dir.path(), "ต้นฉบับ.mkv", "640x360", 4);
    let out = TempDir::new("lab-ref-out");
    let mut job = crate::vencode::testkit::job(&path, out.path(), "x264", "mkv");
    job.spec.video.rate.crf = 8.0;
    job.cut = Some([1.0, 3.0]);
    job.crop = Some(Borders {
        top: 10,
        bottom: 50,
        left: 6,
        right: 0,
    });
    job.spec.picture.short = 200;
    job.spec.picture.filters.fps.mode = "cfr".into();
    job.spec.picture.filters.fps.value = "12".into();
    let result = crate::vencode::testkit::run(&job).unwrap();
    let encodes = dir.path().join("encodes.json");
    let made = std::path::PathBuf::from(&result.path);
    let entry = Encoded {
        id: "1".into(),
        src: job.src.clone(),
        path: result.path.clone(),
        spec: job.spec.clone(),
        cut: job.cut,
        crop: job.crop,
        result,
        ..Encoded::default()
    };
    crate::vencode::history::change(&encodes, |all| all.push(entry)).unwrap();
    for kind in KINDS {
        let run = score_made(kind, (&path, &made), None, &encodes);
        let (mean, frames) = (run.score.mean.unwrap(), run.score.frames);
        let good = match kind {
            ScoreKind::Butteraugli => mean < 2.0,
            ScoreKind::Xpsnr => mean > 40.0,
            _ => mean > 85.0,
        };
        assert!(good, "{} {mean}", kind.title());
        assert!((23..=24).contains(&frames), "{} {frames}", kind.title());
        assert!(
            run.points.iter().all(|p| (0.99..3.0).contains(&p[0])),
            "{:?}",
            run.points
        );
        let notes = run.score.notes.join(" ");
        for part in ["ตัดขอบต้นฉบับ", "ย่อต้นฉบับจาก 634 × 300", "จัดเฟรมของต้นฉบับ"]
        {
            assert!(notes.contains(part), "{notes}");
        }
    }
    // ผู้ใช้เลื่อนระยะเอง ใช้ของผู้ใช้ ไม่ใช่ที่จดไว้
    let kind = ScoreKind::Ssimulacra2;
    let moved = score_made(kind, (&path, &made), Some(1.5), &encodes).score;
    let known = score_made(kind, (&path, &made), Some(1.0), &encodes).score;
    assert!(
        moved.mean.unwrap() < known.mean.unwrap() - 25.0,
        "{moved:?}"
    );
}
