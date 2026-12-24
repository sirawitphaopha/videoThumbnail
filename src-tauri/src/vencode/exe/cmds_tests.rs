use super::super::testkit::{ALL, around, enlist, real};
use super::*;
use crate::app::testkit::{TempDir, tools};

/// ตัวที่แนบมาก่อนหนึ่งแถวต่อชนิด แล้วตามด้วยตัวที่เพิ่ม · รูปคำตอบตรงกับที่หน้าจออ่าน
#[test]
fn the_table_starts_with_the_bundled_encoders() {
    let dir = TempDir::new("venc-exe-cmds");
    let path = dir.path().join("a.exe");
    std::fs::write(&path, "ก").unwrap();
    let set = EncodeSet {
        exes: vec![enlist("x265", &path, "x265", &["auto-aq"])],
        ..EncodeSet::default()
    };
    std::fs::remove_file(&path).unwrap();
    let all = rows(&tools(), &set);
    let kinds: Vec<&str> = all.iter().map(|r| r.exe.codec.as_str()).collect();
    assert_eq!(
        kinds,
        ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc", "x265"]
    );
    let json = serde_json::to_value(&all).unwrap();
    assert_eq!(json[1]["state"], "bundled");
    assert_eq!(json[1]["exe"]["id"], "");
    assert_eq!(json[1]["exe"]["name"], "ffmpeg");
    let version = json[1]["exe"]["version"].as_str().unwrap();
    let digits = |c: char| c.is_ascii_digit() || c == '.';
    assert!(
        !version.is_empty() && version.chars().all(digits),
        "{version}"
    );
    assert_eq!(json[1]["why"], "");
    assert!(json[5]["why"].as_str().unwrap().starts_with("H.266"));
    assert_eq!(json[6]["state"], "gone");
    assert_eq!(json[6]["exe"]["mod"], false);
    assert_eq!(json[6]["exe"]["adds"][0], "auto-aq");
    assert!(json[6]["why"].as_str().unwrap().contains("ไม่เจอ"));
}

/// ค่าที่ตัวที่แนบมีแต่ตัวนี้ไม่มี หน้าจอต้องรู้ล่วงหน้าถึงจะทำแถวจางได้ ไม่ใช่ปล่อยให้ตั้งแล้วขึ้นแดง
#[test]
fn each_row_says_what_it_lacks() {
    let dir = TempDir::new("venc-exe-cmds");
    let path = dir.path().join("a.exe");
    std::fs::write(&path, "ก").unwrap();
    let set = EncodeSet {
        exes: vec![
            enlist("aom", &path, "aomenc", &[]),
            enlist("x265", &path, "x265", &[]),
        ],
        ..EncodeSet::default()
    };
    let json = serde_json::to_value(rows(&tools(), &set)).unwrap();
    assert_eq!(json[6]["lacks"], serde_json::json!(["force-max-q"]));
    // ไม่ขาดอะไรไม่มีช่องนี้เลย ทั้งตัวที่แนบและตัวที่เพิ่ม
    assert!(json[3].get("lacks").is_none() && json[7].get("lacks").is_none());
}

/// 🔴 บันทึกไม่ได้คือไม่ได้เพิ่ม รายชื่อในหน่วยความจำต้องเหมือนเดิม
#[test]
fn a_list_that_cannot_be_saved_does_not_change() {
    let dir = TempDir::new("venc-exe-cmds");
    let good = SettingsStore::load(dir.path().join("settings.json"));
    let add = |set: &mut EncodeSet| {
        set.exes.push(EncoderExe::default());
        Ok(())
    };
    change(&good, add).unwrap();
    assert_eq!(good.current.lock().unwrap().encode.exes.len(), 1);
    let again = SettingsStore::load(dir.path().join("settings.json"));
    assert_eq!(again.current.lock().unwrap().encode.exes.len(), 1);
    // โฟลเดอร์ปลายทางเป็นไฟล์ เขียนไม่ได้แน่นอน
    let wall = dir.path().join("กำแพง");
    std::fs::write(&wall, "").unwrap();
    let bad = SettingsStore::load(wall.join("settings.json"));
    assert!(change(&bad, add).is_err());
    assert!(bad.current.lock().unwrap().encode.exes.is_empty());
}

/// อ่านรุ่นแล้วลองครบทั้งสองบิตในคำสั่งเดียว บอกทีละขั้น
#[test]
fn examining_reports_each_step() {
    let (_, path, name, _) = ALL[3];
    let Some(path) = real(path) else { return };
    let said = std::cell::RefCell::new(vec![]);
    let who = around(&|| false, |cx| {
        let emit = |s: Step| said.borrow_mut().push(s.phase);
        examine(&path, &Ctx { emit: &emit, ..*cx })
    });
    assert_eq!(who.unwrap().name, name);
    assert_eq!(
        said.into_inner(),
        [
            "กำลังอ่านรุ่นของ x265.exe".to_string(),
            format!("กำลังลองเข้ารหัสภาพ 8 บิตด้วย {name}"),
            format!("กำลังลองเข้ารหัสภาพ 10 บิตด้วย {name}"),
        ]
    );
}
