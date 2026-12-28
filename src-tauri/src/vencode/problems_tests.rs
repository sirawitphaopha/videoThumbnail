use super::*;
use crate::vencode::source::{AudioTrack, SubTrack};
use crate::vencode::testkit::paper;

fn job(encoder: &str, container: &str) -> EncodeJob {
    let mut j = EncodeJob::default();
    j.spec.container = container.into();
    j.spec.video.encoder = encoder.into();
    j
}

fn hdr() -> SourceInfo {
    let mut s = paper();
    s.video.bits = 10;
    s.video.pix_fmt = "yuv420p10le".into();
    s.video.transfer = "smpte2084".into();
    s.video.hdr = "hdr10".into();
    s
}

/// ช่องที่ผิด เริ่มได้ไหม และมีคำนี้ในข้อความ
fn has(found: &[Problem], field: &str, block: bool, word: &str) -> bool {
    found
        .iter()
        .any(|p| p.field == field && p.block == block && p.text.contains(word))
}

#[track_caller]
fn expect(j: &EncodeJob, s: &SourceInfo, field: &str, block: bool, word: &str) {
    let found = problems(j, s);
    assert!(
        has(&found, field, block, word),
        "ไม่เจอ {field} {word}\n{found:#?}"
    );
}

/// ภาพหลายแทร็กบอกว่าแปลงแทร็กเดียว ถ้าแทร็กที่ไม่ได้แปลงมี Dolby Vision ต้องบอกว่าเสียอะไร
#[test]
fn a_second_picture_track_is_told() {
    let mut s = hdr();
    s.videos = 2;
    let j = job("x265", "mkv");
    expect(&j, &s, "video", false, "หลายแทร็ก");
    s.dv_apart = true;
    expect(&j, &s, "video", false, "ไม่มี Dolby Vision");
}

#[test]
fn an_ordinary_job_has_nothing_to_say() {
    assert_eq!(problems(&job("x265", "mkv"), &paper()), []);
}

/// ไฟล์ชุดที่แก้มือหรือมาจากรุ่นใหม่กว่า ค่าที่ไม่รู้จักต้องบอก ไม่ใช่ไม่มีผลเงียบ ๆ (AUDIT encode ข้อ 70)
#[test]
fn a_word_nobody_knows_is_told() {
    let j: EncodeJob = serde_json::from_str(
        r#"{ "spec": { "picture": { "aspectFit": "stretch", "filters": { "scan": "auto" } } } }"#,
    )
    .unwrap();
    expect(&j, &paper(), "picture.aspectFit", true, "stretch");
    expect(&j, &paper(), "picture.filters.scan", true, "auto");
}

#[test]
fn containers_refuse_what_they_cannot_hold() {
    let s = paper();
    expect(
        &job("ffv1", "mp4"),
        &s,
        "container",
        true,
        "FFV1 ใส่ใน MP4 ไม่ได้ เลือกได้ MKV",
    );
    expect(
        &job("svt-av1", "mov"),
        &s,
        "container",
        true,
        "AV1 ใส่ใน MOV",
    );
    expect(
        &job("prores", "raw"),
        &s,
        "container",
        true,
        "ต้องอยู่ในกล่องไฟล์",
    );
    expect(&job("x265", "raw"), &s, "container", false, "มีแค่ภาพ");
    expect(&job("x265", "raw"), &s, "container", false, "เฟรมเรต 24");
    expect(&job("nosuch", "mkv"), &s, "video.encoder", true, "nosuch");
    expect(&job("x265", "ogg"), &s, "video.encoder", true, "ogg");
}

