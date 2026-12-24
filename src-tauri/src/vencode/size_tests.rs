use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::vencode::testkit::*;

fn sized(mb: f64) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.container = "mp4".into();
    j.spec.video.rate.mode = "size".into();
    j.spec.video.rate.size_mb = mb;
    j
}

/// 100 วินาที 50 MB เสียง 448 kbps เหลือให้ภาพราว 3.49 Mbps
#[test]
fn bitrate_leaves_room_for_everything_else() {
    let src = paper();
    let t = tracks::resolve(
        &sized(50.0),
        &src,
        crate::vencode::containers::find("mp4").unwrap(),
    );
    let other = known_bytes(&src, &t, None);
    assert_eq!(other, 5_600_000);
    let kbps = video_kbps(&sized(50.0), &src, other).unwrap();
    assert!((3_470..3_500).contains(&kbps), "{kbps}");
    let total = f64::from(kbps) * 125.0 * 100.0 + other as f64;
    assert!(total < 50e6 && total > 48.5e6, "{total}");
    let ts = EncodeJob {
        spec: crate::vencode::spec::EncodeSpec {
            container: "ts".into(),
            ..sized(50.0).spec
        },
        ..sized(50.0)
    };
    assert!(
        video_kbps(&ts, &src, other).unwrap() < kbps - 100,
        "TS มีหัวห่อเยอะกว่า"
    );
}

#[test]
fn an_impossible_size_says_what_would_work() {
    let e = video_kbps(&sized(5.0), &paper(), 5_600_000).unwrap_err();
    assert!(e.contains("5.6 MB") && e.contains("ไม่ต่ำกว่า 7 MB"), "{e}");
    let mut unknown = paper();
    unknown.duration = 0.0;
    assert!(
        video_kbps(&sized(50.0), &unknown, 0).is_err(),
        "ไม่รู้ความยาวต้องไม่หารศูนย์"
    );
}

#[test]
fn going_over_lowers_the_rate_in_proportion() {
    assert_eq!(
        over_by("mp4", 9_000_000, 2400, 900_000, 10_000_000, 700),
        None
    );
    let less = over_by("mp4", 10_000_000, 2400, 1_000_000, 10_000_000, 1000).unwrap();
    assert!((870..=885).contains(&less), "{less}");
    // เกินนิดเดียวก็ต้องลดอย่างน้อยสองในร้อย ไม่งั้นวนอยู่ที่เดิม
    let nudge = over_by("mp4", 9_100_000, 2400, 900_000, 10_000_000, 1000).unwrap();
    assert!(nudge <= 980, "{nudge}");
    assert!(over_by("ts", 9_300_000, 2400, 0, 10_000_000, 700).is_none());
    assert!(
        over_by("ts", 9_700_000, 2400, 0, 10_000_000, 700).is_some(),
        "หัวห่อของ TS ต้องนับ"
    );
}

#[test]
fn ffmpeg_summary_is_added_up() {
    let line = "[out#0/null @ 0000] [info] video:0KiB audio:60KiB subtitle:1KiB other streams:0KiB global headers:0KiB muxing overhead: unknown";
    let n = streams_total(line);
    assert!((61 * 1024..=66 * 1024).contains(&n), "{n}");
}

#[test]
fn tried_spots_stay_inside_the_movie() {
    assert_eq!(windows(3.0, 12.0), [[3.0, 15.0]], "เรื่องสั้นลองทั้งเรื่อง");
    let w = windows(0.0, 6000.0);
    assert_eq!(w.len(), 8);
    assert_eq!((w[0], w[7]), ([373.75, 376.25], [5623.75, 5626.25]));
    assert!(
        windows(0.0, 20.5)
            .iter()
            .all(|s| s[0] >= 0.0 && s[1] <= 20.5)
    );
}

