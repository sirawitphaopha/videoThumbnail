use super::*;
use crate::vencode::containers::find;
use crate::vencode::source::TrackTag;
use crate::vencode::spec::TrackPick;

fn source() -> SourceInfo {
    let audio = |stream: u64, codec: &str, title: &str| AudioTrack {
        stream,
        codec: codec.into(),
        channels: 6,
        tag: TrackTag {
            title: title.into(),
            lang: "jpn".into(),
            default: stream == 1,
            ..Default::default()
        },
        ..Default::default()
    };
    let sub = |stream: u64, codec: &str, text: bool| SubTrack {
        stream,
        codec: codec.into(),
        text,
        ..Default::default()
    };
    SourceInfo {
        audio: vec![audio(1, "truehd", "Atmos"), audio(2, "ac3", "")],
        subs: vec![sub(3, "ass", true), sub(4, "hdmv_pgs_subtitle", false)],
        ..Default::default()
    }
}

fn names<'a>(t: &'a Tracks) -> Vec<(u64, bool, &'a str, bool)> {
    t.audio
        .iter()
        .map(|a| {
            (
                a.src.stream,
                a.convert.is_some(),
                a.title.as_str(),
                a.default,
            )
        })
        .collect()
}

#[test]
fn copying_reports_what_the_container_cannot_hold() {
    let (src, job) = (source(), EncodeJob::default());
    let mkv = resolve(&job, &src, find("mkv").unwrap());
    assert_eq!(
        names(&mkv),
        [(1, false, "Atmos", true), (2, false, "", false)]
    );
    assert_eq!(
        mkv.subs.iter().map(|s| s.codec).collect::<Vec<_>>(),
        ["copy", "copy"]
    );
    let mp4 = resolve(&job, &src, find("mp4").unwrap());
    assert_eq!(
        mp4.stuck_audio.len(),
        1,
        "TrueHD ลง MP4 ไม่ได้ ต้องไม่หายเงียบ ๆ"
    );
    assert_eq!(mp4.subs[0].codec, "mov_text");
    assert_eq!(mp4.lost_subs[0].codec, "hdmv_pgs_subtitle");
}

/// แปลงแล้วเก็บเดิมด้วย แทร็กเดิมต่อท้ายตัวที่แปลง ไม่เป็นแทร็กหลัก และชื่อไม่ซ้ำกัน
#[test]
fn a_kept_original_follows_its_conversion() {
    let src = source();
    let mut job = EncodeJob::default();
    job.spec.audio.mode = "convert".into();
    job.spec.audio.also_copy = true;
    job.spec.audio.spec.codec = "aac".into();
    let mkv = resolve(&job, &src, find("mkv").unwrap());
    assert_eq!(
        names(&mkv),
        [
            (1, true, "Atmos AAC", true),
            (1, false, "Atmos", false),
            (2, true, "AAC", false),
            (2, false, "", false),
        ]
    );
    let mp4 = resolve(&job, &src, find("mp4").unwrap());
    assert_eq!(
        (mp4.audio.len(), mp4.lost_pairs.len(), mp4.stuck_audio.len()),
        (3, 1, 0)
    );
}

#[test]
fn a_track_can_have_its_own_rule() {
    let src = source();
    let mut job = EncodeJob::default();
    let mut own = AudioRule {
        mode: "convert".into(),
        ..Default::default()
    };
    own.spec.codec = "opus".into();
    job.tracks = vec![
        TrackPick {
            stream: 2,
            keep: true,
            audio: Some(own),
            ..TrackPick::default()
        },
        TrackPick {
            stream: 4,
            keep: false,
            audio: None,
            ..TrackPick::default()
        },
    ];
    let t = resolve(&job, &src, find("mkv").unwrap());
    assert_eq!(names(&t), [(1, false, "Atmos", true), (2, true, "", false)]);
    assert_eq!(t.subs.len(), 1);
    let raw = resolve(&job, &src, find("raw").unwrap());
    assert!(raw.audio.is_empty() && raw.subs.is_empty(), "วิดีโอล้วนมีแค่ภาพ");
}

#[test]
fn pcm_follows_the_source_depth() {
    let mut a = source().audio.remove(0);
    let spec = AudioSpec {
        codec: "pcm".into(),
        ..Default::default()
    };
    a.bits = Some(16);
    assert_eq!(converted_codec(&spec, &a), "pcm_s16le");
    a.bits = Some(24);
    assert_eq!(converted_codec(&spec, &a), "pcm_s24le");
    a.bits = None;
    assert_eq!(
        converted_codec(&spec, &a),
        "pcm_s24le",
        "เสียงที่บีบแบบเสียไม่มีบิต ใช้ 24"
    );
}

/// คำเตือนบนจอเรียกภาษาเป็นชื่อเหมือนรายการแทร็ก เคยขึ้นว่า ซับที่ 1 tha
#[test]
fn people_read_the_language_by_name() {
    let mut src = source();
    assert_eq!(audio_label(&src, &src.audio[1]), "เสียงที่ 2 ภาษาญี่ปุ่น ชนิด AC3");
    for (code, name) in [
        ("tha", " ภาษาไทย"),
        ("und", ""),
        ("", ""),
        ("tlh", " ภาษา TLH"),
    ] {
        src.subs[0].tag.lang = code.into();
        assert_eq!(
            sub_label(&src, &src.subs[0]),
            format!("ซับที่ 1{name} ชนิด ASS")
        );
    }
}
