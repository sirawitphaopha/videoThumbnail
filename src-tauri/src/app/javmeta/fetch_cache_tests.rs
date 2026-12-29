//! เทสของ fetch_cache.rs (BUGS ข้อ 549) · แยกจากไฟล์โค้ดตามกฎวางไฟล์
use super::{CacheInfo, clear_in, info_in};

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
