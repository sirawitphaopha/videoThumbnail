use super::super::super::spec::{EncodeSpec, Rate, VideoSpec, Zone};
use super::super::super::testkit::paper;
use super::super::super::timing::Rational;
use super::super::testkit::paper_exe;
use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;

fn job(codec: &str, change: impl Fn(&mut EncodeJob)) -> EncodeJob {
    let dir = TempDir::new("venc-exe-line");
    let mut job = EncodeJob {
        spec: EncodeSpec {
            video: VideoSpec {
                encoder: codec.into(),
                exe: paper_exe(&dir, codec).id,
                rate: Rate {
                    crf: 30.0,
                    ..Rate::default()
                },
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    };
    change(&mut job);
    job
}

fn line(job: &EncodeJob, src: &SourceInfo, pass: Pass, kbps: u32) -> String {
    let v = VideoJob::new(job, src).unwrap();
    let e = v.engine.as_ref().unwrap();
    v.exe_line(e, pass, kbps, "a.raw").words().join(" ")
}

fn simple(codec: &str, change: impl Fn(&mut EncodeJob)) -> String {
    line(&job(codec, change), &paper(), Pass::Single, 0)
}

/// 🔴 คำสั่งสั้นสุดของทุกตัว ทุกคำในนี้ขาดแล้วพังเงียบ
/// x264 ไม่บอก --output-csp ลดภาพทุกแบบเหลือ 4:2:0 · aomenc ไม่บอก --passes=1 ได้ไฟล์เปล่าแต่จบเหมือนสำเร็จ
#[test]
fn the_shortest_order_has_everything_it_needs() {
    for (codec, want) in [
        (
            "x264",
            "--demuxer y4m --output-depth 8 --output-csp i420 --crf 30 -o a.raw -",
        ),
        ("x265", "--y4m --input - --output-depth 8 --crf 30 -o a.raw"),
        ("svt-av1", "-i stdin --input-depth 8 --crf 30 -b a.raw"),
        (
            "aom",
            "--ivf --disable-warning-prompt --bit-depth=8 --end-usage=q --cq-level=30 --passes=1 -o a.raw -",
        ),
        ("rav1e", "-y --quantizer 30 -o a.raw -"),
    ] {
        assert_eq!(simple(codec, |_| {}), want);
    }
}

#[test]
fn bits_and_color_kind_follow_the_picture() {
    let mut src = paper();
    src.video.bits = 10;
    src.video.chroma = "444".into();
    src.video.pix_fmt = "yuv444p10le".into();
    let x264 = line(&job("x264", |_| {}), &src, Pass::Single, 0);
    assert!(
        x264.contains("--output-depth 10 --output-csp i444"),
        "{x264}"
    );
    let aom = line(&job("aom", |_| {}), &src, Pass::Single, 0);
    assert!(aom.contains("--bit-depth=10"), "{aom}");
}

/// วิธีคุมคุณภาพทุกแบบ ชื่อเดียวกันบนจอ คนละคำในคำสั่ง
#[test]
fn every_rate_mode_is_translated() {
    let rate = |mode: &'static str, max: u32, buf: u32| {
        move |j: &mut EncodeJob| {
            j.spec.video.rate = Rate {
                mode: mode.into(),
                crf: 30.0,
                max_kbps: max,
                buf_kbps: buf,
                ..Rate::default()
            };
        }
    };
    let at = |codec, change: &dyn Fn(&mut EncodeJob)| {
        line(&job(codec, change), &paper(), Pass::Single, 2000)
    };
    for (codec, mode, max, buf, want) in [
        ("x264", "lossless", 0, 0, "--qp 0"),
        ("x265", "lossless", 0, 0, "--lossless"),
        ("svt-av1", "lossless", 0, 0, "--lossless 1"),
        ("x265", "bitrate", 0, 0, "--bitrate 2000"),
        ("svt-av1", "bitrate", 0, 0, "--rc 1 --tbr 2000"),
        (
            "aom",
            "bitrate",
            0,
            0,
            "--end-usage=vbr --target-bitrate=2000",
        ),
        ("rav1e", "bitrate", 0, 0, "--bitrate 2000"),
        (
            "x265",
            "crf",
            4000,
            0,
            "--crf 30 --vbv-maxrate 4000 --vbv-bufsize 4000",
        ),
        (
            "x264",
            "bitrate",
            4000,
            8000,
            "--bitrate 2000 --vbv-maxrate 4000 --vbv-bufsize 8000",
        ),
        ("svt-av1", "crf", 4000, 0, "--crf 30 --mbr 4000"),
        (
            "aom",
            "crf",
            4000,
            0,
            "--end-usage=cq --cq-level=30 --target-bitrate=4000",
        ),
        (
            "aom",
            "bitrate",
            4000,
            8000,
            "--end-usage=vbr --target-bitrate=2000 --maxsection-pct=200 --buf-sz=4000",
        ),
    ] {
        let got = at(codec, &rate(mode, max, buf));
        assert!(got.contains(want), "{codec} {mode} อยากได้ {want} ได้ {got}");
    }
}

/// สองรอบใช้ไฟล์สถิติชื่อเดียวกัน รอบแรกไม่เขียนภาพ
#[test]
fn passes_share_one_stats_file() {
    let at = |codec, n| line(&job(codec, |_| {}), &paper(), Pass::Of(n), 0);
    assert!(at("x265", 1).ends_with("--pass 1 --stats partial-pass -o NUL"));
    assert!(at("x265", 3).ends_with("--pass 3 --stats partial-pass -o NUL"));
    assert!(at("x265", 2).ends_with("--pass 2 --stats partial-pass -o a.raw"));
    assert!(at("svt-av1", 1).ends_with("--pass 1 --stats partial-pass -b NUL"));
    let aom = at("aom", 2);
    assert!(
        aom.ends_with("--passes=2 --pass=2 --fpf=partial-pass -o a.raw -"),
        "{aom}"
    );
    assert!(!aom.contains("--passes=1"), "{aom}");
}

/// ทุกคำที่มาจากช่องบนจอรู้ชื่อช่อง กดแล้วไปถูกที่ · ต่อกันแล้วเป็นคำสั่งเดียวกัน
#[test]
fn words_remember_their_fields() {
    let j = job("x265", |j| {
        let v = &mut j.spec.video;
        v.bits = 10;
        v.params.insert("sao".into(), "0".into());
        v.params.insert("qpfile".into(), "D:/จุด.txt".into());
        v.extra = "--bframes 8".into();
        j.zones = vec![Zone {
            from: 0.0,
            to: 2.0,
            mode: "bitrate".into(),
            value: 2.0,
        }];
    });
    let src = paper();
    let v = VideoJob::new(&j, &src).unwrap();
    let made = v.exe_line(v.engine.as_ref().unwrap(), Pass::Single, 0, "a.hevc");
    let pieces = made.pieces("x265");
    let of = |field: &str| {
        let hit = pieces.iter().find(|p| p.field == field);
        hit.map_or("", |p| p.text.as_str())
    };
    assert_eq!(of("bits"), "--output-depth 10");
    assert_eq!(of("crf"), "--crf 30");
    assert_eq!(of("sao"), "--no-sao");
    assert_eq!(of("qpfile"), "--qpfile D:/จุด.txt");
    assert_eq!(of("zones"), "--zones \"0,47,b=2\"");
    assert_eq!(of("extra"), "--bframes 8");
}

/// บทไม่ไปกับท่อ เฟรมหลักตรงต้นบทต้องบอกเป็นเลขเฟรม · 23.976 เฟรม บทที่ 60 วินาทีคือเฟรม 1439
#[test]
fn chapter_starts_become_frame_numbers() {
    let mut src = paper();
    src.chapter_starts = vec![0.0, 60.0, 1000.0 / 24.0];
    src.video.rate = Rational {
        num: 24_000,
        den: 1001,
    };
    (src.video.fps, src.video.avg_fps) = (24_000.0 / 1001.0, 24_000.0 / 1001.0);
    let on = |j: &mut EncodeJob| j.spec.video.keys_at_chapters = true;
    let j = job("x265", on);
    let v = VideoJob::new(&j, &src).unwrap();
    assert_eq!(v.key_frames(), Some(vec![1439, 999]));
    assert_eq!(key_file(&[1439, 999]), "1439 I\n999 I\n");
    assert!(line(&j, &src, Pass::Single, 0).contains("--qpfile partial-keys.txt"));
    let svt = job("svt-av1", |j| {
        on(j);
        let typed = ("force-key-frames".into(), "5.0, 61.5s".into());
        j.spec.video.params.extend([typed]);
    });
    let got = line(&svt, &src, Pass::Single, 0);
    assert!(
        got.contains("--force-key-frames 1439f,999f,5.0s,61.5s"),
        "{got}"
    );
    assert_eq!(got.matches("--force-key-frames").count(), 1, "{got}");
    src.video.vfr = true;
    let v = VideoJob::new(&j, &src).unwrap();
    assert_eq!(v.key_frames(), None, "เฟรมเรตไม่คงที่ นับล่วงหน้าไม่ได้");
}
