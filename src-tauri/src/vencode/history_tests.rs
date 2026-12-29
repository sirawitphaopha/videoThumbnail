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

/// ไฟล์ที่รุ่นก่อนเขียนไว้ โครงเดิมจาก commit 9e81d5d7 รายการแรกเป็นแบบชั้น 1.2 ที่ยังไม่มีขอบ ซับที่ฝัง ช่วงเวลา และตัวกรองภาพ
const OLD_FILE: &str = include_str!("shelf/encodes-1.4.json");

/// ไฟล์รุ่นก่อนเปิดได้ครบ แก้แล้วบันทึก ค่าเดิมทุกช่องยังอยู่
#[test]
fn an_older_file_opens_and_keeps_every_value() {
    let dir = TempDir::new("venc-hist-old");
    let file = dir.path().join("encodes.json");
    std::fs::write(&file, OLD_FILE).unwrap();
    let all = super::all(&file).unwrap();
    assert_eq!(all.len(), 2);
    assert_eq!((all[0].title.as_str(), all[0].times), ("ดาวเหนือ", 1));
    assert_eq!(all[1].zones.len(), 1);
    assert_eq!(all[1].result.commands.len(), 2);
    for e in &all {
        assert_eq!((e.trashed, &e.before, &e.changed), (false, &None, &None));
    }
    change(&file, |all| all[0].on_shelf = true).unwrap();
    let old: serde_json::Value = serde_json::from_str(OLD_FILE).unwrap();
    let new: serde_json::Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
    for (n, before) in old.as_array().unwrap().iter().enumerate() {
        for (name, value) in before.as_object().unwrap() {
            let now = &new[n][name];
            match name.as_str() {
                "onShelf" => assert_eq!(now, &serde_json::json!(n == 0)),
                // ชั้น 1.2 ไม่มีบางช่องข้างใน เติมค่าตั้งต้นให้ ที่มีอยู่ต้องเท่าเดิม
                "spec" => assert_eq!(now["video"]["rate"], value["video"]["rate"]),
                // รุ่นหลังเพิ่มช่องแรมสูงสุด เรื่องเก่าไม่รู้จึงเป็นศูนย์ ช่องเดิมต้องเท่าเดิมทุกช่อง
                "result" => {
                    let mut want = value.clone();
                    want["ram"] = 0.into();
                    assert_eq!(now, &want, "{n} {name}");
                }
                _ => assert_eq!(now, value, "{n} {name}"),
            }
        }
    }
}

/// เอารายการแรกออกแล้วแปลงใหม่ ต้องได้ครั้งที่สาม ไม่ใช่ครั้งที่สองซ้ำกัน
#[test]
fn counting_goes_on_after_a_row_is_removed() {
    let dir = TempDir::new("venc-hist-count");
    let file = dir.path().join("encodes.json");
    let make = |id: &str| add(&file, &film(id, "D:\\ก.mkv", None), &made("x"), 0).unwrap();
    make("1");
    make("2");
    change(&file, |all| all.remove(0)).unwrap();
    make("3");
    let times: Vec<u32> = super::all(&file).unwrap().iter().map(|e| e.times).collect();
    assert_eq!(times, [2, 3]);
}

/// สั่งทำเรื่องที่เสร็จแล้วใหม่ในคิว เลขเรื่องเดิม · สองรายการเลขเดียวกัน สั่งลบหนึ่งไฟล์จะโดนสองไฟล์
#[test]
fn a_repeated_job_gets_its_own_id() {
    let dir = TempDir::new("venc-hist-ids");
    let file = dir.path().join("encodes.json");
    for path in ["E:\\ก.mkv", "E:\\ก (2).mkv", "E:\\ก (3).mkv"] {
        add(&file, &film("enc-1", "D:\\ก.mkv", None), &made(path), 0).unwrap();
    }
    let ids = |all: Vec<Encoded>| all.into_iter().map(|e| e.id).collect::<Vec<_>>();
    assert_eq!(
        ids(super::all(&file).unwrap()),
        ["enc-1", "enc-1-2", "enc-1-3"]
    );
    // ไฟล์จากรุ่นก่อนที่ซ้ำอยู่แล้ว อ่านกี่ครั้งก็ได้เลขเดิม
    let mut raw: Vec<Encoded> = jsonfile::load(&file).unwrap().data;
    for e in &mut raw {
        e.id = "enc-1".into();
    }
    std::fs::write(&file, serde_json::to_vec(&raw).unwrap()).unwrap();
    assert_eq!(
        ids(super::all(&file).unwrap()),
        ["enc-1", "enc-1-2", "enc-1-3"]
    );
}

