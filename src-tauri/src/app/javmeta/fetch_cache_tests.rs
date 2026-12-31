//! เทสของ fetch_cache.rs (BUGS ข้อ 549) · แยกจากไฟล์โค้ดตามกฎวางไฟล์
use super::{CacheInfo, clear_in, drop_in, info_in};

/// ข้อ 549 นับและลบไฟล์ในแคชกับปกครบ · รูปนักแสดงกับโฟลเดอร์อื่นไม่ถูกแตะ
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
            files: 4,
            bytes: 18
        },
        "รูปนักแสดงไม่นับ"
    );
    assert_eq!(clear_in(&dir), (4, 0));
    assert_eq!(info_in(&dir), CacheInfo { files: 0, bytes: 0 });
    assert!(
        dir.join("webview_profile").join("keep.db").is_file(),
        "โฟลเดอร์อื่นไม่ถูกแตะ"
    );
    assert!(
        dir.join("actresses").join("p.jpg").is_file(),
        "รูปนักแสดงเป็นของถาวร ห้ามลบ"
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
    ] {
        let f = std::fs::File::create(dir.join(format!("{name}.json"))).expect("เขียนไฟล์");
        f.set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(secs))
            .expect("ตั้งเวลา");
    }
    let codes = [" abc-1", "ABC-2", "ABC-9", ""].map(String::from);
    assert_eq!(drop_in(&dir, &codes, start), Ok(1));
    let has = |n: &str| dir.join(format!("{n}.json")).is_file();
    assert_eq!(
        (has("ABC-1"), has("ABC-2"), has("ABC-3")),
        (false, true, true)
    );
    let _ = std::fs::remove_dir_all(&dir);
}
