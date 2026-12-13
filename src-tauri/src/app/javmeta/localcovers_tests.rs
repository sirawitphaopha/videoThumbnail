//! เทสของ localcovers.rs (BUGS ข้อ 562) · แยกจากไฟล์โค้ดตามกฎวางไฟล์
use super::collect_images;

/// ข้อ 562 ลึกหนึ่งชั้น · นามสกุลตัวใหญ่ · โฟลเดอร์แม่กับลูกคู่กันไม่คืนซ้ำ
#[test]
fn collect_images_depth_case_and_dedupe() {
    let d = std::env::temp_dir().join(format!("ms-localcovers-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(d.join("a").join("b")).expect("สร้างโฟลเดอร์ทดสอบ");
    std::fs::write(d.join("top.JPG"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("a").join("one.jpg"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("a").join("b").join("deep.jpg"), b"x").expect("เขียนไฟล์");
    std::fs::write(d.join("note.txt"), b"x").expect("เขียนไฟล์");
    let root = d.to_string_lossy().to_string();
    let sub = d.join("a").to_string_lossy().to_string();
    let names: Vec<String> = collect_images(&[root, sub, "  ".into()])
        .iter()
        .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string()))
        .collect();
    assert_eq!(
        names.iter().filter(|n| *n == "one.jpg").count(),
        1,
        "แม่กับลูกคู่กันไม่ซ้ำ"
    );
    assert!(names.contains(&"top.JPG".to_string()), "นามสกุลตัวใหญ่");
    assert_eq!(
        names.iter().filter(|n| *n == "deep.jpg").count(),
        1,
        "ได้จากโฟลเดอร์ลูกที่ลึกหนึ่งชั้นครั้งเดียว"
    );
    assert!(!names.contains(&"note.txt".to_string()));
    let only_root: Vec<String> = collect_images(&[d.to_string_lossy().to_string()])
        .iter()
        .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().to_string()))
        .collect();
    assert!(!only_root.contains(&"deep.jpg".to_string()), "ลึกสองชั้นไม่ดึง");
    let _ = std::fs::remove_dir_all(&d);
}
