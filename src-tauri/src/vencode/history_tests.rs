use super::*;
use crate::app::testkit::TempDir;
use crate::vencode::spec::{EncodeJob, Zone};

fn film(id: &str, src: &str, movie: Option<&str>) -> EncodeItem {
    EncodeItem {
        id: id.into(),
        title: "ดาวเหนือ".into(),
        movie: movie.map(Into::into),
        job: EncodeJob {
            src: src.into(),
            cut: Some([1.0, 2.0]),
            zones: vec![Zone {
                from: 1.0,
                to: 1.5,
                mode: "qp".into(),
                value: 30.0,
            }],
            ..EncodeJob::default()
        },
        ..EncodeItem::default()
    }
}

fn made(path: &str) -> EncodeResult {
    EncodeResult {
        path: path.into(),
        size: 5,
        src_size: 9,
        ..EncodeResult::default()
    }
}

/// นับครั้งตามเรื่อง ไม่ใช่ตามไฟล์ ย้ายที่แล้วยังเรื่องเดิม
#[test]
fn each_film_is_counted() {
    let dir = TempDir::new("venc-hist");
    let file = dir.path().join("encodes.json");
    for (id, src, movie) in [
        ("1", "D:\\a.mkv", Some("m1")),
        ("2", "D:\\b.mkv", None),
        ("3", "E:\\ย้ายแล้ว.mkv", Some("m1")),
        ("4", "d:\\B.MKV", None),
    ] {
        add(&file, &film(id, src, movie), &made("D:\\ใหม่.mkv"), 7).unwrap();
    }
    let all: Vec<Encoded> = jsonfile::load(&file).unwrap().data;
    let times: Vec<u32> = all.iter().map(|e| e.times).collect();
    assert_eq!(times, [1, 1, 2, 2]);
    let raw: serde_json::Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
    let keys = raw[0].as_object().unwrap();
    for key in [
        "id",
        "src",
        "srcSize",
        "movie",
        "adult",
        "title",
        "path",
        "spec",
        "preset",
        "presetName",
        "result",
        "at",
        "times",
        "onShelf",
        "cut",
        "tracks",
    ] {
        assert!(keys.contains_key(key), "ไม่มีช่อง {key}");
    }
    assert_eq!((&raw[0]["srcSize"], &raw[0]["at"]), (&9.into(), &7.into()));
    assert_eq!(raw[0]["onShelf"], false);
    assert_eq!(
        raw[0]["zones"][0]["value"], 30.0,
        "ช่วงเวลาเป็นค่าที่ใช้จริงของเรื่องนี้"
    );
    // รายการจากรุ่นที่ยังไม่มีช่วงเวลา
    let old: Encoded = serde_json::from_str(r#"{ "id": "1", "cut": null }"#).unwrap();
    assert!(old.zones.is_empty());
}

/// เสร็จพร้อมกันหลายเรื่อง ไม่มีเรื่องไหนหาย
#[test]
fn finishing_together_loses_nothing() {
    let dir = TempDir::new("venc-hist-many");
    let file = dir.path().join("encodes.json");
    std::thread::scope(|s| {
        for n in 0..8 {
            let file = &file;
            s.spawn(move || {
                let src = format!("D:\\{n}.mkv");
                add(file, &film(&n.to_string(), &src, None), &made("x"), 0).unwrap();
            });
        }
    });
    let all: Vec<Encoded> = jsonfile::load(&file).unwrap().data;
    assert_eq!(all.len(), 8);
}

/// ไฟล์เสียไม่ถูกเขียนทับ คิวยังเดินต่อ แล้วบอกในผลของเรื่องนั้น
#[test]
fn a_broken_file_is_not_overwritten() {
    use crate::vencode::queue::testkit::bench;
    let b = bench("venc-hist-broken");
    let file = b.dir.path().join("encodes.json");
    std::fs::write(&file, "[ เสีย").unwrap();
    b.add(&["a"]);
    b.queue.start(None).unwrap();
    b.until_idle();
    assert_eq!(b.states(), "a done");
    let notes = b.queue.view().items[0].result.clone().unwrap().notes;
    assert!(notes[0].contains("จดลงรายการไฟล์ที่แปลงแล้วไม่ได้"), "{notes:?}");
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "[ เสีย");
}
