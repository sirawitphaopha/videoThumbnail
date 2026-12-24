use std::path::PathBuf;
use std::sync::Arc;

use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::source::{AudioTrack, SourceInfo, VideoTrack};

/// ไฟล์สมมุติ ขนาดภาพกับบิตเรตของภาพ
fn film(path: &str, (width, height): (u32, u32), kbps: u64) -> Film {
    Film::new(Arc::new(SourceInfo {
        path: path.into(),
        name: path.rsplit('\\').next().unwrap_or_default().into(),
        size: 1_000_000,
        duration: 100.0,
        video: VideoTrack {
            codec: "hevc".into(),
            width,
            height,
            fps: 24.0,
            bits: 10,
            bitrate: Some(kbps * 1000),
            ..VideoTrack::default()
        },
        ..SourceInfo::default()
    }))
}

const HD: (u32, u32) = (1920, 1080);

fn opened(films: &[Film], origins: &Origins, links: &Store) -> Opened {
    let paths: Vec<String> = films.iter().map(|f| f.info.path.clone()).collect();
    let mut asked = paths.clone();
    asked.push("D:\\หนัง\\เสีย.mkv".into());
    // ไฟล์เดียวกันส่งมาสองครั้ง ตัวใหญ่ตัวเล็กไม่เหมือนกัน
    asked.push(paths[0].to_uppercase());
    let ids = HashMap::from([(key(&paths[0]), "m0".to_string())]);
    open(
        &asked,
        &Around {
            tools: Path::new(""),
            read: &|path| {
                let found = films.iter().find(|f| f.info.path == path);
                found.cloned().ok_or_else(|| "ไฟล์นี้ไม่มีภาพ".to_string())
            },
            line: &|path, spec| format!("{} {}", path.display(), spec.is_some()),
            ids: &ids,
            origins,
            links,
        },
    )
}

fn links() -> Store {
    Store::new(PathBuf::from("Z:\\ไม่มีจริง\\compares.json"))
}

#[test]
fn best_picture_is_the_original() {
    let films = [
        film("D:\\หนัง\\เล็ก.mkv", (1280, 720), 90_000),
        film("D:\\หนัง\\เว็บ.mkv", HD, 6_000),
        film("D:\\หนัง\\แผ่น.2023.mkv", HD, 30_000),
    ];
    let got = opened(&films, &Origins::default(), &links());
    assert_eq!(got.base, "D:\\หนัง\\แผ่น.2023.mkv");
    assert_eq!(got.notes, ["เปิด เสีย.mkv ไม่ได้ ไฟล์นี้ไม่มีภาพ"]);
    let facts: Vec<_> = got
        .files
        .iter()
        .map(|f| (f.label.as_str(), f.kind, f.sure, f.offset))
        .collect();
    assert_eq!(
        facts,
        [
            ("เล็ก", Kind::Other, Sure::None, 0.0),
            ("เว็บ", Kind::Other, Sure::None, 0.0),
            ("แผ่น.2023", Kind::Original, Sure::Known, 0.0),
        ]
    );
    assert_eq!(got.files[0].id.as_deref(), Some("m0"));
    assert_eq!(got.files[1].id, None);
    let own = &got.files[1].facts;
    assert_eq!(
        (own.codec.as_str(), own.kbps, own.bits),
        ("hevc", 6_000, 10)
    );
    assert_eq!(own.line, "D:\\หนัง\\เว็บ.mkv false");
}

