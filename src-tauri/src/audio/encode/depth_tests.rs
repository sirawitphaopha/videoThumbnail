//! เทสความลึกบิตของงานแปลงแบบไม่เสียคุณภาพ (AUDIT 2026-12-12 ข้อ 51 52 · BUGS ข้อ 453.1 453.2) · ไม่ต้องใช้ตัวแปลงจริง ตรวจคำสั่งกับคำอธิบายที่ build สร้าง
use crate::audio::encode::{EncodeSpec, Plan, build, depth};

fn sp(codec: &str, enc: &str) -> EncodeSpec {
    EncodeSpec {
        codec: codec.into(),
        encoder: enc.into(),
        ..Default::default()
    }
}
fn ff(p: &Plan) -> String {
    p.steps[0].args.join(" ")
}

/// AUDIT ข้อ 51 · ต้นทาง 16 บิตที่ตั้ง Gain ความเร็ว ความดังมาตรฐาน อัตราสุ่ม ลดช่อง ส่ง 24 บิต ไม่บอกว่าครบทุกบิต
#[test]
fn src16_altered_goes_24() {
    let plain = build(&sp("flac", ""), "a.flac", 0, "o.flac", Some(2), Some(16))
        .unwrap_or_else(|e| panic!("{e}"));
    assert!(
        ff(&plain).contains("-c:a pcm_s16le") && plain.note.contains("ครบทุกบิต"),
        "ไม่แต่งเสียง ได้ 16 บิตครบทุกบิต {}",
        plain.note
    );
    let cases: Vec<(&str, EncodeSpec)> = vec![
        (
            "gain",
            EncodeSpec {
                gain: -3.0,
                ..sp("flac", "")
            },
        ),
        (
            "speed",
            EncodeSpec {
                speed: Some([25.0, 23.976]),
                ..sp("flac", "")
            },
        ),
        (
            "loudnorm",
            EncodeSpec {
                loudnorm: true,
                ..sp("flac", "")
            },
        ),
        (
            "rate",
            EncodeSpec {
                rate: Some(44100),
                src_rate: Some(48000),
                ..sp("flac", "")
            },
        ),
        (
            "downmix",
            EncodeSpec {
                channels: Some(2),
                ..sp("flac", "")
            },
        ),
    ];
    for (k, s) in cases {
        let p =
            build(&s, "a.flac", 0, "o.flac", Some(6), Some(16)).unwrap_or_else(|e| panic!("{e}"));
        assert!(ff(&p).contains("-c:a pcm_s24le"), "{k} ส่ง 24 บิต {}", ff(&p));
        assert!(!p.note.contains("ครบทุกบิต"), "{k} ห้ามบอกครบทุกบิต {}", p.note);
        assert!(p.note.contains("ส่ง 24 บิตเก็บส่วนที่แต่งไว้"), "{k} {}", p.note);
    }
    // ตั้ง 16 บิตเอง แต่งเสียงแล้ว ต้องใส่ dither
    let d = build(
        &EncodeSpec {
            gain: 2.0,
            bits: Some(16),
            ..sp("flac", "")
        },
        "a.flac",
        0,
        "o.flac",
        Some(2),
        Some(16),
    )
    .unwrap_or_else(|e| panic!("{e}"));
    assert!(
        ff(&d).contains("dither_method=triangular -c:a pcm_s16le"),
        "{}",
        ff(&d)
    );
    // อัตราสุ่มเท่าต้นทางไม่นับว่าแต่ง
    let same = build(
        &EncodeSpec {
            rate: Some(48000),
            src_rate: Some(48000),
            ..sp("flac", "")
        },
        "a.flac",
        0,
        "o.flac",
        Some(2),
        Some(16),
    )
    .unwrap_or_else(|e| panic!("{e}"));
    assert!(ff(&same).contains("-c:a pcm_s16le"), "{}", ff(&same));
    // ตัวแปลงอื่นแบบไม่เสียคุณภาพก็ใช้กติกาเดียว
    for c in ["alac", "wv", "ape", "tak"] {
        let p = build(
            &EncodeSpec {
                gain: 1.0,
                ..sp(c, "")
            },
            "a.flac",
            0,
            "o",
            Some(2),
            Some(16),
        )
        .unwrap_or_else(|e| panic!("{e}"));
        assert!(ff(&p).contains("-c:a pcm_s24le"), "{c} {}", ff(&p));
    }
    // ffmpeg ล้วน ไม่บังคับ s16
    let f = build(
        &EncodeSpec {
            gain: 1.0,
            ..sp("flac", "ffmpeg")
        },
        "a.flac",
        0,
        "o.flac",
        Some(2),
        Some(16),
    )
    .unwrap_or_else(|e| panic!("{e}"));
    assert!(!ff(&f).contains("-sample_fmt s16"), "{}", ff(&f));
}

