use crate::vencode::devices;
use crate::vencode::problems::problems;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::paper;
use crate::vencode::{codecs, containers};

fn job(device: &str, encoder: &str, container: &str) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.container = container.into();
    let v = &mut j.spec.video;
    (v.device, v.encoder) = (device.into(), encoder.into());
    v.rate.crf = codecs::find(encoder).unwrap().crf.default;
    j
}

fn about(j: &EncodeJob, s: &SourceInfo) -> Vec<String> {
    let mut all = problems(j, s);
    all.retain(|p| p.field == "device");
    assert!(all.iter().all(|p| !p.block), "เตือนอย่างเดียว {all:?}");
    all.into_iter().map(|p| p.text).collect()
}

fn uhd(fps: f64) -> SourceInfo {
    let mut s = paper();
    let v = &mut s.video;
    (v.width, v.height) = (3840, 2160);
    (v.fps, v.avg_fps, v.peak_fps) = (fps, fps, fps);
    v.rate = crate::vencode::timing::Rational::near(fps);
    s
}

fn hdr(kind: &str) -> SourceInfo {
    let mut s = uhd(24.0);
    let v = &mut s.video;
    v.bits = 10;
    v.pix_fmt = "yuv420p10le".into();
    v.transfer = if kind == "hlg" {
        "arib-std-b67"
    } else {
        "smpte2084"
    }
    .into();
    v.hdr = kind.into();
    s
}

#[test]
fn every_device_is_readable_and_points_at_known_things() {
    assert_eq!(devices::all().len(), 13);
    for d in devices::all() {
        assert!(!d.codecs.is_empty(), "{}", d.id);
        for codec in d.codecs.keys() {
            assert!(codecs::making(codec).is_some(), "{} {codec}", d.id);
        }
        for c in d.containers.iter().flatten() {
            assert!(containers::find(c).is_some(), "{} {c}", d.id);
        }
    }
}

#[test]
fn a_file_that_fits_has_nothing_to_say() {
    assert_eq!(about(&job("tv-1080p", "x264", "mkv"), &paper()), [""; 0]);
    assert_eq!(
        about(&job("samsung-uhd", "x265", "mkv"), &uhd(60.0)),
        [""; 0]
    );
    assert_eq!(
        about(&job("google-tv-streamer", "svt-av1", "webm"), &uhd(60.0)),
        [""; 0]
    );
    assert_eq!(
        about(&job("", "prores", "mov"), &paper()),
        [""; 0],
        "ไม่ได้เจาะจงเครื่อง"
    );
}

#[test]
fn kinds_and_boxes_the_device_cannot_open() {
    assert_eq!(
        about(&job("ps5", "x265", "mp4"), &paper()),
        ["PlayStation 5 เล่น H.265 ไม่ได้ เล่นได้ H.264"]
    );
    assert_eq!(about(&job("tv-1080p", "prores", "mov"), &paper()).len(), 1);
    assert_eq!(
        about(&job("apple-tv-4k", "x265", "mkv"), &paper()),
        ["Apple TV 4K รุ่น 3 ไม่เล่นไฟล์ MKV เล่นได้ MP4 MOV"]
    );
    // คัดลอกภาพดูจากชนิดของต้นฉบับ
    assert_eq!(about(&job("ps5", "copy", "mkv"), &paper()), [""; 0]);
    let mut s = paper();
    s.video.codec = "hevc".into();
    assert_eq!(about(&job("ps5", "copy", "mkv"), &s).len(), 1);
    let gone = about(&job("nosuch", "x264", "mkv"), &paper());
    assert!(gone[0].contains("ไม่รู้จักเครื่องเล่น nosuch"), "{gone:?}");
}

