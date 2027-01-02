//! เทสของ convert.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::run::{drop_old_gain, forget_gain, louder};
use super::*;
use serde_json::json;

#[test]
fn tags_from_id3_flac_and_ogg_names() {
    let id3 = json!({"title": "ฝนแรก", "artist": "วง", "album_artist": "รวม", "track": "3/10", "TXXX": "x", "REPLAYGAIN_TRACK_GAIN": "-6.80 dB", "encoder": "Lavf"});
    let t = canon_tags(&id3);
    assert_eq!(
        t.iter().map(|x| x.key.as_str()).collect::<Vec<_>>(),
        [
            "title",
            "artist",
            "album_artist",
            "track",
            "replaygain_track_gain",
            "TXXX"
        ]
    );
    let more = json!({"TITLE": "A", "LYRICS": "ลา ลา", "ISRC": "TH-A01", "MUSICBRAINZ_TRACKID": "9f",
        "major_brand": "M4A ", "BPS-eng": "9", "_STATISTICS_TAGS": "BPS", "DURATION": "1"});
    let keys: Vec<String> = canon_tags(&more).into_iter().map(|t| t.key).collect();
    assert_eq!(keys, ["title", "ISRC", "LYRICS", "MUSICBRAINZ_TRACKID"]);
    let vorbis = json!({"TITLE": "A", "ALBUMARTIST": "B", "TRACKNUMBER": "2", "DATE": "2025", "DESCRIPTION": "c"});
    let t = canon_tags(&vorbis);
    assert_eq!(
        t,
        vec![
            Tag {
                key: "title".into(),
                value: "A".into()
            },
            Tag {
                key: "album_artist".into(),
                value: "B".into()
            },
            Tag {
                key: "date".into(),
                value: "2025".into()
            },
            Tag {
                key: "track".into(),
                value: "2".into()
            },
            Tag {
                key: "comment".into(),
                value: "c".into()
            },
        ]
    );
    assert_eq!(ape_key("date"), "Year");
    assert_eq!(ape_key("replaygain_album_gain"), "REPLAYGAIN_ALBUM_GAIN");
    assert_eq!(vorbis_key("track"), "TRACKNUMBER");
}

#[test]
fn remux_keeps_audio_and_copies_tags_and_cover() {
    let f = AudioFile {
        path: "a.flac".into(),
        name: "a.flac".into(),
        size: 1,
        duration: 1.0,
        audio_only: true,
        stream: 0,
        codec: "flac".into(),
        profile: String::new(),
        layout: "2.0".into(),
        channels: 2,
        rate: 48000,
        bits: Some(24),
        float: false,
        late: 0.0,
        bitrate: None,
        tags: vec![],
        tags_in_stream: false,
        cover: Some(CoverInfo {
            codec: "mjpeg".into(),
            width: 10,
            height: 10,
            stream: 1,
        }),
        track: 0,
        tracks: 1,
    };
    let a = remux_args("enc.mp3", "a.flac", "out.mp3", "mp3", &f, true).join(" ");
    assert!(
        a.contains("-map 0:a:0 -map 1:1 -c copy -map_metadata 1 -disposition:v:0 attached_pic"),
        "{a}"
    );
    assert!(a.ends_with("-id3v2_version 3 -n out.mp3"), "{a}");
    let mut g = f.clone();
    g.tags_in_stream = true;
    assert!(
        remux_args("e", "s", "o", "flac", &g, false)
            .join(" ")
            .contains("-map_metadata 1:s:0 -n o")
    );
}

fn tools() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tools")
}
fn av(name: &str) -> Option<PathBuf> {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("เสียงซับ")
        .join(name);
    match dunce::canonicalize(&p) {
        Ok(p) => Some(p),
        Err(_) if std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref() == Ok("1") => None,
        Err(e) => panic!(
            "ไม่มีไฟล์ทดสอบ {} ({e}) · รัน node scripts/make-test-media.mjs ก่อน",
            p.display()
        ),
    }
}