#[test]
fn copying_follows_the_source_kind() {
    let mut s = paper();
    assert!(problems(&job("copy", "mp4"), &s).is_empty());
    s.video.codec = "vc1".into();
    expect(
        &job("copy", "mp4"),
        &s,
        "container",
        true,
        "VC1 ใส่ใน MP4 ไม่ได้",
    );
    assert!(
        problems(&job("copy", "mkv"), &s).is_empty(),
        "MKV รับชนิดเก่าได้"
    );
    // ffmpeg 9.1 ทำเวลาของเฟรมเพี้ยนเฉพาะต้นฉบับ MKV
    let mut h266 = paper();
    h266.video.codec = "vvc".into();
    assert!(h266.is_mkv());
    expect(
        &job("copy", "mp4"),
        &h266,
        "video.encoder",
        true,
        "H.266 จาก MKV",
    );
    assert!(!problems(&job("x265", "mkv"), &h266).iter().any(|p| p.block));
    let mut j = job("copy", "mkv");
    j.spec.picture.short = 720;
    expect(&j, &s, "video.encoder", true, "คัดลอกภาพเดิมแก้ภาพ");
    j.spec.picture.short = 0;
    j.cut = Some([1.0, 2.0]);
    expect(&j, &s, "cut", true, "เฟรมหลัก");
}

/// สีต้องไม่ซีดเงียบ ๆ (รายงานข้อ 18.6.1)
#[test]
fn hdr_never_fades_quietly() {
    let s = hdr();
    let mut j = job("x264", "mkv");
    assert!(problems(&j, &s).is_empty(), "x264 10 บิตเก็บ HDR ได้");
    j.spec.video.bits = 8;
    expect(&j, &s, "video.hdr", true, "สีจะซีด");
    j.spec.video.hdr = "sdr".into();
    assert!(problems(&j, &s).is_empty(), "{:?}", problems(&j, &s));
    expect(&job("mpeg2", "mkv"), &s, "video.hdr", true, "8 บิต");
    let mut dv = hdr();
    dv.video.hdr = "dv".into();
    dv.video.dv = "8.1".into();
    for encoder in ["x265", "x264"] {
        let all = problems(&job(encoder, "mkv"), &dv);
        assert!(all.is_empty(), "{encoder} บอกที่ตัวเลือก HDR แล้ว {all:?}");
    }
    dv.video.dv = "5.0".into();
    expect(&job("x264", "mkv"), &dv, "video.hdr", true, "ไม่มีภาพ HDR10");
    assert!(
        problems(&job("x265", "mkv"), &dv).is_empty(),
        "x265 เก็บโปรไฟล์ 5 ได้"
    );
}

