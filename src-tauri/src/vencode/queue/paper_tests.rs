//! ข้อมูลไฟล์กับผลหาขอบดำที่ของปลอมของคิวตอบ แยกจาก testkit_tests.rs (BUGS ข้อ 1069 1160)
use std::path::Path;

use crate::vencode::look::EncodeLook;
use crate::vencode::source::{AudioTrack, SourceInfo, SubTrack, TrackTag};
use crate::vencode::testkit::paper;

/// ผลที่ของปลอมหาได้ทุกไฟล์
pub fn found() -> EncodeLook {
    serde_json::from_str(
        r#"{ "crop": { "top": 138, "bottom": 134, "left": 6, "right": 10, "sure": true, "samples": 24 } }"#,
    )
    .unwrap()
}

/// หนังที่มีเสียงญี่ปุ่นกับไทย ซับไทยกับอังกฤษ
pub fn two_languages(path: &Path) -> SourceInfo {
    let tag = |lang: &str| TrackTag {
        lang: lang.into(),
        ..TrackTag::default()
    };
    let plain = paper();
    let voice = |stream, lang| AudioTrack {
        stream,
        tag: tag(lang),
        ..plain.audio[0].clone()
    };
    let lines = |stream, lang| SubTrack {
        stream,
        codec: "subrip".into(),
        text: true,
        tag: tag(lang),
        ..SubTrack::default()
    };
    SourceInfo {
        path: path.to_string_lossy().into(),
        name: path.file_name().unwrap().to_string_lossy().into(),
        audio: vec![voice(1, "jpn"), voice(2, "tha")],
        subs: vec![lines(3, "tha"), lines(4, "eng")],
        ..plain.clone()
    }
}