/// ไฟล์ที่ขยายเป็น 4K จากต้นฉบับ 1080p ความละเอียดสูงกว่าแต่ไม่ใช่ต้นฉบับ
#[test]
fn the_file_others_came_from_is_the_original() {
    let films = [
        film("D:\\แปลง\\ขยาย.mkv", (3840, 2160), 40_000),
        film("D:\\หนัง\\ก.mkv", HD, 20_000),
        film("D:\\แปลง\\ฉาก.mkv", (3840, 2160), 90_000),
    ];
    let scenes = serde_json::json!({ "scenes": [
        { "file": { "path": "D:/หนัง/ก.mkv" }, "files": [{ "path": "D:\\แปลง\\ฉาก.mkv", "from": 12.5 }] },
    ]});
    let mut encoded = crate::vencode::history::Encoded {
        src: "D:\\หนัง\\ก.mkv".into(),
        path: "D:\\แปลง\\ขยาย.mkv".into(),
        ..Default::default()
    };
    encoded.result.size = 1_000_000;
    let dir = TempDir::new("cmp-open");
    let (a, b) = (
        dir.path().join("encodes.json"),
        dir.path().join("scenes.json"),
    );
    std::fs::write(&a, serde_json::to_vec(&[encoded]).unwrap()).unwrap();
    std::fs::write(&b, scenes.to_string()).unwrap();
    let origins = Origins::read(&a, &b);
    let got = opened(&films, &origins, &links());
    assert_eq!(got.base, "D:\\หนัง\\ก.mkv");
    let facts: Vec<_> = got
        .files
        .iter()
        .map(|f| (f.kind, f.sure, f.offset))
        .collect();
    assert_eq!(
        facts,
        [
            (Kind::Encoded, Sure::Known, 0.0),
            (Kind::Original, Sure::Known, 0.0),
            (Kind::Cut, Sure::Known, 12.5),
        ]
    );
    assert!(got.files[0].facts.line.ends_with("true"), "ค่าที่จดไว้ตอนแปลง");
    // เหลือแต่ไฟล์ที่ตัดมากับไฟล์ที่แปลง ไฟล์ที่ตัดบิตเรตสูงกว่าแต่มีแค่ช่วงเดียว
    let got = opened(&[films[2].clone(), films[0].clone()], &origins, &links());
    assert_eq!(got.base, "D:\\แปลง\\ขยาย.mkv");
}

#[test]
fn nothing_opens_and_nothing_breaks() {
    let got = open(
        &["ก".into(), "ข".into()],
        &Around {
            tools: Path::new(""),
            read: &|_| Err("หาไฟล์ไม่เจอ".into()),
            line: &|_, _| String::new(),
            ids: &HashMap::new(),
            origins: &Origins::default(),
            links: &links(),
        },
    );
    assert!(got.files.is_empty() && got.base.is_empty());
    assert_eq!(got.notes.len(), 2);
}

/// ไฟล์ไม่จดบิตเรตของภาพ เสียงหลายแทร็กต้องไม่ทำให้ดูเหมือนภาพดีกว่า
#[test]
fn sound_does_not_count_as_picture() {
    let mut info = (*film("ก", HD, 0).info).clone();
    info.video.bitrate = None;
    info.size = 12_500_000;
    info.audio = vec![
        AudioTrack {
            bitrate: Some(400_000),
            ..AudioTrack::default()
        };
        2
    ];
    assert_eq!(kbps(&Film::new(Arc::new(info.clone()))), 200);
    info.duration = 0.0;
    assert_eq!(kbps(&Film::new(Arc::new(info))), 0);
}

/// ไฟล์ลองของห้องลองค่า รู้ระยะเอง และชื่อคือค่าที่ลอง ไม่ใช่ชื่อไฟล์ชั่วคราว
#[test]
fn a_trial_is_named_by_its_value() {
    let (src, tried) = ("D:\\หนัง\\ก.mkv", "D:\\tmp\\lab\\0-18-0.mkv");
    let films = [film(src, HD, 9_000), film(tried, HD, 90_000)];
    let trial = crate::vencode::lab::TrialFile {
        path: tried.into(),
        src: src.into(),
        from: 612.0,
        label: "crf 18".into(),
    };
    let origins = Origins::default().with_trials(vec![trial]);
    let got = opened(&films, &origins, &links());
    assert_eq!(got.base, src);
    let file = &got.files[1];
    let seen = (file.label.as_str(), file.kind, file.sure, file.offset);
    assert_eq!(seen, ("crf 18", Kind::Encoded, Sure::Known, 612.0));
}
