//! เทสของ drives.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn groups_folders_by_drive_and_skips_missing() {
    let tmp = std::env::temp_dir();
    let a = tmp.join(format!("ชั้นหนัง-ไดรฟ์-ก-{}", std::process::id()));
    let b = tmp.join(format!("ชั้นหนัง-ไดรฟ์-ข-{}", std::process::id()));
    std::fs::create_dir_all(&a).unwrap();
    std::fs::create_dir_all(&b).unwrap();
    let fa = a.to_string_lossy().to_string();
    let fb = b.to_string_lossy().to_string();
    let gone = "Q:\\ไม่มีไดรฟ์นี้\\หนัง".to_string();
    let ds = drives_for(&[fa.clone(), gone, fb.clone()], Some(&tmp));
    assert_eq!(
        ds.len(),
        1,
        "สองโฟลเดอร์ไดรฟ์เดียวกันกับไดรฟ์ของโปรแกรมรวมเป็นแถวเดียว ไดรฟ์ที่ไม่มีข้ามไป"
    );
    assert_eq!(ds[0].folders, vec![fa, fb]);
    assert!(ds[0].app);
    assert!(ds[0].total > 0 && ds[0].free <= ds[0].total);
    assert!(ds[0].root.ends_with('\\'));
    let _ = std::fs::remove_dir_all(&a);
    let _ = std::fs::remove_dir_all(&b);
}

#[test]
fn detects_disk_full_errors() {
    assert!(is_disk_full(&std::io::Error::from_raw_os_error(112)));
    assert!(is_disk_full(&std::io::Error::from_raw_os_error(39)));
    assert!(!is_disk_full(&std::io::Error::from_raw_os_error(5)));
}

/// โฟลเดอร์ของคลังหนังผู้ใหญ่ต้องเปิดได้เหมือนกัน · โฟลเดอร์นอกรายการเปิดไม่ได้ (BUGS ข้อ 1526)
#[test]
fn adult_film_folders_open_too() {
    let set = crate::app::store::Settings {
        folders: vec![r"D:\หนัง".into()],
        adult_folders: vec![r"E:\ผู้ใหญ่".into()],
        ..Default::default()
    };
    assert!(is_film_folder(&set, r"d:\หนัง\"));
    assert!(is_film_folder(&set, "E:/ผู้ใหญ่"));
    assert!(!is_film_folder(&set, r"C:\Windows"));
}

/// บันทึกไม่ได้ต้องบอกเหตุเป็นภาษาไทย ไดรฟ์เต็มบอกว่าไดรฟ์ไหน (BUGS ข้อ 1534)
#[test]
fn a_failed_save_says_why_in_thai() {
    let file = Path::new("C:\\ข้อมูล\\library.json");
    let said = |code: i32| {
        write_failed(
            "บันทึกไม่สำเร็จ",
            file,
            &std::io::Error::from_raw_os_error(code),
        )
    };
    assert!(said(112).contains("ไดรฟ์ C เต็ม"), "{}", said(112));
    assert!(said(5).contains("Windows ไม่อนุญาต"), "{}", said(5));
    let full = std::io::Error::from_raw_os_error(39);
    assert_eq!(write_failed_code("x", file, &full), "DISK_FULL:C");
}