#[test]
fn numbers_over_the_limit_are_shown() {
    let mut j = job("tv-1080p", "x264", "mkv");
    j.spec.video.bits = 10;
    let tv = "ทีวีและกล่องเล่นไฟล์ Full HD";
    assert_eq!(
        about(&j, &paper()),
        [format!("{tv} รับไม่เกิน 8 บิต ไฟล์ใหม่ 10 บิต")]
    );
    let big = about(&job("tv-1080p", "x264", "mkv"), &uhd(60.0));
    assert!(
        big.contains(&format!("{tv} รับภาพไม่เกิน 1920 × 1080 ไฟล์ใหม่ 3840 × 2160")),
        "{big:?}"
    );
    assert!(
        big.contains(&format!(
            "{tv} รับภาพไม่เกิน 30 เฟรมต่อวินาที ไฟล์ใหม่ 60 เฟรมต่อวินาที"
        )),
        "{big:?}"
    );
    let mut s = paper();
    s.video.chroma = "444".into();
    s.video.pix_fmt = "yuv444p".into();
    let wide = about(&job("samsung-uhd", "x265", "mkv"), &s);
    assert_eq!(wide, ["ทีวี Samsung 4K รับสีแบบ 4:2:0 ไฟล์ใหม่ 4:4:4"]);
}

/// ผู้ผลิตไม่ได้บอก ห้ามเตือนว่าเกิน
#[test]
fn unknown_limits_stay_quiet() {
    let mut s = uhd(120.0);
    (s.video.width, s.video.height) = (7680, 4320);
    let mut j = job("iphone-15", "x265", "mp4");
    j.spec.video.rate.max_kbps = 400_000;
    assert_eq!(about(&j, &s), [""; 0]);
    assert_eq!(
        about(&job("google-tv", "x265", "mkv"), &hdr("hdr10")),
        [""; 0],
        "ไม่ได้บอกเรื่อง HDR"
    );
}

/// ไม่ได้ตั้ง level เองก็เกินได้ x264 veryslow ที่ 1080p ได้ระดับ 5.1
#[test]
fn levels_are_worked_out_not_just_read() {
    let tv = "ทีวีและกล่องเล่นไฟล์ Full HD";
    let mut j = job("tv-1080p", "x264", "mkv");
    let mut set = |name: &str, value: &str| {
        j.spec.video.params.insert(name.into(), value.into());
        about(&j, &paper())
    };
    assert_eq!(
        set("preset", "veryslow"),
        [format!(
            "{tv} รับ level ไม่เกิน 4.1 ซึ่งภาพ 1920 × 1080 ใช้เฟรมอ้างอิงได้ไม่เกิน 4 ตอนนี้ 16 ลด ref หรือตั้ง level"
        )]
    );
    assert_eq!(set("level", "4.1"), [""; 0], "ffmpeg ลดเฟรมอ้างอิงให้พอดี");
    assert_eq!(set("ref", "8").len(), 1, "ตั้งเองแล้ว ffmpeg ไม่ลดให้");
    set("ref", "4");
    assert_eq!(
        set("level", "5"),
        [format!("{tv} รับ level ไม่เกิน 4.1 ที่ตั้งไว้ 5")]
    );
    // ขนาดกับความเร็วเกินเอง
    let fast = about(&job("google-tv", "x265", "mkv"), &uhd(120.0));
    assert!(
        fast.iter()
            .any(|t| t.contains("รับ level ไม่เกิน 5.1 ภาพ 3840 × 2160 ที่ 120 เฟรมต่อวินาทีต้องใช้ 5.2")),
        "{fast:?}"
    );
    let old = about(&job("android-any", "x265", "mp4"), &paper());
    assert_eq!(
        old,
        ["Android ทุกเครื่อง รับ level ไม่เกิน 3 ภาพ 1920 × 1080 ที่ 24 เฟรมต่อวินาทีต้องใช้ 4"]
    );
}

/// PS5 รับ MKV แค่ 4.2 แต่ MP4 ถึง 5.2
#[test]
fn the_level_depends_on_the_box() {
    let s = uhd(24.0);
    assert_eq!(about(&job("ps5", "x264", "mp4"), &s), [""; 0]);
    let mkv = about(&job("ps5", "x264", "mkv"), &s);
    assert_eq!(
        mkv,
        ["PlayStation 5 รับ level ไม่เกิน 4.2 ภาพ 3840 × 2160 ที่ 24 เฟรมต่อวินาทีต้องใช้ 5.1"]
    );
}

