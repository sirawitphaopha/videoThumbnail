use super::*;
use crate::app::testkit::TempDir;

fn shipped(id: &str) -> EncodeSpec {
    let mut all = presets::all().unwrap().into_iter();
    all.find(|p| p.id == id).unwrap().spec
}

fn said(list: &[Change]) -> Vec<[&str; 3]> {
    list.iter()
        .map(|c| [c.name.as_str(), &c.from, &c.to])
        .collect()
}

#[test]
fn values_that_differ_are_named_like_the_advanced_page() {
    let dir = TempDir::new("shelf-changes");
    let none = dir.path().join("encode-presets.json");
    let mut spec = shipped("matroska-h265-hq");
    assert_eq!(
        from_preset("matroska-h265-hq", "", &spec, &none),
        Some(vec![]),
        "ไม่ได้แก้อะไร"
    );
    spec.video.rate.crf = 16.5;
    spec.video.bits = 0;
    spec.video.keys_at_chapters = true;
    spec.video.color.primaries = "bt709".into();
    spec.video.params.remove("aq-mode");
    spec.video.params.insert("preset".into(), "slower".into());
    spec.video.params.insert("tune".into(), "animation".into());
    spec.picture.short = 720;
    spec.picture.filters.noise.kind = "nlmeans".into();
    spec.fonts = false;
    let made = from_preset("", "แก้จาก Matroska H.265 HQ", &spec, &none).unwrap();
    assert_eq!(
        said(&made),
        [
            ["rate.crf", "20", "16.5"],
            ["aq-mode", "3", ""],
            ["bits", "10", ""],
            ["fonts", "1", "0"],
            ["keysAtChapters", "0", "1"],
            ["preset", "slow", "slower"],
            ["tune", "", "animation"],
            ["color.primaries", "", "bt709"],
            ["picture.filters.noise.kind", "", "nlmeans"],
            ["picture.short", "", "720"],
        ]
    );
}

/// เลขของวิธีคุมที่ไม่ได้ใช้ต่างไปก็ไม่มีผล ขึ้นมาแล้วคนอ่านเข้าใจผิด
#[test]
fn values_without_effect_are_left_out() {
    let dir = TempDir::new("shelf-changes-idle");
    let none = dir.path().join("encode-presets.json");
    let mut spec = shipped("matroska-h265-hq");
    spec.video.rate.kbps = 9000;
    spec.video.rate.passes = 1;
    spec.audio.spec.codec = "opus".into();
    let changed = |spec: &EncodeSpec| from_preset("matroska-h265-hq", "", spec, &none).unwrap();
    assert!(changed(&spec).is_empty());
    spec.video.rate.mode = "bitrate".into();
    spec.audio.mode = "convert".into();
    let made = changed(&spec);
    let names: Vec<&str> = made.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(
        names,
        [
            "rate.kbps",
            "rate.mode",
            "rate.passes",
            "audio.mode",
            "audio.spec.codec"
        ]
    );
}

#[test]
fn own_presets_are_found_and_unknown_ones_say_so() {
    let dir = TempDir::new("shelf-changes-mine");
    let file = dir.path().join("encode-presets.json");
    let mut spec = shipped("matroska-h265-hq");
    let own = mine::save(&file, None, "ของพี่", spec.clone()).unwrap();
    spec.video.rate.crf = 18.0;
    for (id, name) in [(own.id.as_str(), "ของพี่"), ("", "แก้จาก ของฉัน ของพี่")]
    {
        let made = from_preset(id, name, &spec, &file).unwrap();
        assert_eq!(said(&made), [["rate.crf", "20", "18"]], "{id:?} {name}");
    }
    assert_eq!(from_preset("mine-ลบไปแล้ว", "", &spec, &file), None);
    assert_eq!(from_preset("", "ตั้งเอง", &spec, &file), None);
    // ชุดของผู้ใช้เสีย ยังหาในชุดของโปรแกรมเจอ
    std::fs::write(&file, "เสีย").unwrap();
    let _ = std::fs::remove_file(file.with_extension("json.bak"));
    assert!(from_preset("matroska-h265-hq", "", &spec, &file).is_some());
}
