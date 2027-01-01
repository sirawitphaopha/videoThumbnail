//! เทสของ fetch_cache.rs (BUGS ข้อ 549) · แยกจากไฟล์โค้ดตามกฎวางไฟล์
use super::{CacheInfo, clear_in, drop_in, info_in};

/// ข้อ 549 นับและลบไฟล์ในแคชกับปกครบ · รูปนักแสดง รูปสันกล่อง (ข้อ 1520) กับโฟลเดอร์อื่นไม่ถูกแตะ
#[test]
fn cache_info_and_clear_cover_all_subfolders() {
    let dir = std::env::temp_dir().join(format!("ms-cache-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    for sub in ["covers", "latest", "spines", "actresses", "webview_profile"] {
        std::fs::create_dir_all(dir.join(sub)).expect("สร้างโฟลเดอร์ทดสอบ");
    }
    std::fs::write(dir.join("a.json"), b"12345").expect("เขียนไฟล์");
    std::fs::write(dir.join("covers").join("c.jpg"), b"123").expect("เขียนไฟล์");
    std::fs::write(dir.join("latest").join("l.jpg"), b"1234").expect("เขียนไฟล์");
    std::fs::write(dir.join("spines").join("s.jpg"), b"123456").expect("เขียนไฟล์");
    std::fs::write(dir.join("actresses").join("p.jpg"), b"12").expect("เขียนไฟล์");
    std::fs::write(dir.join("webview_profile").join("keep.db"), b"1").expect("เขียนไฟล์");
    assert_eq!(
        info_in(&dir),
        CacheInfo {
            files: 3,
            bytes: 12
        },
        "รูปนักแสดงกับรูปสันกล่องไม่นับ"
    );
    assert_eq!(clear_in(&dir), (3, 0));
    assert_eq!(info_in(&dir), CacheInfo { files: 0, bytes: 0 });
    assert!(
        dir.join("webview_profile").join("keep.db").is_file(),
        "โฟลเดอร์อื่นไม่ถูกแตะ"
    );
    assert!(
        dir.join("actresses").join("p.jpg").is_file(),
        "รูปนักแสดงเป็นของถาวร ห้ามลบ"
    );
    assert!(
        dir.join("spines").join("s.jpg").is_file(),
        "รูปสันกล่องเป็นของในคลัง ห้ามลบ"
    );
    let _ = std::fs::remove_dir_all(&dir);
}

/// ข้อ 1448 ยกเลิกการดึง ลบเฉพาะคำตอบที่เขียนในรอบนี้ของรหัสที่สั่ง ของรอบก่อนกับรหัสอื่นอยู่ครบ
#[test]
fn drop_in_removes_only_this_round() {
    let dir = std::env::temp_dir().join(format!("ms-drop-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("สร้างโฟลเดอร์ทดสอบ");
    let start = std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000);
    for (name, secs) in [
        ("ABC-1", 1_000_005),
        ("ABC-2", 999_990),
        ("ABC-3", 1_000_005),
        ("ABC-1~1Pondo", 1_000_005),
        ("ABC-11", 1_000_005),
    ] {
        let f = std::fs::File::create(dir.join(format!("{name}.json"))).expect("เขียนไฟล์");
        f.set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(secs))
            .expect("ตั้งเวลา");
    }
    let codes = [" abc-1", "ABC-2", "ABC-9", ""].map(String::from);
    assert_eq!(drop_in(&dir, &codes, start), Ok(2), "รวมคำตอบที่แยกตามค่าย");
    let has = |n: &str| dir.join(format!("{n}.json")).is_file();
    assert_eq!(
        (has("ABC-1"), has("ABC-2"), has("ABC-3")),
        (false, true, true)
    );
    assert!(!has("ABC-1~1Pondo") && has("ABC-11"));
    let _ = std::fs::remove_dir_all(&dir);
}

/// ข้อ 1518 ประวัตินักแสดงกับผลทดสอบเว็บอยู่โฟลเดอร์เดียวกับแคช ล้างแคชแล้วต้องอยู่ครบทั้งไฟล์จริงและสำรอง
#[test]
fn clearing_keeps_profiles_and_site_health() {
    let dir = crate::app::testkit::TempDir::new("cache-keep");
    let lasting = [
        "actress_profiles.json",
        "actress_profiles.json.bak",
        "site_health.json",
        "site_health.json.bak",
    ];
    for name in lasting.iter().chain(&["ABC-001.json"]) {
        std::fs::write(dir.path().join(name), b"{}").expect("เขียนไฟล์");
    }
    assert_eq!(info_in(dir.path()).files, 1, "นับเฉพาะของที่ลบได้");
    assert_eq!(clear_in(dir.path()), (1, 0));
    for name in lasting {
        assert!(dir.path().join(name).is_file(), "{name} หาย");
    }
    assert!(!dir.path().join("ABC-001.json").exists());
}

/// ทะเบียนที่วางในโฟลเดอร์แคชต้องอยู่ในรายชื่อห้ามลบ · เขียนชื่อไฟล์ต่อท้าย cache_dir ตรง ๆ คือลืมใส่รายชื่อ
#[test]
fn every_registry_in_the_cache_folder_is_listed() {
    let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/app/javmeta");
    let mut loose = vec![];
    for e in std::fs::read_dir(src).expect("อ่านโฟลเดอร์โค้ด").flatten()
    {
        let name = e.file_name().to_string_lossy().to_string();
        if !name.ends_with(".rs") || name.ends_with("_tests.rs") {
            continue;
        }
        let text = std::fs::read_to_string(e.path()).expect("อ่านโค้ด");
        let flat: String = text.split_whitespace().collect();
        for part in flat.split("cache_dir(").skip(1) {
            let call: String = part.chars().take(60).collect();
            if call
                .split(';')
                .next()
                .is_some_and(|c| c.contains(".join(\"") && c.contains(".json\""))
            {
                loose.push(format!("{name} {call}"));
            }
        }
    }
    assert!(loose.is_empty(), "{loose:?}");
}