#[test]
fn discs_have_rate_limits() {
    let mut j = job("bluray", "x264", "m2ts");
    let open = about(&j, &paper());
    assert_eq!(
        open,
        ["Blu-ray รับบิตเรตไม่เกิน 40,000 kbps ยังไม่ได้ตั้งเพดาน ฉากที่ภาพซับซ้อนอาจเกิน"]
    );
    (j.spec.video.rate.max_kbps, j.spec.video.rate.buf_kbps) = (40_000, 30_000);
    assert_eq!(about(&j, &paper()), [""; 0]);
    (j.spec.video.rate.max_kbps, j.spec.video.rate.buf_kbps) = (50_000, 0);
    j.spec.video.params.insert("bframes".into(), "8".into());
    assert_eq!(
        about(&j, &paper()),
        [
            "Blu-ray รับ B-frame ติดกันไม่เกิน 3 เฟรม ไฟล์ใหม่ 8 เฟรม",
            "Blu-ray รับบิตเรตไม่เกิน 40,000 kbps ไฟล์ใหม่ 50,000 kbps",
            "Blu-ray รับบัฟเฟอร์ไม่เกิน 30,000 kbps ไฟล์ใหม่ 50,000 kbps",
        ]
    );
}

#[test]
fn hdr_the_device_cannot_show() {
    let j = job("chromecast-ultra", "x265", "mkv");
    assert_eq!(about(&j, &hdr("hdr10")), [""; 0]);
    assert_eq!(
        about(&j, &hdr("hlg")),
        ["Chromecast Ultra ไม่รับ HLG รับ HDR10 Dolby Vision"]
    );
    let mut tv = job("tv-1080p", "x264", "mkv");
    assert!(
        about(&tv, &hdr("hdr10"))
            .iter()
            .any(|t| t.contains("เล่นภาพ HDR ไม่ได้"))
    );
    tv.spec.video.hdr = "sdr".into();
    assert!(about(&tv, &hdr("hdr10")).iter().all(|t| !t.contains("HDR")));
}

/// Android รับรองแค่โปรไฟล์ Main ซึ่ง x264 ใช้ High ให้เองถ้าไม่บอก
#[test]
fn main_only_devices_are_told_about_high() {
    let mut j = job("android-any", "x264", "mp4");
    assert_eq!(
        about(&j, &paper()),
        ["Android ทุกเครื่อง รับโปรไฟล์ Main ไฟล์ใหม่จะเป็น High ตั้ง profile เป็น main"]
    );
    for (name, value) in [("profile", "main"), ("preset", "ultrafast")] {
        j.spec.video.params = [(name.to_string(), value.to_string())].into();
        assert_eq!(about(&j, &paper()), [""; 0], "{name}");
    }
}

/// ตั้งขนาดไฟล์ บิตเรตมาจากการคิด ไม่ใช่เลขที่ค้างในช่องบิตเรต (AUDIT encode ข้อ 60)
#[test]
fn a_size_is_checked_by_the_rate_it_needs() {
    let limit = devices::all()
        .iter()
        .find_map(|d| Some((d.id.clone(), d.codecs.get("h264")?.max_kbps?)));
    let (id, most) = limit.expect("ต้องมีเครื่องที่จำกัดบิตเรตของ H.264");
    let mut j = job(&id, "x264", "mkv");
    let rate = &mut j.spec.video.rate;
    rate.mode = "size".into();
    let over = |all: &[String]| {
        all.iter()
            .any(|t| t.contains("รับบิตเรตไม่เกิน") && t.contains("ไฟล์ใหม่"))
    };
    rate.size_mb = f64::from(most) * 125.0 * 100.0 * 1.5 / 1e6;
    assert!(over(&about(&j, &paper())), "{id} {most}");
    let rate = &mut j.spec.video.rate;
    (rate.size_mb, rate.kbps) = (f64::from(most) * 125.0 * 100.0 * 0.5 / 1e6, most * 2);
    assert!(!over(&about(&j, &paper())), "เลขที่ค้างจากโหมดบิตเรตไม่นับ");
}