/// FLAC ทดสอบมีแท็กกับปก (make-test-media) · แปลงเป็น Monkey's Audio ผ่าน DLL จริง แท็กกับปกติดไป
#[test]
fn flac_to_ape_with_tags_and_cover_real() {
    let Some(src) = av("เพลงทดสอบ 96k.flac") else {
        return;
    };
    let f = probe(&tools(), &src).unwrap();
    assert!(
        !f.tags.is_empty() && f.cover.is_some(),
        "ไฟล์ทดสอบต้องมีแท็กกับปก {:?}",
        f.tags
    );
    let dir =
        std::env::temp_dir().join(format!("ms-conv-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("ape.ape");
    let spec = EncodeSpec {
        codec: "ape".into(),
        p: json!({"level": "High"}).as_object().cloned().unwrap(),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    assert_eq!(plan.steps[1].tool, "MACDll64");
    assert!(plan.steps[1].args.contains(&"3000".to_string()));
    let mut last = 0.0;
    let r = encode::run(&|_| tools(), &plan, Some(f.duration), &|| false, &mut |p| {
        last = p
    })
    .unwrap();
    assert!(matches!(r, encode::Done::Ok), "แปลงสำเร็จ");
    assert_eq!(last, 100.0);
    let cover = cover_bytes(&tools(), &src, f.cover.as_ref().unwrap().stream).unwrap();
    let mut items: Vec<crate::audio::ape::ApeItem> = f
        .tags
        .iter()
        .map(|t| crate::audio::ape::ApeItem {
            key: ape_key(&t.key),
            value: t.value.as_bytes().to_vec(),
            binary: false,
        })
        .collect();
    let mut v = b"cover.jpg\0".to_vec();
    v.extend_from_slice(&cover);
    items.push(crate::audio::ape::ApeItem {
        key: "Cover Art (Front)".into(),
        value: v,
        binary: true,
    });
    crate::audio::ape::append_tag(&out, &items).unwrap();
    let g = probe(&tools(), &out).unwrap();
    assert_eq!(g.codec, "ape");
    assert_eq!(g.channels, f.channels);
    assert_eq!(g.rate, f.rate);
    assert!(
        (g.duration - f.duration).abs() < 0.1,
        "ยาว {} เทียบ {}",
        g.duration,
        f.duration
    );
    assert_eq!(
        g.tags
            .iter()
            .find(|t| t.key == "title")
            .map(|t| t.value.clone()),
        f.tags
            .iter()
            .find(|t| t.key == "title")
            .map(|t| t.value.clone()),
        "ชื่อเพลงภาษาไทยติดไป"
    );
    assert!(g.cover.is_some(), "รูปปกติดไป");
    // ถอดกลับได้เสียงตรงต้นฉบับทุกตัวอย่าง (เทียบ MD5 ของเสียงดิบ)
    let md5 = |p: &Path| {
        let o = crate::app::tools::run_tool(
            &tools(),
            "ffmpeg",
            [
                OsStr::new("-v"),
                OsStr::new("error"),
                OsStr::new("-i"),
                p.as_os_str(),
                OsStr::new("-map"),
                OsStr::new("0:a:0"),
                OsStr::new("-c:a"),
                OsStr::new("pcm_s24le"),
                OsStr::new("-f"),
                OsStr::new("md5"),
                OsStr::new("-"),
            ],
        )
        .unwrap();
        String::from_utf8_lossy(&o.stdout).trim().to_string()
    };
    assert_eq!(md5(&out), md5(&src), "ไม่เสียคุณภาพ");
    let _ = std::fs::remove_dir_all(&dir);
}

/// AUDIT 12 พ.ย. 2569 ข้อ 22 หนังดาวเหนือมีเสียงไทย AAC 1 ช่องเป็นแทร็กแรก เสียงอังกฤษ AC-3 5.1 เป็นแทร็กที่สอง
/// ขอแทร็กที่สองต้องได้สตรีม 2 และแปลงออกมาได้ 6 ช่อง · เดิมได้แทร็กแรกเสมอ · ขอแทร็กที่ไม่มีต้องบอกว่ามีกี่แทร็ก
#[test]
fn probe_and_convert_picked_audio_track() {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("test-media")
        .join("สร้าง")
        .join("หนัง")
        .join("ดาวเหนือ (2023).mkv");
    let Ok(src) = dunce::canonicalize(&p) else {
        assert_eq!(
            std::env::var("MOVIE_SHELF_SKIP_MEDIA").as_deref(),
            Ok("1"),
            "ไม่มีไฟล์ทดสอบ {} · รัน node scripts/make-test-media.mjs ก่อน",
            p.display()
        );
        return;
    };
    let a = probe(&tools(), &src).unwrap();
    assert_eq!(
        (a.track, a.tracks, a.stream, a.codec.as_str(), a.channels),
        (0, 2, 1, "aac", 1)
    );
    let b = probe_track(&tools(), &src, 1).unwrap();
    assert_eq!(
        (b.track, b.tracks, b.stream, b.codec.as_str(), b.channels),
        (1, 2, 2, "ac3", 6)
    );
    let e = probe_track(&tools(), &src, 2).unwrap_err();
    assert!(
        e.contains("มีแทร็กเสียง 2 แทร็ก") && e.contains("ไม่มีแทร็กที่ 3"),
        "{e}"
    );
    let dir =
        std::env::temp_dir().join(format!("ms-track-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("track2.flac");
    let spec = EncodeSpec {
        codec: "flac".into(),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        b.stream,
        &out.to_string_lossy(),
        Some(b.channels),
        b.bits,
    )
    .unwrap();
    assert!(matches!(
        encode::run(
            &|_| tools(),
            &plan,
            Some(b.duration),
            &|| false,
            &mut |_| {}
        )
        .unwrap(),
        encode::Done::Ok
    ));
    let g = probe(&tools(), &out).unwrap();
    assert_eq!(g.channels, 6, "ไฟล์ที่แปลงต้องเป็นเสียงแทร็กที่สอง 5.1");
    let _ = std::fs::remove_dir_all(&dir);
}

/// BUGS ข้อ 121 แปลงแบบไม่เสียคุณภาพแล้วเทียบ MD5 ของเสียงกับต้นฉบับ · ตรงได้ติ๊ก · ไฟล์อื่นไม่ตรง · ตั้งให้เสียงเปลี่ยนหรือต้นฉบับเสียคุณภาพไม่เทียบพร้อมเหตุผล
#[test]
fn bit_exact_after_lossless_and_reasons() {
    let Some(src) = av("เพลงทดสอบ 96k.flac") else {
        return;
    };
    let f = probe(&tools(), &src).unwrap();
    let dir =
        std::env::temp_dir().join(format!("ms-same-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("same.wv");
    let spec = EncodeSpec {
        codec: "wv".into(),
        p: json!({"mode": "Normal"}).as_object().cloned().unwrap(),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    assert!(matches!(
        encode::run(
            &|_| tools(),
            &plan,
            Some(f.duration),
            &|| false,
            &mut |_| {}
        )
        .unwrap(),
        encode::Done::Ok
    ));
    let (same, note) = bit_exact(&tools(), (&src, &f), &out, &spec, &|| false);
    assert_eq!(same, Some(true), "FLAC เป็น WavPack เสียงตรงทุกบิต {note}");
    assert!(note.starts_with("MD5 ของเสียง "), "{note}");
    // ไฟล์คนละเสียง ต้องขึ้นไม่ตรง
    let other = dir.join("other.flac");
    let o = crate::app::tools::run_tool(
        &tools(),
        "ffmpeg",
        [
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=500:sample_rate=96000:duration=3",
            "-ac",
            "2",
            "-sample_fmt",
            "s32",
            "-c:a",
            "flac",
        ]
        .iter()
        .map(OsStr::new)
        .chain([other.as_os_str()]),
    )
    .unwrap();
    assert!(o.status.success());
    assert_eq!(
        bit_exact(&tools(), (&src, &f), &other, &spec, &|| false).0,
        Some(false)
    );
    // ตั้งให้เสียงเปลี่ยน ไม่เทียบ บอกเหตุผล
    let mut g = spec.clone();
    g.gain = 1.0;
    g.bits = Some(16);
    let (s2, n2) = bit_exact(&tools(), (&src, &f), &out, &g, &|| false);
    assert!(
        s2.is_none() && n2.contains("เปลี่ยนบิต") && n2.contains("ปรับความดัง"),
        "{n2}"
    );
    let mut lossy = f.clone();
    lossy.codec = "mp3".into();
    let (s3, n3) = bit_exact(&tools(), (&src, &lossy), &out, &spec, &|| false);
    assert!(s3.is_none() && n3.contains("เสียคุณภาพ"), "{n3}");
    let _ = std::fs::remove_dir_all(&dir);
}

/// BUGS ข้อ 120 ขนาดที่คาดจากการลองแปลง 4 ช่วงต้องใกล้ขนาดจริง (เดิมสูตรเสียงดิบคลาดได้ราว 19 จุด)
/// เพลงทดสอบ 150 วินาที เสียงรบกวนสีชมพูที่ดังเบาสลับกัน บีบได้ไม่เท่ากันทั้งเพลงแบบเพลงจริง · ไฟล์สั้นไม่เกิน 60 วินาทีแปลงทั้งเพลง ได้ขนาดตรงเป๊ะ
#[test]
fn size_probe_close_to_real() {
    let dir =
        std::env::temp_dir().join(format!("ms-probe-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let src = dir.join("long.flac");
    let o = crate::app::tools::run_tool(
        &tools(),
        "ffmpeg",
        [
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "anoisesrc=color=pink:amplitude=0.4:duration=150:sample_rate=48000",
            "-af",
            "volume=0.25+0.7*abs(sin(2*PI*t/23)):eval=frame",
            "-ac",
            "2",
            "-sample_fmt",
            "s32",
            "-c:a",
            "flac",
        ]
        .iter()
        .map(OsStr::new)
        .chain([src.as_os_str()]),
    )
    .unwrap();
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stderr));
    let f = probe(&tools(), &src).unwrap();
    let spec = EncodeSpec {
        codec: "flac".into(),
        p: json!({"level": 8}).as_object().cloned().unwrap(),
        ..Default::default()
    };
    let (est, whole) = size_probe(
        &dir,
        &|_| tools(),
        &SizeReq {
            path: src.to_string_lossy().into(),
            stream: f.stream,
            spec: spec.clone(),
            channels: Some(f.channels),
            bits: f.bits,
            rate: Some(f.rate),
            duration: f.duration,
            with_cover: false,
        },
    )
    .unwrap();
    assert!(!whole);
    let out = dir.join("full.flac");
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    assert!(matches!(
        encode::run(
            &|_| tools(),
            &plan,
            Some(f.duration),
            &|| false,
            &mut |_| {}
        )
        .unwrap(),
        encode::Done::Ok
    ));
    let real = std::fs::metadata(&out).unwrap().len() as f64;
    let err = (est - real) / real;
    assert!(
        err.abs() < 0.05,
        "คาด {est:.0} จริง {real:.0} คลาด {:.1}%",
        err * 100.0
    );
    // เพลงสั้น แปลงทั้งเพลง
    let short = dir.join("short.flac");
    let o = crate::app::tools::run_tool(
        &tools(),
        "ffmpeg",
        ["-v", "error", "-i"]
            .iter()
            .map(OsStr::new)
            .chain([src.as_os_str()])
            .chain(["-t", "30", "-c:a", "flac"].iter().map(OsStr::new))
            .chain([short.as_os_str()]),
    )
    .unwrap();
    assert!(o.status.success());
    let fs = probe(&tools(), &short).unwrap();
    let (est2, whole2) = size_probe(
        &dir,
        &|_| tools(),
        &SizeReq {
            path: short.to_string_lossy().into(),
            stream: fs.stream,
            spec: spec.clone(),
            channels: Some(fs.channels),
            bits: fs.bits,
            rate: Some(fs.rate),
            duration: fs.duration,
            with_cover: false,
        },
    )
    .unwrap();
    assert!(whole2 && est2 > 0.0);
    // ไฟล์ลองแปลงถูกลบหมด
    assert!(
        std::fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .all(|e| !e.file_name().to_string_lossy().starts_with("sizeprobe-"))
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// FLAC 96 kHz 24 บิต แปลงเป็น TAK ด้วย Takc ที่แตกจากชุดที่แนบมา · แท็กกับปกติดไปแบบ APEv2 · ถอดกลับเสียงตรงทุกตัวอย่าง
/// (8 พ.ย. 2569 · ก่อนหน้านี้ไม่เคยลอง TAK กับตัวแปลงจริง)
#[test]
fn flac_to_tak_with_tags_real() {
    let Some(src) = av("เพลงทดสอบ 96k.flac") else {
        return;
    };
    let f = probe(&tools(), &src).unwrap();
    let dir =
        std::env::temp_dir().join(format!("ms-conv-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let tak = dir.join("TAK 2.3.3");
    encode::ensure_tak(&tools(), &tak).expect("แตก Takc.exe จาก zip ที่แนบมาได้");
    let out = dir.join("t.tak");
    let spec = EncodeSpec {
        codec: "tak".into(),
        p: json!({"preset": 4, "eval": "Max"})
            .as_object()
            .cloned()
            .unwrap(),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    assert_eq!(plan.steps[1].tool, "Takc");
    assert!(
        plan.steps[1].args.contains(&"-p4m".to_string()),
        "{:?}",
        plan.steps[1].args
    );
    let mut last = 0.0;
    let r = encode::run(
        &|n: &str| if n == "Takc" { tak.clone() } else { tools() },
        &plan,
        Some(f.duration),
        &|| false,
        &mut |p| last = p,
    )
    .unwrap();
    assert!(matches!(r, encode::Done::Ok), "แปลงสำเร็จ");
    assert_eq!(last, 100.0);
    let items: Vec<crate::audio::ape::ApeItem> = f
        .tags
        .iter()
        .map(|t| crate::audio::ape::ApeItem {
            key: ape_key(&t.key),
            value: t.value.as_bytes().to_vec(),
            binary: false,
        })
        .collect();
    crate::audio::ape::append_tag(&out, &items).unwrap();
    let g = probe(&tools(), &out).unwrap();
    assert_eq!(
        (g.codec.as_str(), g.channels, g.rate),
        ("tak", f.channels, f.rate)
    );
    assert!(
        (g.duration - f.duration).abs() < 0.1,
        "ยาว {} เทียบ {}",
        g.duration,
        f.duration
    );
    assert_eq!(
        g.tags
            .iter()
            .find(|t| t.key == "title")
            .map(|t| t.value.clone()),
        f.tags
            .iter()
            .find(|t| t.key == "title")
            .map(|t| t.value.clone()),
        "ชื่อเพลงภาษาไทยติดไป"
    );
    let md5 = |p: &Path| {
        let o = crate::app::tools::run_tool(
            &tools(),
            "ffmpeg",
            [
                OsStr::new("-v"),
                OsStr::new("error"),
                OsStr::new("-i"),
                p.as_os_str(),
                OsStr::new("-map"),
                OsStr::new("0:a:0"),
                OsStr::new("-c:a"),
                OsStr::new("pcm_s24le"),
                OsStr::new("-f"),
                OsStr::new("md5"),
                OsStr::new("-"),
            ],
        )
        .unwrap();
        String::from_utf8_lossy(&o.stdout).trim().to_string()
    };
    assert_eq!(md5(&out), md5(&src), "ไม่เสียคุณภาพ");
    let _ = std::fs::remove_dir_all(&dir);
}

/// เปิด Loudness normalize แล้วอัตราสุ่มต้องเท่าต้นทาง (ผู้ช่วยตรวจขั้น 10 ข้อ 3 · เดิมได้ 192 kHz)
#[test]
fn loudnorm_keeps_source_rate() {
    let Some(src) = av("เพลงทดสอบ.wav") else {
        return;
    };
    let f = probe(&tools(), &src).unwrap();
    assert_eq!(f.rate, 44100);
    let dir =
        std::env::temp_dir().join(format!("ms-conv-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("ln.flac");
    let spec = EncodeSpec {
        codec: "flac".into(),
        loudnorm: true,
        src_rate: Some(f.rate),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    assert!(
        plan.text.contains("loudnorm=I=-23:TP=-1,aresample=44100"),
        "{}",
        plan.text
    );
    let r = encode::run(
        &|_| tools(),
        &plan,
        Some(f.duration),
        &|| false,
        &mut |_| {},
    )
    .unwrap();
    assert!(matches!(r, encode::Done::Ok));
    assert_eq!(probe(&tools(), &out).unwrap().rate, 44100, "อัตราสุ่มเท่าต้นทาง");
    let _ = std::fs::remove_dir_all(&dir);
}

/// หยุดกลางทาง ไม่ค้างไฟล์ (คนเรียกลบ) และคืน Cancelled
#[test]
fn ape_stop_returns_cancelled() {
    let Some(src) = av("เพลงทดสอบ 96k.flac") else {
        return;
    };
    let f = probe(&tools(), &src).unwrap();
    let dir =
        std::env::temp_dir().join(format!("ms-conv-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).unwrap();
    let out = dir.join("stop.ape");
    let spec = EncodeSpec {
        codec: "ape".into(),
        ..Default::default()
    };
    let plan = encode::build(
        &spec,
        &src.to_string_lossy(),
        f.stream,
        &out.to_string_lossy(),
        Some(f.channels),
        f.bits,
    )
    .unwrap();
    let r = encode::run(&|_| tools(), &plan, Some(f.duration), &|| true, &mut |_| {}).unwrap();
    assert!(matches!(r, encode::Done::Cancelled));
    let _ = std::fs::remove_dir_all(&dir);
}

/// AUDIT ข้อ 116 · ธงกำลังแปลงคืนเองตอนออกจากขอบเขต แม้โค้ดแปลงพังกลางทาง
#[test]
fn running_flag_released_even_on_panic() {
    let flag = std::sync::atomic::AtomicBool::new(false);
    {
        let g = Running::take(&flag);
        assert!(g.is_some());
        assert!(
            Running::take(&flag).is_none(),
            "งานที่สองต้องจองไม่ได้ระหว่างงานแรก"
        );
    }
    assert!(!flag.load(std::sync::atomic::Ordering::SeqCst));
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        let _g = Running::take(&flag).unwrap();
        panic!("โค้ดแปลงพัง");
    }));
    assert!(r.is_err());
    assert!(Running::take(&flag).is_some(), "พังแล้วธงต้องคืน งานถัดไปจองได้");
}

/// AUDIT ข้อ 114 · ปกในคิวย่อเหลือด้านยาวไม่เกินที่ขอ คงสัดส่วน · รูปเล็กอยู่แล้วไม่ขยาย · ข้อมูลเสียอ่านไม่ได้ใช้รูปเต็มแทน
#[test]
fn small_cover_shrinks_keeping_ratio() {
    let big = image::RgbImage::from_pixel(1500, 1000, image::Rgb([200, 40, 90]));
    let mut png = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgb8(big)
        .write_to(&mut png, image::ImageFormat::Png)
        .unwrap();
    let png = png.into_inner();
    let s = small_cover(&png, 96).unwrap();
    let back = image::load_from_memory(&s).unwrap();
    assert_eq!((back.width(), back.height()), (96, 64));
    assert!(s.len() < png.len());
    let tiny = image::RgbImage::from_pixel(40, 60, image::Rgb([1, 2, 3]));
    let mut t = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgb8(tiny)
        .write_to(&mut t, image::ImageFormat::Png)
        .unwrap();
    let b = image::load_from_memory(&small_cover(&t.into_inner(), 96).unwrap()).unwrap();
    assert_eq!((b.width(), b.height()), (40, 60));
    assert!(small_cover(b"not an image", 96).is_none());
}

/// AUDIT ข้อ 115 · โฟลเดอร์ที่ลากมาขยายเป็นไฟล์เสียงข้างใน ลึกสองชั้น เรียงตามที่อยู่ ไม่เอาไฟล์อื่น ไฟล์ตรง ๆ ส่งต่อ
#[test]
fn expand_folder_to_audio_files() {
    let root = std::env::temp_dir().join(format!("ชั้นหนังขยายโฟลเดอร์-{}", std::process::id()));
    let cd2 = root.join("อัลบั้ม").join("แผ่น 2");
    let deep = cd2.join("ลึกเกิน");
    std::fs::create_dir_all(&deep).unwrap();
    for f in [
        root.join("อัลบั้ม").join("02.FLAC"),
        root.join("อัลบั้ม").join("01.flac"),
        root.join("อัลบั้ม").join("cover.jpg"),
        cd2.join("01.mp3"),
        deep.join("x.flac"),
    ] {
        std::fs::write(f, b"x").unwrap();
    }
    let exts: Vec<String> = ["flac", "mp3"].iter().map(ToString::to_string).collect();
    let alone = root.join("เดี่ยว.wav").to_string_lossy().to_string();
    let got = expand_paths(
        &[
            root.join("อัลบั้ม").to_string_lossy().to_string(),
            alone.clone(),
        ],
        &exts,
        100,
    );
    let names: Vec<String> = got
        .iter()
        .map(|p| {
            PathBuf::from(p)
                .strip_prefix(&root)
                .map_or_else(|_| p.clone(), |x| x.to_string_lossy().replace('\\', "/"))
        })
        .collect();
    assert_eq!(
        names,
        [
            "อัลบั้ม/01.flac",
            "อัลบั้ม/02.FLAC",
            "อัลบั้ม/แผ่น 2/01.mp3",
            "เดี่ยว.wav"
        ]
    );
    assert_eq!(
        expand_paths(&[root.join("อัลบั้ม").to_string_lossy().to_string()], &exts, 2).len(),
        2,
        "ไม่เกินเพดาน"
    );
    std::fs::remove_dir_all(&root).unwrap();
}

/// AUDIT ข้อ 55 · ใส่ข้อมูลเพลงรอบสองต้องใช้ที่สองไฟล์
#[test]
fn need_doubles_for_remux_meta() {
    let one = need_bytes("flac", 60.0, 48000, 2, 3.0, false);
    let two = need_bytes("flac", 60.0, 48000, 2, 3.0, true);
    let pad = 16 * 1024 * 1024;
    assert_eq!(two - pad, (one - pad) * 2);
    assert_eq!(
        need_bytes("wv", 60.0, 48000, 2, 3.0, true),
        need_bytes("wv", 60.0, 48000, 2, 3.0, false),
        "WavPack ใส่แท็กเองในไฟล์เดียว"
    );
    assert_eq!(
        need_bytes("opus", 60.0, 48000, 2, 3.0, true),
        need_bytes("opus", 60.0, 48000, 2, 3.0, false)
    );
    assert_eq!(
        need_bytes("mp3", 80.0, 48000, 2, 3.0, true),
        (80.0 * 1_000_000.0 / 8.0 * 2.0) as u64 + pad
    );
}

fn streams(audio: &serde_json::Value) -> AudioFile {
    let picture = json!({ "index": 0, "codec_type": "video", "start_time": "0.100000" });
    let j = json!({ "format": { "duration": "10.0", "size": "9" }, "streams": [picture, audio] });
    parse_file(Path::new("หนัง.mkv"), &j, 0).unwrap()
}

/// WavPack แบบทศนิยมต้องไม่ถูกนับเป็นจำนวนเต็ม ไม่งั้นจอบอกว่าเหมือนต้นฉบับทุกบิตทั้งที่ไม่เหมือน (BUGS ข้อ 1526)
#[test]
fn float_sound_is_known_by_its_samples() {
    let with = |codec: &str, fmt: &str| {
        streams(
            &json!({ "index": 1, "codec_type": "audio", "codec_name": codec,
            "sample_fmt": fmt, "channels": 2, "bits_per_raw_sample": "32" }),
        )
    };
    assert!(with("wavpack", "fltp").float && with("pcm_f32le", "flt").float);
    assert!(
        !with("wavpack", "s32p").float,
        "WavPack แบบจำนวนเต็มส่ง 32 บิตได้ครบ"
    );
    assert!(!with("aac", "fltp").float, "ชนิดที่เสียคุณภาพถอดเป็นทศนิยมเสมอ");
    let spec = EncodeSpec {
        codec: "flac".into(),
        src_float: with("wavpack", "fltp").float,
        ..Default::default()
    };
    let none = Path::new("ไม่มีไฟล์นี้");
    let (same, why) = bit_exact(none, (none, &with("wavpack", "fltp")), none, &spec, &|| {
        false
    });
    assert!(same.is_none() && why.contains("32 บิต float"), "{why}");
}

/// แต่งเสียงหรือชนิดไฟล์ลดช่องเอง เสียงต่างโดยตั้งใจ ต้องไม่ขึ้นแดง · ตั้งช่องมากกว่าต้นฉบับไม่ได้เปลี่ยนอะไร (BUGS ข้อ 1526)
#[test]
fn a_wanted_change_is_not_a_failed_copy() {
    let mut f = streams(
        &json!({ "index": 1, "codec_type": "audio", "codec_name": "flac",
        "sample_fmt": "s16", "channels": 2, "bits_per_raw_sample": "16" }),
    );
    let none = Path::new("ไม่มีไฟล์นี้");
    let mut spec = EncodeSpec {
        codec: "flac".into(),
        channels: Some(6),
        ..Default::default()
    };
    let why =
        |f: &AudioFile, spec: &EncodeSpec| bit_exact(none, (none, f), none, spec, &|| false).1;
    assert!(
        why(&f, &spec).contains("เทียบเสียงไม่ได้"),
        "ไม่มีอะไรเปลี่ยน ต้องไปถึงขั้นเทียบ"
    );
    spec.polish.denoise = 1;
    assert!(why(&f, &spec).contains("แต่งเสียง"));
    f.channels = 8;
    let tak = EncodeSpec {
        codec: "tak".into(),
        ..Default::default()
    };
    assert!(why(&f, &tak).contains("เปลี่ยนจำนวนช่อง"));
}

/// เสียงในหนังที่เริ่มช้า ชื่อไฟล์ใหม่ต้องมีดีเลย์ที่หน้าเสียงและซับอ่านได้ (BUGS ข้อ 1526)
#[test]
fn a_late_track_keeps_its_delay() {
    let track = |start: &str| {
        streams(
            &json!({ "index": 1, "codec_type": "audio", "codec_name": "ac3",
            "channels": 6, "start_time": start }),
        )
    };
    let (late, near) = (track("0.600000"), track("0.103000"));
    assert_eq!(delay_ms(&late, 1.0), Some(500));
    assert_eq!(delay_ms(&late, 24.0 / 25.0), Some(480));
    assert_eq!(delay_ms(&near, 1.0), None, "ห่างไม่ถึงห้ามิลลิวินาทีไม่ต้องบอก");
    assert_eq!(delay_ms(&track("0.000000"), 1.0), Some(-100));
    assert_eq!(
        crate::merge::delay_from_name("หนัง DELAY 500ms.flac"),
        Some(500)
    );
}

/// AAC ดิบเดาความยาวจากบิตเรต คลาดได้หลายวินาที ต้องวัดจากเสียงที่ถอดจริง ไม่งั้นไฟล์ที่ดีถูกลบ (BUGS ข้อ 1526)
#[test]
fn a_raw_aac_is_measured_by_its_sound() {
    let dir = crate::app::testkit::TempDir::new("raw-aac");
    let (src, out) = (dir.path().join("a.aac"), dir.path().join("b.flac"));
    // ครึ่งแรกเสียง ครึ่งหลังเงียบ บิตเรตต้นไฟล์สูงกว่าทั้งไฟล์ ความยาวที่เดาจึงผิด
    let graph = "sine=f=300:d=60,apad=whole_dur=120";
    let args = [
        "-v", "error", "-f", "lavfi", "-i", graph, "-c:a", "aac", "-f", "adts",
    ];
    let args = args.iter().map(OsStr::new).chain([src.as_os_str()]);
    assert!(
        crate::app::tools::run_tool(&tools(), "ffmpeg", args)
            .unwrap()
            .status
            .success()
    );
    let f = probe(&tools(), &src).unwrap();
    assert!(
        (f.duration - 120.0).abs() > 1.2,
        "ไฟล์ทดสอบต้องเดาความยาวผิด ได้ {}",
        f.duration
    );
    let spec = EncodeSpec {
        codec: "flac".into(),
        ..Default::default()
    };
    let (src, to) = (src.to_string_lossy(), out.to_string_lossy());
    let plan = encode::build(&spec, &src, f.stream, &to, Some(f.channels), f.bits).unwrap();
    let heard = std::cell::Cell::new(0.0);
    let total = (Some(f.duration), &heard);
    encode::run_heard(&|_| tools(), &plan, total, &|| false, &mut |_| {}).unwrap();
    assert!((heard.get() - 120.0).abs() < 0.2, "{}", heard.get());
    let made = probe(&tools(), &out).unwrap();
    assert!((made.duration - heard.get()).abs() < 0.2);
    assert!(
        length_note(&f, heard.get(), 1.0)
            .unwrap()
            .contains("120.0 วินาที")
    );
}

/// ปรับความดังแล้ว ค่า ReplayGain เดิมใช้ไม่ได้ โปรแกรมเล่นจะลดเสียงซ้ำ (BUGS ข้อ 1526)
#[test]
fn old_gain_does_not_follow_a_new_loudness() {
    let t = crate::app::testkit::TempDir::new("old-gain");
    let (a, b) = (t.path().join("a.flac"), t.path().join("b.flac"));
    let ff = |line: &str, out: &Path| {
        let args = line.split(' ').map(OsStr::new).chain([out.as_os_str()]);
        let made = crate::app::tools::run_tool(&tools(), "ffmpeg", args).unwrap();
        assert!(
            made.status.success(),
            "{}",
            String::from_utf8_lossy(&made.stderr)
        );
    };
    let tags = "-metadata title=A -metadata REPLAYGAIN_TRACK_GAIN=-8dB -metadata LYRICS=la";
    ff(&format!("-v error -f lavfi -i sine=d=1 {tags}"), &a);
    let mut f = probe(&tools(), &a).unwrap();
    assert_eq!(f.tags.len(), 3);
    assert!(drop_old_gain(&mut f).is_some() && drop_old_gain(&mut f).is_none());
    assert_eq!(f.tags.len(), 2);
    let (from, to) = (a.to_string_lossy(), b.to_string_lossy());
    let mut args = remux_args(&from, &from, &to, "flac", &f, false);
    forget_gain(&mut args);
    crate::app::tools::run_tool(&tools(), "ffmpeg", args.iter().map(OsStr::new)).unwrap();
    let keys: Vec<String> = probe(&tools(), &b)
        .unwrap()
        .tags
        .into_iter()
        .map(|t| t.key)
        .collect();
    assert_eq!(keys, ["title", "LYRICS"]);
    let mut spec = EncodeSpec {
        speed: Some([24.0, 25.0]),
        ..EncodeSpec::default()
    };
    assert!(!louder(&spec));
    spec.gain = -6.0;
    assert!(louder(&spec));
}

/// เสียง 5.1 แบบแผ่นแปลงเป็น Opus ด้วย ffmpeg ได้ (BUGS ข้อ 1526)
#[test]
fn disc_surround_becomes_opus() {
    let t = crate::app::testkit::TempDir::new("opus-side");
    let (a, b) = (t.path().join("a.wav"), t.path().join("b.opus"));
    let line = "-v error -f lavfi -i anullsrc=cl=5.1(side):d=1 -t 1";
    let args = line.split(' ').map(OsStr::new).chain([a.as_os_str()]);
    crate::app::tools::run_tool(&tools(), "ffmpeg", args).unwrap();
    let f = probe(&tools(), &a).unwrap();
    for gain in [0.0, -3.0] {
        let spec = EncodeSpec {
            codec: "opus".into(),
            encoder: "ffmpeg".into(),
            gain,
            ..Default::default()
        };
        let (from, to) = (a.to_string_lossy(), b.to_string_lossy());
        let plan = encode::build(&spec, &from, f.stream, &to, Some(6), f.bits).unwrap();
        let done = encode::run(&|_| tools(), &plan, None, &|| false, &mut |_| {}).unwrap();
        assert!(matches!(done, encode::Done::Ok), "gain {gain}");
        assert_eq!(probe(&tools(), &b).unwrap().channels, 6);
        std::fs::remove_file(&b).unwrap();
    }
}

/// ต้นฉบับมีปกแต่ดึงไม่ได้ ต้องมีหมายเหตุ ไม่ใช่เงียบเหมือนไม่มีปก (BUGS ข้อ 1534)
#[test]
fn a_cover_that_cannot_be_taken_out_is_told() {
    let dir = crate::app::testkit::TempDir::new("conv-nocover");
    let song = dir.path().join("เพลง.flac");
    std::fs::write(&song, b"not a song").unwrap();
    let inside = CoverInfo {
        codec: "mjpeg".into(),
        width: 1,
        height: 1,
        stream: 1,
    };
    let took = |cover| run::cover_for_tags((&tools(), &song), dir.path(), cover);
    let (cover, _held, note) = took(Some(&inside));
    assert!(cover.is_none() && note.is_some_and(|n| n.contains("ไม่มีรูปปก")));
    assert!(took(None).2.is_none());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
}

/// เทียบเสียงทั้งไฟล์ใช้เวลานาน กดหยุดแล้วต้องหยุด ไม่ใช่รอจนจบ (BUGS ข้อ 1534)
#[test]
fn comparing_the_sound_can_be_stopped() {
    let dir = crate::app::testkit::TempDir::new("conv-stop");
    let song = dir.path().join("a.wav");
    crate::scene::testkit::ffmpeg("-f lavfi -i sine=d=2", &song);
    let md5 = |stop: bool| exact::pcm_md5(&tools(), &song, ("0:a:0", "pcm_s16le"), &|| stop);
    assert!(md5(false).is_ok_and(|m| m.len() == 32));
    assert_eq!(md5(true), Err("หยุดแล้ว".into()));
}
