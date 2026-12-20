//! ข้อความในนี้ตัดจากผลจริงของ MediaInfo 26.12 กับไฟล์ที่สร้างเอง E-AC-3 สองรายการในแทร็กเดียว ตามด้วย FLAC (BUGS ข้อ 730.2)
use super::super::fileinfo::parse;
use super::audio_tracks;
use serde_json::{Value, json};

const MKV: &str = "General\nFormat : Matroska\n\nAudio #1\nID : 1-1\nFormat : E-AC-3\nChannel(s) : 2 channels\nLanguage : English\n\n\
Audio #2\nID : 1-2\nFormat : E-AC-3\nChannel(s) : 6 channels\nLanguage : English\n\nAudio #3\nID : 2\nFormat : FLAC\nChannel(s) : 2 channels\n\nText\nID : 3\nFormat : ASS\n";

#[test]
fn programs_of_one_track_stay_one_section() {
    let s = parse(MKV);
    let heads: Vec<(&str, Option<&str>)> = s
        .iter()
        .map(|x| (x.title.as_str(), x.ext.as_deref()))
        .collect();
    assert_eq!(
        heads,
        [
            ("General", None),
            ("Audio #1", Some("eac3")),
            ("Audio #2", Some("flac")),
            ("Text", Some("ass"))
        ]
    );
    let want = [
        ("ID", "1"),
        ("Format", "E-AC-3"),
        ("Channel(s)", "2 channels"),
        ("Language", "English"),
        ("Program 2 Channel(s)", "6 channels"),
    ];
    assert_eq!(s[1].rows, want.map(|(k, v)| (k.to_string(), v.to_string())));
}

#[test]
fn programs_in_transport_stream_and_raw_file() {
    let ts = "General\nFormat : MPEG-TS\n\nAudio #1\nID : 256 (0x100)-1\nFormat : E-AC-3\n\nAudio #2\nID : 256 (0x100)-2\nFormat : E-AC-3\n\n\
Audio #3\nID : 257 (0x101)-1\nFormat : E-AC-3\n\nAudio #4\nID : 257 (0x101)-2\nFormat : E-AC-3\n";
    assert_eq!(
        parse(ts)
            .iter()
            .map(|x| x.title.as_str())
            .collect::<Vec<_>>(),
        ["General", "Audio #1", "Audio #2"]
    );
    let raw = "General\nFormat : E-AC-3\n\nAudio #1\nID : 1\nFormat : E-AC-3\n\nAudio #2\nID : 2\nFormat : E-AC-3\n";
    assert_eq!(
        parse(raw)
            .iter()
            .map(|x| x.title.as_str())
            .collect::<Vec<_>>(),
        ["General", "Audio"]
    );
}

/// แทร็กคนละแทร็กต้องไม่ถูกรวม · เสียง DVD มีขีดในรหัสเหมือนกันแต่เป็นคนละแทร็ก
#[test]
fn separate_tracks_are_kept() {
    let mkv = "General\nFormat : Matroska\n\nAudio #1\nID : 2\nFormat : E-AC-3\n\nAudio #2\nID : 3\nFormat : E-AC-3\n";
    assert_eq!(parse(mkv).len(), 3);
    let dvd = "General\nFormat : MPEG-PS\n\nAudio #1\nID : 189 (0xBD)-128 (0x80)\nFormat : AC-3\n\nAudio #2\nID : 189 (0xBD)-129 (0x81)\nFormat : AC-3\n";
    assert_eq!(parse(dvd).len(), 3);
}

#[test]
fn json_audio_follows_file_tracks() {
    let a = |id: &str, f: &str| json!({ "@type": "Audio", "ID": id, "Format": f });
    let general = |f: &str| json!({ "@type": "General", "Format": f });
    let formats = |t: &[Value]| {
        audio_tracks(t)
            .iter()
            .map(|x| x["ID"].as_str().unwrap_or("").to_string())
            .collect::<Vec<_>>()
    };
    assert_eq!(
        formats(&[
            general("Matroska"),
            a("1-1", "E-AC-3"),
            a("1-2", "E-AC-3"),
            a("2", "FLAC")
        ]),
        ["1-1", "2"]
    );
    assert_eq!(
        formats(&[
            general("MPEG-PS"),
            a("189-128", "AC-3"),
            a("189-129", "AC-3")
        ]),
        ["189-128", "189-129"]
    );
    assert_eq!(
        formats(&[general("E-AC-3"), a("1", "E-AC-3"), a("2", "E-AC-3")]),
        ["1"]
    );
}
