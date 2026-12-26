use super::*;
use crate::vencode::testkit::paper;
use crate::vencode::tracks;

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

/// หัวไฟล์ไม่จดบิตเรตของเสียง เดาตามชนิด ไม่ใช่ 192 kbps ทุกแบบ (AUDIT encode ข้อ 32)
#[test]
fn copied_sound_without_a_bitrate_is_guessed_by_its_kind() {
    let track = |codec: &str, profile: &str, channels: u32, bits: Option<u32>| AudioTrack {
        codec: codec.into(),
        profile: profile.into(),
        channels,
        bits,
        rate: 48_000,
        ..AudioTrack::default()
    };
    let kbps = |a: AudioTrack| (copied_rate(&a) / 1000.0).round() as u32;
    assert_eq!(kbps(track("truehd", "", 6, Some(24))), 4147);
    assert_eq!(kbps(track("flac", "", 2, Some(16))), 922);
    assert_eq!(kbps(track("dts", "DTS-HD MA", 6, Some(24))), 4147);
    assert_eq!(kbps(track("dts", "DTS", 6, None)), 1509);
    assert_eq!(kbps(track("ac3", "", 6, None)), 640);
    assert_eq!(kbps(track("aac", "LC", 2, None)), 192);
    assert_eq!(kbps(track("pcm_s16le", "", 2, Some(16))), 1536);
    // จดไว้ใช้ที่จด
    let mut told = track("truehd", "", 8, Some(24));
    told.bitrate = Some(3_000_000);
    assert_eq!(kbps(told), 3000);
}