/// จดข้อมูลของต้นฉบับกับค่าที่ต่างจากชุดไว้ตั้งแต่แปลงเสร็จ วันหลังต้นฉบับกับชุดหายไปแล้วยังรู้
#[test]
fn what_the_source_was_is_kept() {
    let dir = TempDir::new("venc-hist-facts");
    let file = dir.path().join("encodes.json");
    let mut item = film("1", "D:\\ก.mkv", None);
    item.source = Some(serde_json::json!({
        "path": "D:\\ก.mkv", "size": 9, "duration": 1.0,
        "video": { "codec": "h264", "width": 1920, "height": 1080, "bits": 8, "hdr": "", "fps": 24.0 },
        "audio": []
    }));
    item.preset = "matroska-h265-hq".into();
    add(&file, &item, &made("E:\\ก.mkv"), 7).unwrap();
    let e = super::all(&file).unwrap().remove(0);
    let before = e.before.unwrap();
    assert_eq!((before.codec.as_str(), before.width), ("h264", 1920));
    let changed = e.changed.unwrap();
    assert!(
        changed
            .iter()
            .any(|c| c.name == "preset" && c.from == "slow"),
        "{changed:?}"
    );
    assert_eq!(e.after, None);
}

#[test]
fn rows_follow_renamed_files_and_know_a_trashed_source() {
    let dir = TempDir::new("venc-hist-moved");
    let file = dir.path().join("encodes.json");
    for (id, src, path) in [
        ("1", "D:\\ก.mkv", "E:\\ก.mkv"),
        ("2", "E:\\ก.mkv", "E:\\ข.mkv"),
    ] {
        add(&file, &film(id, src, None), &made(path), 0).unwrap();
    }
    let pairs = |list: &[(&str, &str)]| {
        let pair = |(from, to): &(&str, &str)| (from.to_string(), to.to_string());
        list.iter().map(pair).collect::<Vec<_>>()
    };
    // ไม่มีรายการไหนเกี่ยว ไม่เขียนไฟล์
    let before = std::fs::read(&file).unwrap();
    assert_eq!(
        moved(&file, &pairs(&[("Z:\\อื่น.mkv", "Z:\\ใหม่.mkv")])),
        Ok(false)
    );
    assert_eq!(moved(&file, &[]), Ok(false));
    assert_eq!(std::fs::read(&file).unwrap(), before);
    // เปลี่ยนสองต่อในชุดเดียว ตามไปที่สุดท้าย
    let steps = pairs(&[("e:/ก.MKV", "E:\\พัก.mkv"), ("E:\\พัก.mkv", "E:\\ชื่อใหม่.mkv")]);
    assert_eq!(moved(&file, &steps), Ok(true));
    source_trashed(&file, "d:\\ก.mkv").unwrap();
    let all = super::all(&file).unwrap();
    assert_eq!(
        (all[0].path.as_str(), all[1].src.as_str()),
        ("E:\\ชื่อใหม่.mkv", "E:\\ชื่อใหม่.mkv")
    );
    assert_eq!((all[0].trashed, all[1].trashed), (true, false));
}

/// ใส่โปสเตอร์ให้ไฟล์ที่แปลงแล้ว ไฟล์ใหญ่ขึ้น ยังส่งลงถังขยะจากชั้นได้ ไม่ถูกมองเป็นคนละไฟล์
#[test]
fn a_file_the_app_edited_keeps_its_new_size() {
    let dir = TempDir::new("venc-hist-edited");
    let file = dir.path().join("encodes.json");
    assert_eq!(edited(&file, "E:\\ก.mkv", 5), Ok(false));
    assert!(!file.exists(), "ยังไม่เคยแปลงอะไร ไม่ต้องสร้างไฟล์");
    add(&file, &film("1", "D:\\ก.mkv", None), &made("E:\\ก.mkv"), 0).unwrap();
    assert_eq!(edited(&file, "e:/ก.mkv", 777), Ok(true));
    assert_eq!(super::all(&file).unwrap()[0].result.size, 777);
    assert_eq!(edited(&file, "e:/ก.mkv", 777), Ok(false));
}

/// คะแนนที่จดก่อนชั้น 4.2 มีแค่สองช่อง ยังเปิดได้
#[test]
fn an_older_score_still_opens() {
    let old = r#"{"kind":"vmaf","value":95.5}"#;
    let score: Score = serde_json::from_str(old).unwrap();
    assert_eq!((score.kind.as_str(), score.value), ("vmaf", 95.5));
    assert_eq!((score.low1, score.worst.len(), score.frames), (None, 0, 0));
}
