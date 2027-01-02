//! เทสตารางเลขค่ายของรหัสภายใน FANZA
use super::*;

#[test]
fn prefix_from_cids_and_cover_names() {
    assert_eq!(
        prefix_of_cid("1start00608"),
        Some(("START".into(), "1".into()))
    );
    assert_eq!(
        prefix_of_cid("118abf387"),
        Some(("ABF".into(), "118".into()))
    );
    assert_eq!(
        prefix_of_cid("h_346rebd01086"),
        Some(("REBD".into(), "h_346".into()))
    );
    assert_eq!(
        prefix_of_cid("n_707mbdd2202"),
        Some(("MBDD".into(), "n_707".into()))
    );
    assert_eq!(prefix_of_cid("snos00145"), None, "ค่ายที่ไม่มีเลขค่าย");
    assert_eq!(
        cid_of_cover_name("1start290pl.jpg").as_deref(),
        Some("1start290")
    );
    assert_eq!(
        cid_of_cover_name("mida882pl (1).jpg").as_deref(),
        Some("mida882")
    );
    assert_eq!(
        cid_of_cover_name("ipzz942jp-3.jpg").as_deref(),
        Some("ipzz942")
    );
    // วันที่โหลดติดหน้ารหัสไม่ใช่เลขค่าย เลขค่ายจริงยังเรียนได้
    for name in ["1007mide472.mp4", "0826chn083.avi", "1231abp383FHD.mp4"] {
        assert_eq!(prefix_of_name(name), None, "{name}");
    }
    assert_eq!(
        prefix_of_name("1start290pl.jpg"),
        Some(("START".into(), "1".into()))
    );
    // รายชื่อตั้งต้นไม่ซ้ำ และทุกเลขค่ายแยกกลับได้
    for (l, p, _) in SEED {
        assert_eq!(SEED.iter().filter(|(x, _, _)| x == l).count(), 1, "{l} ซ้ำ");
        assert_eq!(
            prefix_of_cid(&format!("{p}{}00123", l.to_ascii_lowercase())),
            Some((l.to_string(), p.to_string()))
        );
    }
}

fn learned(prefix: &str, source: &str) -> Learned {
    Learned {
        prefix: prefix.into(),
        source: source.into(),
        at: "1".into(),
    }
}

/// ชื่อไฟล์แปลกไฟล์เดียวต้องไม่ทับเลขที่ถูก เว็บยืนยันแล้วถึงทับได้ (BUGS ข้อ 1526)
#[test]
fn a_file_name_never_beats_what_is_known() {
    let mut map = BTreeMap::new();
    let item = |l: &str, p: &str| BTreeMap::from([(l.to_string(), p.to_string())]);
    assert!(take_in(&mut map, &item("ABP", "77"), Told::FilmName).is_empty());
    assert_eq!(best(&map, "ABP").as_deref(), Some("118"));
    assert_eq!(
        take_in(&mut map, &item("mide", "9"), Told::CoverFolder),
        ["MIDE 9"]
    );
    assert!(
        take_in(&mut map, &item("MIDE", "8"), Told::FilmName).is_empty(),
        "เดาทับที่เดาไม่ได้"
    );
    assert!(
        take_in(&mut map, &item("MIDE", "9"), Told::FilmName).is_empty(),
        "ของเดิมไม่จดซ้ำ"
    );
    assert_eq!(take_in(&mut map, &item("MIDE", "2"), Told::R18), ["MIDE 2"]);
    assert!(
        take_in(&mut map, &item("MIDE", "2"), Told::R18).is_empty(),
        "เว็บยืนยันเลขเดิมซ้ำ ไม่มีอะไรให้เขียนลงดิสก์"
    );
    assert_eq!(
        take_in(&mut map, &item("ABP", "77"), Told::BoxCover),
        ["ABP 77"]
    );
    assert_eq!(best(&map, "ABP").as_deref(), Some("77"));
}

/// วันที่กับปีไม่ใช่เลขค่าย ทุกทางที่เรียนจากชื่อไฟล์ และของที่รุ่นก่อนจำผิดไว้แล้ว (BUGS ข้อ 1526)
#[test]
fn dates_are_never_a_prefix() {
    let names = [
        "1007mide472.jpg",
        "2023abp123.mp4",
        "1999xyz001pl.jpg",
        "118abf387pl.jpg",
    ];
    assert_eq!(
        told_by(names),
        BTreeMap::from([("ABF".into(), "118".into())])
    );
    let old = BTreeMap::from([
        ("MIDE".to_string(), learned("1007", "โฟลเดอร์รูปปก")),
        ("ABP".to_string(), learned("2023", "ชื่อไฟล์")),
        ("QQQ".to_string(), learned("55", "ชื่อไฟล์")),
    ]);
    assert_eq!(best(&old, "MIDE"), None);
    assert_eq!(best(&old, "ABP").as_deref(), Some("118"));
    assert_eq!(best(&old, "QQQ").as_deref(), Some("55"));
}

/// ลบเลขที่จำผิดแล้วชื่อไฟล์เดิมสอนกลับมาไม่ได้ เว็บยืนยันถึงจดใหม่ (BUGS ข้อ 1526)
#[test]
fn a_deleted_prefix_stays_deleted() {
    let item = BTreeMap::from([("QQQ".to_string(), "55".to_string())]);
    let mut map = BTreeMap::new();
    take_in(&mut map, &item, Told::FilmName);
    assert!(forget(&mut map, "QQQ") && !forget(&mut map, "ไม่มี"));
    assert_eq!(best(&map, "QQQ"), None);
    assert!(take_in(&mut map, &item, Told::FilmName).is_empty());
    assert_eq!(take_in(&mut map, &item, Told::R18), ["QQQ 55"]);
}

/// แกะรหัสทั้งคลังซ้ำโดยไม่มีอะไรใหม่ ไฟล์เลขค่ายกับไฟล์สำรองต้องไม่ถูกเขียน · มีของใหม่ถึงเขียน (AUDIT รอบ 1 ข้อ 40 · BUGS ข้อ 1532)
#[test]
fn nothing_new_writes_nothing() {
    let dir = crate::app::testkit::TempDir::new("prefix-write");
    let file = dir.path().join("prefix.json");
    let learn = |label: &str, prefix: &str| {
        let item = BTreeMap::from([(label.to_string(), prefix.to_string())]);
        learn_at(&file, &item, Told::FilmName)
    };
    assert_eq!(learn("QQQ", "55"), ["QQQ 55"]);
    let old = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000_000);
    let stamp = || std::fs::metadata(&file).unwrap().modified().unwrap();
    let f = std::fs::File::options().write(true).open(&file).unwrap();
    f.set_modified(old).unwrap();
    drop(f);
    assert!(learn("QQQ", "55").is_empty());
    assert_eq!(stamp(), old, "ไม่มีอะไรใหม่ต้องไม่เขียน");
    assert!(!file.with_extension("json.bak").exists());
    assert_eq!(learn("WWW", "66"), ["WWW 66"]);
    assert_ne!(stamp(), old);
}
