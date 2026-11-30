use super::*;

#[test]
fn trick_args_every_keyframe_named_by_time() {
    let a: Vec<String> = trick_args(Path::new("D:\\a.mkv"), Path::new("C:\\cache\\trick\\k"), "").iter().map(|x| x.to_string_lossy().to_string()).collect();
    let i = a.iter().position(|x| x == "-i").unwrap();
    let sk = a.iter().position(|x| x == "-skip_frame").unwrap();
    assert!(sk < i && a[sk + 1] == "nokey", "ถอดแค่คีย์เฟรม ตัวเลือกต้องอยู่ก่อน -i");
    assert!(a.iter().any(|x| x == "scale=-2:108:flags=fast_bilinear"));
    assert!(!a.iter().any(|x| x.contains("fps=")), "ห้ามใช้ตัวกรอง fps คีย์เฟรมที่ส่งออกมาสลับลำดับถูกทิ้งแล้วภาพผิดฉาก (BUGS ข้อ 175.101)");
    assert!(a.windows(2).any(|w| w == ["-fps_mode", "passthrough"]));
    assert!(a.windows(2).any(|w| w == ["-enc_time_base", "1:1000"]) && a.windows(2).any(|w| w == ["-frame_pts", "1"]), "ชื่อไฟล์คือเวลามิลลิวินาที");
    assert!(a.windows(2).any(|w| w == ["-threads", "3"]), "จำกัดเธรดไม่ให้คอมค้าง");
    assert!(a.last().unwrap().ends_with("%d.jpg"));
}

#[test]
fn key_changes_with_path() {
    assert_ne!(key_of(Path::new("D:\\a.mkv")), key_of(Path::new("D:\\b.mkv")));
    assert_eq!(key_of(Path::new("D:\\A.mkv")), key_of(Path::new("d:\\a.mkv")), "ที่อยู่ตัวพิมพ์ต่างกันบน Windows เป็นไฟล์เดียวกัน");
}

#[test]
fn times_sorted_from_names() {
    let d = std::env::temp_dir().join(format!("trick-times-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    for n in ["1728644.jpg", "1718216.jpg", "0.jpg", "done", "x.jpg"] { std::fs::write(d.join(n), b"1").unwrap(); }
    assert_eq!(times_of(&d), vec![0, 1718216, 1728644], "เรียงตามเวลา ข้ามไฟล์ที่ไม่ใช่ภาพ");
    let _ = std::fs::remove_dir_all(&d);
}
