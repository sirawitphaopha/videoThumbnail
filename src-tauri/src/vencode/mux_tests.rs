//! ของที่ต้องตามไปไฟล์ใหม่ และเวลาของภาพเทียบเสียง (BUGS ข้อ 1068)
use std::path::Path;

use crate::app::testkit::{TempDir, attached, tools};
use crate::audio::encode::EncodeSpec as AudioSpec;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{AudioRule, TrackPick};
use crate::vencode::testkit::*;

fn audio(codec: &str, encoder: &str) -> AudioSpec {
    AudioSpec {
        codec: codec.into(),
        encoder: encoder.into(),
        ..Default::default()
    }
}

/// เสียงแรกเริ่มก่อนหรือหลังภาพกี่วินาที
fn lead(s: &SourceInfo) -> f64 {
    s.video.first - s.audio[0].start
}

fn tags(s: &SourceInfo) -> Vec<(&str, &str, bool)> {
    s.audio
        .iter()
        .map(|a| (a.tag.lang.as_str(), a.tag.title.as_str(), a.tag.default))
        .collect()
}

#[test]
fn mkv_to_mkv_carries_everything() {
    let dir = TempDir::new("venc-carry");
    let src = full(dir.path(), "ต้น.mkv", 0.5);
    let was = read(&src.to_string_lossy());
    let (r, s) = made(&job(&src, dir.path(), "x264", "mkv"));
    assert_eq!(tags(&s), tags(&was));
    let subs = |s: &SourceInfo| -> Vec<_> {
        s.subs
            .iter()
            .map(|x| (x.codec.clone(), x.tag.clone()))
            .collect()
    };
    assert_eq!(subs(&s), subs(&was));
    assert_eq!(
        (s.chapter_starts.clone(), s.fonts, s.cover),
        (vec![0.0, 1.0], 2, true)
    );
    // ฟอนต์ที่สองคือ Arial ที่ซับ ASS ใช้แต่ต้นฉบับไม่ได้แนบมา (BUGS ข้อ 1509)
    let out = Path::new(&r.path);
    assert!(attached(out, "arial.ttf").is_some(), "{:?}", r.notes);
    assert!(
        r.notes.iter().any(|n| n.starts_with("ฝังฟอนต์")),
        "{:?}",
        r.notes
    );
    for name in ["d.ttf", "cover.jpg"] {
        assert_eq!(
            attached(out, name),
            attached(&src, name),
            "{name} ต้องไบต์ตรงกัน"
        );
        assert!(attached(out, name).is_some());
    }
    let j = crate::app::outfile::ffprobe_json(&tools(), out).unwrap();
    assert_eq!(j["format"]["tags"]["title"], "เรื่องลอง");
    assert!((lead(&s) - 0.5).abs() < 0.01, "ภาพเลื่อนไปที่ {}", lead(&s));
}

/// ภาพเริ่มช้ากว่าเสียง ทุกกล่องที่เก็บได้ต้องยังช้าเท่าเดิม
#[test]
fn a_late_picture_stays_late_in_every_container() {
    let dir = TempDir::new("venc-late");
    let whole = full(dir.path(), "เต็ม.mkv", 0.5);
    let mkv = dir.path().join("ต้น.mkv");
    ffmpeg("-i @ -map 0:0 -map 0:1 -c copy", &[&whole], &mkv);
    let mp4 = dir.path().join("ต้น.mp4");
    ffmpeg("-i @ -map 0:0 -map 0:1 -c copy", &[&mkv], &mp4);
    let ts = dir.path().join("ต้น.ts");
    ffmpeg("-i @ -map 0:0 -map 0:1 -c copy", &[&mkv], &ts);
    // ดีวีดี
    let vob = dir.path().join("ต้น.vob");
    ffmpeg(
        "-i @ -map 0:0 -map 0:1 -c:v mpeg2video -b:v 2M -c:a copy",
        &[&mkv],
        &vob,
    );
    // ไฟล์ที่เวลาไม่ได้เริ่มที่ 0
    let ten = dir.path().join("สิบ.mkv");
    ffmpeg(
        "-i @ -map 0:0 -map 0:1 -c copy -output_ts_offset 10 -avoid_negative_ts disabled",
        &[&mkv],
        &ten,
    );
    for src in &[mkv, mp4, ts, vob.clone(), ten] {
        let was = lead(&read(&src.to_string_lossy()));
        // ตัวเขียนดีวีดีของ ffmpeg เติมเฟรมซ้ำให้ภาพเริ่มพร้อมเสียง
        let late = if *src == vob { 0.0 } else { 0.5 };
        assert!((was - late).abs() < 0.02, "คลิปลองผิด {src:?} {was}");
        for (encoder, container) in [
            ("x264", "mkv"),
            ("x264", "mp4"),
            ("x264", "ts"),
            ("mpeg2", "mov"),
        ] {
            for convert in [false, true] {
                let mut j = job(src, dir.path(), encoder, container);
                j.name = "ผล".into();
                if convert {
                    j.spec.audio.mode = "convert".into();
                    j.spec.audio.spec = audio("aac", "ffmpeg");
                }
                let (r, s) = made(&j);
                let now = lead(&s);
                assert!(
                    (now - was).abs() < 0.025,
                    "{src:?} ไป {container} แปลงเสียง {convert} เดิม {was:.3} ใหม่ {now:.3}\n{}",
                    r.commands.join("\n")
                );
                std::fs::remove_file(&r.path).unwrap();
            }
        }
    }
}