#[test]
fn quality_must_be_a_kind_the_encoder_has() {
    let s = paper();
    expect(
        &job("prores", "mov"),
        &s,
        "video.rate.mode",
        true,
        "profile",
    );
    expect(
        &job("ffv1", "mkv"),
        &s,
        "video.rate.mode",
        true,
        "ไม่เสียคุณภาพอย่างเดียว",
    );
    let mut j = job("aom", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    expect(&j, &s, "video.rate.mode", true, "ตรงทุกจุด");
    let mut j = job("x264", "mkv");
    j.spec.video.rate.crf = 60.0;
    expect(&j, &s, "video.rate.crf", true, "0 ถึง 51");
    j.spec.video.rate.crf = f64::NAN;
    expect(&j, &s, "video.rate.crf", true, "0 ถึง 51");
    j.spec.video.rate.mode = "bitrate".into();
    expect(&j, &s, "video.rate.kbps", true, "บิตเรต");
    let mut j = job("svt-av1", "mkv");
    j.spec.video.rate.mode = "bitrate".into();
    j.spec.video.rate.kbps = 3000;
    j.spec.video.rate.passes = 3;
    expect(&j, &s, "video.rate.passes", false, "สูงสุด 2 รอบ");
}

/// SVT-AV1 กับ rav1e ล้มหรือไม่ทำตามเมื่อตั้งเพดานคู่กับบิตเรต
#[test]
fn ceilings_only_where_they_work() {
    let s = paper();
    let mut j = job("svt-av1", "mkv");
    j.spec.video.rate.max_kbps = 8000;
    assert!(problems(&j, &s).is_empty());
    j.spec.video.rate.mode = "bitrate".into();
    j.spec.video.rate.kbps = 3000;
    expect(&j, &s, "video.rate.maxKbps", true, "SVT-AV1");
    let mut j = job("x264", "mkv");
    j.spec.video.rate.mode = "bitrate".into();
    j.spec.video.rate.kbps = 3000;
    expect(&j, &s, "video.rate.kbps", false, "เพดาน 6000 kbps");
    j.spec.video.rate.max_kbps = 2000;
    expect(&j, &s, "video.rate.maxKbps", true, "ต่ำกว่า");
}

/// ค่าที่ลองแล้วทำให้ ffmpeg ค้างหรือล้ม (รายงานข้อ 10.3)
#[test]
fn dangerous_values_do_not_start() {
    let s = paper();
    for (encoder, name) in [
        ("x265", "ctu-info"),
        ("aom", "sframe-mode"),
        ("x264", "qpfile"),
    ] {
        let mut j = job(encoder, "mkv");
        j.spec.video.params.insert(name.into(), "1".into());
        expect(&j, &s, &format!("params.{name}"), true, name);
    }
    let mut j = job("x264", "mkv");
    j.spec.video.extra = "D:\\หนัง.mkv".into();
    expect(&j, &s, "video.extra", true, "หนัง.mkv");
}

#[test]
fn depth_and_chroma_losses_are_told() {
    let mut s = paper();
    s.video.bits = 10;
    s.video.chroma = "444".into();
    s.video.pix_fmt = "yuv444p10le".into();
    let mut j = job("x265", "mkv");
    j.spec.video.bits = 8;
    j.spec.video.chroma = "420".into();
    expect(&j, &s, "video.bits", false, "หยาบลง");
    expect(&j, &s, "video.chroma", false, "4:4:4");
    let mut j = job("x264", "mkv");
    j.spec.video.bits = 12;
    expect(&j, &s, "video.bits", true, "12 บิต");
    let mut j = job("svt-av1", "mkv");
    j.spec.video.chroma = "444".into();
    expect(&j, &s, "video.chroma", true, "4:4:4");
}

/// สีของเทป DV กับ 4:4:0 เก็บเต็มอยู่แนวเดียว ใช้แบบที่ไม่เสียแนวนั้น เก็บไม่ได้ต้องบอก (AUDIT encode ข้อ 67)
#[test]
fn odd_chroma_goes_up_or_is_told() {
    for (chroma, kept) in [("411", "422"), ("440", "444"), ("410", "420")] {
        let mut s = paper();
        s.video.chroma = chroma.into();
        s.video.pix_fmt = format!("yuv{chroma}p");
        let j = job("x264", "mkv");
        let v = crate::vencode::args::VideoJob::new(&j, &s).unwrap();
        assert_eq!(v.format.chroma, kept, "{chroma}");
        assert!(!has(&problems(&j, &s), "video.chroma", false, ""));
        let told = has(
            &problems(&job("svt-av1", "mkv"), &s),
            "video.chroma",
            false,
            "ขอบสี",
        );
        assert_eq!(told, chroma != "410", "{chroma} ลง 4:2:0");
    }
    let mut gray = paper();
    gray.video.chroma = "gray".into();
    gray.video.pix_fmt = "gray".into();
    assert!(!has(
        &problems(&job("x264", "mkv"), &gray),
        "video.chroma",
        false,
        ""
    ));
}

/// ย่อแล้วต้องเลิกบอกให้ย่อ และเพดานที่ต่ำกว่าบิตเรตที่คิดได้ต้องกัน (AUDIT encode ข้อ 59 60)
#[test]
fn a_size_is_judged_by_the_picture_it_makes() {
    let mut s = paper();
    (s.video.width, s.video.height) = (3840, 2160);
    let mut j = job("x265", "mkv");
    j.spec.video.rate.mode = "size".into();
    j.spec.video.rate.size_mb = 25.0;
    expect(&j, &s, "video.rate.sizeMb", false, "ภาพจะแตก");
    j.spec.picture.short = 720;
    assert!(!has(&problems(&j, &s), "video.rate.sizeMb", false, ""));
    j.spec.video.rate.max_kbps = 1000;
    expect(&j, &s, "video.rate.maxKbps", true, "สูงกว่าเพดาน 1,000");
    j.spec.video.rate.max_kbps = 4000;
    assert!(!has(&problems(&j, &s), "video.rate.maxKbps", true, ""));
}

#[test]
fn lossless_says_when_it_is_not() {
    let mut s = paper();
    s.video.bits = 10;
    s.video.pix_fmt = "yuv420p10le".into();
    let mut j = job("h264_nvenc", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    expect(&j, &s, "video.rate.mode", true, "ต้นฉบับ 10 บิต");
    let mut j = job("x264", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    j.spec.video.bits = 8;
    expect(&j, &s, "video.bits", false, "เท่าต้นฉบับเสมอ");
    j.spec.picture.short = 720;
    expect(&j, &s, "video.rate.mode", false, "ไม่เท่าต้นฉบับ");
}

#[test]
fn tracks_that_do_not_fit_are_named() {
    let mut s = paper();
    s.audio.push(AudioTrack {
        stream: 2,
        codec: "truehd".into(),
        channels: 8,
        ..Default::default()
    });
    s.subs = vec![
        SubTrack {
            stream: 3,
            codec: "hdmv_pgs_subtitle".into(),
            ..Default::default()
        },
        SubTrack {
            stream: 4,
            codec: "ass".into(),
            text: true,
            ..Default::default()
        },
    ];
    let j = job("x265", "mp4");
    expect(&j, &s, "audio", true, "เสียงที่ 2 ชนิด TRUEHD ใส่ใน MP4 ไม่ได้");
    expect(&j, &s, "subs", false, "ซับที่ 1 ชนิด PGS");
    expect(&j, &s, "subs", false, "ซับ ASS");
    let mut j = job("vp9", "webm");
    j.spec.audio.mode = "convert".into();
    expect(&j, &s, "audio", true, "ยังไม่ได้เลือกชนิดเสียง");
    j.spec.audio.spec.codec = "aac".into();
    expect(&j, &s, "audio", true, "AAC ใส่ใน WebM ไม่ได้");
    let mut j = job("x265", "mkv");
    j.spec.audio.mode = "none".into();
    expect(&j, &s, "audio", false, "ไม่มีเสียง");
}

#[test]
fn extras_that_get_left_behind_are_told() {
    let mut s = paper();
    (s.chapters, s.fonts, s.cover) = (5, 3, true);
    let found = problems(&job("x264", "ts"), &s);
    for field in ["chapters", "fonts", "cover"] {
        assert!(has(&found, field, false, ""), "{field} {found:#?}");
    }
    let mut j = job("x264", "ts");
    (j.spec.chapters, j.spec.fonts, j.spec.cover) = (false, false, false);
    assert!(problems(&j, &s).is_empty(), "ไม่ได้ขอไว้ ไม่ต้องบอก");
}

#[test]
fn a_size_too_small_for_the_length_does_not_start() {
    let s = paper();
    let mut j = job("x264", "mp4");
    j.spec.video.rate.mode = "size".into();
    expect(&j, &s, "video.rate.sizeMb", true, "ขนาดไฟล์");
    j.spec.video.rate.size_mb = 5.0;
    expect(&j, &s, "video.rate.sizeMb", true, "เล็กเกินไป");
    j.spec.video.rate.size_mb = 7.0;
    expect(&j, &s, "video.rate.sizeMb", false, "ภาพจะแตก");
    j.spec.video.rate.size_mb = 60.0;
    assert!(problems(&j, &s).is_empty());
}

#[test]
fn pictures_that_need_care_are_told() {
    let mut s = paper();
    s.video.field_order = "tt".into();
    expect(
        &job("x264", "mkv"),
        &s,
        "picture.filters.scan",
        false,
        "สลับเส้น",
    );
    let mut s = paper();
    s.video.vfr = true;
    s.video.avg_fps = 24.5;
    expect(
        &job("vvenc", "mkv"),
        &s,
        "video.encoder",
        false,
        "VVenC เก็บไม่ได้ จะทำเป็น 25",
    );
    let mut j = job("x264", "mp4");
    j.spec.picture.aspect = "9:16".into();
    j.spec.picture.short = 1080;
    expect(&j, &paper(), "picture.short", false, "606 × 1080");
}

/// MXF เลื่อนภาพกลับไปเริ่มที่ 0 เงียบ ๆ เสียงจะไม่ตรง
#[test]
fn mxf_refuses_a_late_picture() {
    let mut s = paper();
    s.audio[0].codec = "pcm_s24le".into();
    s.video.first = 0.5;
    expect(&job("mpeg2", "mxf"), &s, "container", true, "0.50 วินาที");
    s.video.first = 0.01;
    assert!(problems(&job("mpeg2", "mxf"), &s).is_empty());
}

#[test]
fn blocking_problems_come_first() {
    let mut s = paper();
    s.video.field_order = "tt".into();
    let mut j = job("x264", "mkv");
    j.spec.video.rate.crf = 99.0;
    let found = problems(&j, &s);
    assert_eq!(
        found.iter().map(|p| p.block).collect::<Vec<_>>(),
        [true, false]
    );
}

/// ป้ายบอกความสว่างไม่ตรงกับภาพที่จะได้ เตือนก่อนเริ่ม · ตรงกัน ไม่ได้ตั้ง หรือแปลงเป็นภาพธรรมดาแล้วติดป้ายธรรมดา ไม่เตือน
#[test]
fn a_light_label_that_does_not_match_the_picture_is_told() {
    let warned = |s: &SourceInfo, transfer: &str, to_sdr: bool| {
        let mut j = job("x265", "mkv");
        j.spec.video.bits = 10;
        j.spec.video.color.transfer = transfer.into();
        if to_sdr {
            j.spec.video.hdr = "sdr".into();
        }
        has(&problems(&j, s), "params.transfer", false, "ป้ายสีที่ตั้งไว้")
    };
    let (dark, mut plain) = (hdr(), paper());
    plain.video.transfer = "bt709".into();
    let bad = [
        (&dark, "bt709", false),
        (&dark, "arib-std-b67", false),
        (&dark, "smpte2084", true),
        (&plain, "smpte2084", false),
    ];
    for (s, transfer, to_sdr) in bad {
        assert!(warned(s, transfer, to_sdr), "{transfer} {to_sdr}");
    }
    let good = [
        (&dark, "", false),
        (&dark, "smpte2084", false),
        (&dark, "bt709", true),
        (&plain, "smpte170m", false),
    ];
    for (s, transfer, to_sdr) in good {
        assert!(!warned(s, transfer, to_sdr), "{transfer} {to_sdr}");
    }
    plain.video.transfer.clear();
    assert!(
        !warned(&plain, "smpte2084", false),
        "ไฟล์ที่ไม่ได้บอกไว้ คนตั้งกำลังแก้ให้ถูก"
    );
}

/// ตัวเข้ารหัสที่ทิ้งเฟรมนิ่งต้องบอกตั้งแต่ก่อนเริ่ม ไม่ใช่หลังแปลงทั้งเรื่อง (BUGS ข้อ 1290)
#[test]
fn an_encoder_that_drops_still_frames_is_told() {
    expect(
        &job("theora", "mkv"),
        &paper(),
        "video.encoder",
        false,
        "ภาพนิ่ง",
    );
    let other = problems(&job("x264", "mkv"), &paper());
    assert!(!has(&other, "video.encoder", false, "ภาพนิ่ง"), "{other:?}");
}