/// AUDIT ข้อ 52 · ต้นทาง 32 บิต flac กับ wavpack ส่ง 32 บิต · float กับตัวอื่นบอกว่าลดเป็น 24
#[test]
fn src32_pass_or_say_cut() {
    for c in ["flac", "wv"] {
        let p =
            build(&sp(c, ""), "a.wav", 0, "o", Some(2), Some(32)).unwrap_or_else(|e| panic!("{e}"));
        assert!(ff(&p).contains("-c:a pcm_s32le"), "{c} {}", ff(&p));
        assert!(p.note.contains("32 บิต ครบทุกบิต"), "{c} {}", p.note);
        assert!(!depth::cuts_to_24(&sp(c, ""), Some(32)));
    }
    let fl = build(
        &EncodeSpec {
            src_float: true,
            ..sp("flac", "")
        },
        "a.wav",
        0,
        "o",
        Some(2),
        Some(32),
    )
    .unwrap_or_else(|e| panic!("{e}"));
    assert!(
        ff(&fl).contains("-c:a pcm_s24le")
            && fl.note.contains("ต้นทาง 32 บิต float")
            && fl.note.contains("ลดเป็น 24 บิต")
            && !fl.note.contains("flac ครบทุกบิต"),
        "{} {}",
        ff(&fl),
        fl.note
    );
    for c in ["alac", "ape", "tak"] {
        let p =
            build(&sp(c, ""), "a.wav", 0, "o", Some(2), Some(32)).unwrap_or_else(|e| panic!("{e}"));
        assert!(p.note.contains("ลดเป็น 24 บิต"), "{c} {}", p.note);
        assert!(depth::cuts_to_24(&sp(c, ""), Some(32)), "{c}");
    }
    // FLAC ของ ffmpeg เก็บ 24 · WavPack ของ ffmpeg เก็บตามต้นทาง
    assert!(
        build(&sp("flac", "ffmpeg"), "a.wav", 0, "o", Some(2), Some(32))
            .unwrap_or_else(|e| panic!("{e}"))
            .note
            .contains("ลดเป็น 24 บิต")
    );
    assert!(!depth::cuts_to_24(&sp("wv", "ffmpeg"), Some(32)));
    // 24 บิตไม่มีอะไรต้องบอก
    let p = build(&sp("flac", ""), "a.flac", 0, "o", Some(2), Some(24))
        .unwrap_or_else(|e| panic!("{e}"));
    assert!(
        ff(&p).contains("-c:a pcm_s24le") && p.note.ends_with("ครบทุกบิต"),
        "{}",
        p.note
    );
    // ตั้ง 16 บิตเองจากต้นทาง 32 ไม่นับว่าลดเป็น 24
    assert!(!depth::cuts_to_24(
        &EncodeSpec {
            bits: Some(16),
            ..sp("flac", "")
        },
        Some(32)
    ));
}

/// แปลงจริงด้วยตัวเข้ารหัสของ ffmpeg · ต้นทาง 16 บิตที่เปลี่ยนอัตราสุ่ม ลดช่อง หรือปรับความดัง ได้ไฟล์ 24 บิตที่มีเนื้อครบจริงตามที่จอบอก
/// เดิมสองแบบแรกได้ไฟล์ 16 บิต ปัดทิ้งโดยไม่มี dither (BUGS ข้อ 1532)
#[test]
fn ffmpeg_keeps_the_bits_the_screen_says() {
    use crate::app::testkit::{TempDir, tools};
    use crate::app::tools::run_tool;
    use crate::scene::testkit::{ffmpeg, probe};
    let dir = TempDir::new("encode-bits");
    let src = dir.path().join("ต้น.flac");
    ffmpeg(
        // สองช่องคนละเสียง ช่องเหมือนกันรวมแล้วได้ค่า 16 บิตเดิม ไม่มีเศษให้เก็บ
        "-f lavfi -i aevalsrc=0.3*sin(6264*t)|0.2*sin(9418*t):s=48000:d=1 -c:a flac -sample_fmt s16",
        &src,
    );
    let make = |codec: &str, ext: &str, how: &str| {
        let mut s = sp(codec, "ffmpeg");
        s.src_rate = Some(48000);
        match how {
            "อัตราสุ่ม" => s.rate = Some(44100),
            "ลดช่อง" => s.channels = Some(1),
            "ความดัง" => s.gain = -3.0,
            _ => {}
        }
        let out = dir.path().join(format!("{codec}-{how}.{ext}"));
        let (from, to) = (src.to_string_lossy(), out.to_string_lossy());
        let plan = build(&s, &from, 0, &to, Some(2), Some(16)).unwrap();
        let ran = run_tool(&tools(), "ffmpeg", &plan.steps[0].args).unwrap();
        assert!(ran.status.success(), "{codec} {how} {}", plan.text);
        (out, plan.note)
    };
    let bits = |file: &std::path::Path| {
        let told = probe(file, "stream=bits_per_raw_sample");
        told.trim().replace("bits_per_raw_sample=", "")
    };
    for (codec, ext) in [("flac", "flac"), ("alac", "m4a"), ("wv", "wv")] {
        let (plain, _) = make(codec, ext, "เฉย");
        assert_eq!(bits(&plain), "16", "{codec}");
        for how in ["อัตราสุ่ม", "ลดช่อง", "ความดัง"] {
            let (out, note) = make(codec, ext, how);
            assert!(note.contains("ส่ง 24 บิต"), "{codec} {how} {note}");
            assert_eq!(bits(&out), "24", "{codec} {how}");
            let raw = dir.path().join("raw.pcm");
            ffmpeg(&format!("-i {} -f s24le", out.display()), &raw);
            let raw = std::fs::read(&raw).unwrap();
            let fine = raw.as_chunks::<3>().0.iter().filter(|s| s[0] != 0).count();
            assert!(fine * 3 > raw.len() / 3, "{codec} {how} แปดบิตล่างว่าง");
        }
    }
}