#[test]
fn mp4_keeps_names_languages_chapters_and_cover() {
    let dir = TempDir::new("venc-mp4");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let was = read(&src.to_string_lossy());
    let (r, s) = made(&job(&src, dir.path(), "x265", "mp4"));
    assert_eq!(tags(&s), tags(&was));
    let kinds: Vec<_> = s
        .subs
        .iter()
        .map(|x| (x.codec.as_str(), x.tag.lang.as_str()))
        .collect();
    assert_eq!(kinds, [("mov_text", "tha"), ("mov_text", "eng")]);
    assert_eq!((s.chapters, s.cover), (2, true));
    let j = crate::app::outfile::ffprobe_json(&tools(), Path::new(&r.path)).unwrap();
    assert_eq!(j["streams"][0]["codec_tag_string"], "hvc1");
    // กลับเป็น MKV อีกรอบ ของที่ยังเหลือต้องไม่หายเพิ่ม
    let (_, back) = made(&job(Path::new(&r.path), dir.path(), "x264", "mkv"));
    assert_eq!(tags(&back), tags(&was));
    assert_eq!((back.chapters, back.cover, back.subs.len()), (2, true, 2));
}

#[test]
fn turning_things_off_leaves_them_out() {
    let dir = TempDir::new("venc-off");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    for container in ["mkv", "mp4"] {
        let mut j = job(&src, dir.path(), "x264", container);
        (j.spec.subs, j.spec.chapters, j.spec.fonts, j.spec.cover) = (false, false, false, false);
        j.spec.audio.mode = "none".into();
        let (_, s) = made(&j);
        assert_eq!(
            (s.audio.len(), s.subs.len(), s.chapters, s.fonts, s.cover),
            (0, 0, 0, 0, false),
            "{container}"
        );
    }
}

/// แปลงแล้วเก็บเดิมด้วย ลำดับ ชื่อ และแทร็กหลักถูก
#[test]
fn a_converted_track_sits_before_its_original() {
    let dir = TempDir::new("venc-pair");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    for container in ["mkv", "mp4"] {
        let mut j = job(&src, dir.path(), "x264", container);
        j.spec.audio.mode = "convert".into();
        j.spec.audio.also_copy = true;
        j.spec.audio.spec = audio("aac", "ffmpeg");
        let (_, s) = made(&j);
        let got: Vec<_> = s
            .audio
            .iter()
            .map(|a| (a.codec.as_str(), a.tag.lang.as_str(), a.tag.title.as_str()))
            .collect();
        assert_eq!(
            got,
            [
                ("aac", "jpn", "เสียงญี่ปุ่น AAC"),
                ("ac3", "jpn", "เสียงญี่ปุ่น"),
                ("aac", "tha", "พากย์ไทย AAC"),
                ("flac", "tha", "พากย์ไทย"),
            ],
            "{container}"
        );
        assert!(!s.audio[1].tag.default, "{container} ของเดิมไม่เป็นแทร็กหลักแล้ว");
    }
}

