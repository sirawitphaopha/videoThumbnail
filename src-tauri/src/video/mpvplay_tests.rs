//! เทสของ mpvplay.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::open::{long_arg, mpv_reason};

/// ทุกรหัสใน mpv_error ของ client.h (vendor/mpv) มีประโยคไทย ไม่ขึ้นแค่รหัส (BUGS ข้อ 150)
#[test]
fn mpv_codes_in_thai() {
    for c in -19..=-1 {
        let s = mpv_reason(c);
        assert!(!s.contains("รหัส"), "{c} {s}");
    }
    assert!(mpv_reason(-13).starts_with("mpv เปิดไฟล์ไม่ได้"));
    assert!(mpv_reason(-20).contains("ตอบรหัส -20"));
}

/// ชื่อหนังยาวจนที่อยู่เกิน 260 ตัวอักษร mpv เปิดไม่ได้ ต้องเติมคำนำหน้า · ที่อยู่สั้นกับซับในหน่วยความจำไม่แตะ (BUGS ข้อ 704)
#[test]
fn long_movie_path_gets_windows_prefix() {
    let long = format!(r"D:\AV\{}.mp4", "a".repeat(260));
    assert_eq!(long_arg(&long), format!(r"\\?\{long}"));
    assert_eq!(long_arg(&long.replace('\\', "/")), format!(r"\\?\{long}"));
    assert_eq!(long_arg(&long_arg(&long)), long_arg(&long), "เติมแล้วไม่เติมซ้ำ");
    let share = format!(r"\\nas\หนัง\{}.mkv", "ก".repeat(250));
    assert_eq!(long_arg(&share), format!(r"\\?\UNC\{}", &share[2..]));
    assert_eq!(long_arg(r"D:\หนัง\สั้น.mkv"), r"D:\หนัง\สั้น.mkv");
    let sub = format!("memory://{}", "x".repeat(400));
    assert_eq!(long_arg(&sub), sub);
}