/// ช่วงที่บอกครอบของจริง แม้เรื่องมีช่วงยากกระจุกอยู่ · ไบต์ของหนังเทสหนึ่งนาทีที่ crf 28 ทีละ 2.5 วินาที
/// ลองสี่ช่วงแบบเดิมคาดได้ครึ่งเดียวของจริง และของจริงหลุดช่วงที่บอก (BUGS ข้อ 1162)
#[test]
fn a_hard_stretch_stays_inside_the_range() {
    let real = [
        92.0, 74.0, 72.0, 72.0, 2349.0, 2166.0, 2273.0, 2600.0, 52.0, 43.0, 47.0, 72.0, 655.0,
        374.0, 359.0, 330.0, 525.0, 17.0, 20.0, 17.0, 63.0, 59.0, 401.0, 127.0,
    ];
    let truth = real.iter().sum::<f64>() / 60.0;
    let rates: Vec<f64> = windows(0.0, 60.0)
        .iter()
        .map(|spot| real[(spot[0] / 2.5).round() as usize] / 2.5)
        .collect();
    let mean = rates.iter().sum::<f64>() / rates.len() as f64;
    assert!(
        (mean - truth).abs() < margin(&rates, mean),
        "{mean} {truth}"
    );
    assert_eq!(margin(&[5.0; 8], 5.0), 0.0, "ทุกช่วงเท่ากัน ไม่ต้องเผื่อ");
    assert_eq!(margin(&[100.0], 100.0), 2.0);
}

/// ลองกับไฟล์จริง คาดไว้ต้องใกล้ของที่ได้ และไม่เหลือไฟล์ลอง
#[test]
fn the_estimate_is_close_to_the_real_file() {
    let dir = TempDir::new("venc-est");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    let work = TempDir::new("venc-est-work");
    for (encoder, mode) in [("x264", "crf"), ("ffv1", "lossless")] {
        let mut j = job(&src, dir.path(), encoder, "mkv");
        j.spec.video.rate.mode = mode.into();
        let e = estimate(
            &j,
            &Ctx {
                tools: &tools(),
                work: work.path(),
                user_encoders: work.path(),
                priority: "normal",
                expect: None,
                stop: &|| false,
                emit: &|_| {},
            },
        )
        .unwrap_or_else(|p| panic!("{p:?}"));
        let (r, _) = made(&j);
        let ratio = e.bytes as f64 / r.size as f64;
        assert!(
            (0.8..1.25).contains(&ratio),
            "{encoder} คาด {} ได้ {}",
            e.bytes,
            r.size
        );
        assert!(
            e.low <= e.bytes && e.bytes <= e.high && e.fps > 1.0 && e.seconds > 0.0,
            "{e:?}"
        );
        assert_eq!(listing(work.path()), Vec::<String>::new());
    }
}

/// มีไฟล์ภาพพักกับไฟล์ที่รวมแล้วพร้อมกัน ต้องเผื่อที่สองเท่า วิดีโอล้วนไฟล์เดียว
#[test]
fn space_covers_both_copies() {
    let src = paper();
    let need = |container: &str, encoder: &str, mode: &str| {
        let mut j = sized(100.0);
        j.spec.container = container.into();
        j.spec.video.encoder = encoder.into();
        j.spec.video.rate.mode = mode.into();
        j.spec.audio.mode = "none".into();
        let v = VideoJob::new(&j, &src).unwrap();
        need_bytes(&v, &j, &Tracks::default(), None)
    };
    let slack = 64 << 20;
    let known = |container: &str| {
        let mut j = sized(100.0);
        j.spec.container = container.into();
        let v = VideoJob::new(&j, &src).unwrap();
        need_bytes(&v, &j, &Tracks::default(), Some(30_000_000))
    };
    assert_eq!(known("mkv"), 60_000_000 + slack, "ลองจริงแล้วใช้ค่าที่ลอง ไม่เดา");
    assert_eq!(known("raw"), 30_000_000 + slack);
    assert_eq!(need("mp4", "x264", "size"), 200_000_000 + slack);
    assert_eq!(need("raw", "x264", "size"), 100_000_000 + slack);
    assert_eq!(need("mkv", "copy", "crf"), 2 * src.size + slack);
    assert!(
        need("mkv", "ffv1", "lossless") > 3 * need("mkv", "x264", "crf"),
        "lossless ต้องเผื่อเยอะกว่ามาก"
    );
    assert!(
        need("mkv", "x264", "crf") < 4 * src.size,
        "ไม่เผื่อจนเครื่องที่พอแล้วเริ่มไม่ได้"
    );
}