/// ทุกชนิดเสียงที่ชุดตั้งต้นใช้ ลงกล่องที่ชุดนั้นใช้ · ตัวต้นฉบับกับของ ffmpeg
#[test]
fn every_audio_kind_in_the_presets_works() {
    let dir = TempDir::new("venc-audio");
    let src = clip(dir.path(), "ต้น.mkv", "yuv420p");
    for (spec, encoder, container, want) in [
        (audio("aac", "ffmpeg"), "x264", "mp4", "aac"),
        (audio("ac3", "ffmpeg"), "x264", "m2ts", "ac3"),
        (audio("eac3", "ffmpeg"), "x265", "mp4", "eac3"),
        (audio("opus", "ffmpeg"), "vp9", "webm", "opus"),
        (audio("opus", "native"), "x264", "mkv", "opus"),
        (audio("flac", "ffmpeg"), "x264", "mkv", "flac"),
        (audio("flac", "native"), "x264", "mkv", "flac"),
        (audio("mp3", "native"), "xvid", "avi", "mp3"),
        (
            AudioSpec {
                bits: Some(24),
                ..audio("pcm", "ffmpeg")
            },
            "prores",
            "mov",
            "pcm_s24le",
        ),
        (audio("pcm", "ffmpeg"), "mpeg2", "mxf", "pcm_s16le"),
    ] {
        let mut j = job(&src, dir.path(), encoder, container);
        j.spec.video.rate.mode = crate::vencode::codecs::find(encoder).unwrap().rates[0].clone();
        j.spec.video.rate.crf = 10.0;
        j.spec.audio.mode = "convert".into();
        j.spec.audio.spec = spec;
        let (r, s) = made(&j);
        assert_eq!(s.audio[0].codec, want, "{container}");
        assert!(
            (s.duration - 2.0).abs() < 0.2,
            "{want} {container} ยาว {}",
            s.duration
        );
        std::fs::remove_file(r.path).unwrap();
    }
}

/// เฟรมเรตแปรผันคงเวลาเดิมทุกเฟรม กล่องที่เก็บไม่ได้ทำเป็นคงที่โดยความยาวเท่าเดิม
#[test]
fn variable_frame_times_survive() {
    let dir = TempDir::new("venc-vfr");
    let src = dir.path().join("แปรผัน.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=1 -f lavfi -i testsrc2=s=320x180:r=30:d=1 \
         -filter_complex [0:v]settb=1/1000[a];[1:v]settb=1/1000[b];[a][b]concat=n=2:v=1[v] -map [v] \
         -fps_mode passthrough -enc_time_base 1:1000 -c:v libx264 -preset ultrafast",
        &[],
        &src,
    );
    assert!(read(&src.to_string_lossy()).video.vfr, "คลิปลองต้องแปรผัน");
    let want = times(&src);
    assert_eq!(want.len(), 54);
    for (encoder, container) in [
        ("x265", "mkv"),
        ("x264", "mp4"),
        ("svt-av1", "mp4"),
        ("vp9", "webm"),
    ] {
        let (r, _) = made(&job(&src, dir.path(), encoder, container));
        let got = times(Path::new(&r.path));
        assert_eq!(got.len(), 54, "{encoder} {container}");
        assert!(
            got.iter().zip(&want).all(|(a, b)| (a - b).abs() < 0.002),
            "{encoder} {container}"
        );
    }
    for (encoder, container) in [("vvenc", "mkv"), ("xvid", "avi")] {
        let (r, s) = made(&job(&src, dir.path(), encoder, container));
        assert!(!s.video.vfr, "{encoder} {container}");
        assert!(
            (s.duration - 2.0).abs() < 0.1 && r.frames >= 54,
            "{encoder} {} {}",
            s.duration,
            r.frames
        );
    }
}

fn times(file: &Path) -> Vec<f64> {
    let out = crate::app::tools::run_tool_timeout(
        &tools(),
        "ffprobe",
        [
            "-v",
            "error",
            "-select_streams",
            "V:0",
            "-show_entries",
            "packet=pts_time",
            "-of",
            "csv=p=0",
            &file.to_string_lossy(),
        ],
        std::time::Duration::from_secs(60),
    )
    .unwrap();
    let mut t: Vec<f64> = String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|l| l.trim().trim_end_matches(',').parse().ok())
        .collect();
    t.sort_by(f64::total_cmp);
    t
}

/// เลื่อนเสียงกับซับทีละแทร็ก ทั้งแทร็กที่คัดลอกและที่แปลง ทุกกล่อง · ภาพกับแทร็กที่ไม่ได้สั่งอยู่ที่เดิม
#[test]
fn a_shifted_track_moves_by_exactly_what_was_asked() {
    let dir = TempDir::new("venc-shift");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let was = read(&src.to_string_lossy());
    let first = |s: &SourceInfo, n: usize| s.audio[n].start - s.video.first;
    for container in ["mkv", "mp4", "mov"] {
        for convert in [false, true] {
            let mut j = job(&src, dir.path(), "x264", container);
            j.name = format!("{container} {convert}");
            let rule = |spec| AudioRule {
                mode: "convert".into(),
                spec,
                ..AudioRule::default()
            };
            j.tracks = vec![TrackPick {
                stream: was.audio[0].stream,
                keep: true,
                audio: convert.then(|| rule(audio("aac", "ffmpeg"))),
                delay: 400,
                ..TrackPick::default()
            }];
            if container == "mov" {
                // เสียงที่สองเป็น FLAC ใส่ใน MOV ไม่ได้
                j.tracks.push(TrackPick {
                    stream: was.audio[1].stream,
                    ..TrackPick::default()
                });
            }
            let (r, s) = made(&j);
            let moved = first(&s, 0) - first(&was, 0);
            assert!(
                (moved - 0.4).abs() < 0.03,
                "{} เสียงแรกเลื่อน {moved}\n{:#?}",
                j.name,
                r.commands
            );
            if s.audio.len() > 1 {
                let still = first(&s, 1) - first(&was, 1);
                assert!(still.abs() < 0.03, "{} เสียงที่สองเลื่อน {still}", j.name);
            }
        }
    }
}

/// เลื่อนให้เร็วขึ้น ต้นเสียงที่เลยหน้าเรื่องหาย ที่เหลือต้องเร็วขึ้นจริง ดูจากเสียงติ๊กที่วินาทีที่ 1
#[test]
fn an_earlier_track_really_plays_earlier() {
    let dir = TempDir::new("venc-early");
    let src = dir.path().join("ติ๊ก.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=64x64:r=24:d=2 -f lavfi -i aevalsrc=if(between(t\\,1\\,1.05)\\,0.8*sin(6000*t)\\,0):s=48000:d=2 -c:v libx264 -preset ultrafast -c:a flac",
        &[],
        &src,
    );
    // 200 กับ 300 เหลือเศษของก้อน FLAC ไม่เท่ากัน เคยผ่านแค่ค่าเดียว ไฟล์ใหม่ของอีกค่าถูกลบทิ้ง
    for (container, delay) in [("mkv", -300), ("mkv", -200), ("mp4", -300), ("mp4", -200)] {
        let mut j = job(&src, dir.path(), "x264", container);
        j.name = format!("{container} {delay}");
        j.tracks = vec![TrackPick {
            stream: 1,
            keep: true,
            delay,
            ..TrackPick::default()
        }];
        let (r, s) = made(&j);
        let at = tick(Path::new(&r.path)) - s.video.first;
        let want = 1.0 + f64::from(delay) / 1000.0;
        assert!((at - want).abs() < 0.03, "{} ติ๊กอยู่ที่ {at}", j.name);
    }
}

/// เวลาในไฟล์ที่เสียงเริ่มดัง
fn tick(file: &Path) -> f64 {
    let path = file.to_string_lossy().to_string();
    let filter = "silencedetect=n=-30dB:d=0.2";
    let args = [
        "-hide_banner",
        "-nostdin",
        "-copyts",
        "-i",
        &path,
        "-vn",
        "-af",
        filter,
        "-f",
        "null",
        "-",
    ];
    let out = crate::app::tools::run_tool(&tools(), "ffmpeg", args).unwrap();
    let said = String::from_utf8_lossy(&out.stderr).to_string();
    let after = said
        .split("silence_end: ")
        .nth(1)
        .unwrap_or_else(|| panic!("{said}"));
    after.split_whitespace().next().unwrap().parse().unwrap()
}

/// ป้าย forced เติมและเอาออกได้ แทร็กอื่นคงเดิม
#[test]
fn a_forced_label_can_be_added_and_taken_off() {
    let dir = TempDir::new("venc-forced");
    let src = full(dir.path(), "ต้น.mkv", 0.0);
    let was = read(&src.to_string_lossy());
    let s0 = &was.subs[0];
    let mut from = src.clone();
    for (container, want) in [("mkv", true), ("mp4", true), ("mkv", false)] {
        let mut j = job(&from, dir.path(), "x264", container);
        j.name = format!("{container} {want}");
        j.tracks = vec![TrackPick {
            stream: read(&from.to_string_lossy()).subs[0].stream,
            keep: true,
            forced: Some(want),
            ..TrackPick::default()
        }];
        let (r, s) = made(&j);
        assert_eq!(s.subs[0].forced, want, "{}", j.name);
        assert_eq!(s.subs[0].tag.lang, s0.tag.lang);
        for (a, b) in s.subs.iter().zip(&was.subs).skip(1) {
            assert_eq!(a.forced, b.forced, "{} แทร็กอื่นเปลี่ยนตาม", j.name);
        }
        // รอบสุดท้ายเอาป้ายออกจากไฟล์ที่เพิ่งติด
        if container == "mkv" {
            from = r.path.into();
        }
    }
}
