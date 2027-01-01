//! เทสของ microdvd.rs (BUGS ข้อ 1526)
use super::*;
use crate::app::testkit::TempDir;

#[test]
fn only_files_without_a_rate_line_need_one() {
    assert!(lacks_rate(b"{120}{180}Hello\n"));
    assert!(lacks_rate("\u{feff}\n{0}{0}\n{5}{9}ก".as_bytes()));
    assert!(!lacks_rate(b"{1}{1}25\n{120}{180}Hello"));
    assert!(!lacks_rate(b"{1}{1}23,976\n{120}{180}Hello"));
    assert!(!lacks_rate(b"00:00:01:some other format"));
}

/// หนัง 25 เฟรมข้าง ๆ เฟรม 90000 ต้องเป็นหนึ่งชั่วโมงพอดี ไม่ใช่ 1:02:33
#[test]
fn a_film_beside_gives_the_right_time() {
    let tools = crate::app::testkit::tools();
    let t = TempDir::new("microdvd");
    let film = t.path().join("หนัง.mkv");
    let made = std::process::Command::new(tools.join("ffmpeg.exe"))
        .args([
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc=s=64x64:r=25:d=1",
            "-y",
        ])
        .arg(&film)
        .status();
    assert!(made.is_ok_and(|s| s.success()));
    let sub = t.path().join("หนัง.th.sub");
    std::fs::write(&sub, "{90000}{90050}ครบชั่วโมง\n").expect("เขียนซับ");
    let (ass, _) = super::super::bytes_of(&tools, t.path(), &sub, false, 0, 0).expect("เปิดได้");
    let ass = String::from_utf8_lossy(&ass);
    assert!(ass.contains("1:00:00.00,1:00:02.00"), "{ass}");
    let said = rate_for(&tools, &sub, &std::fs::read(&sub).expect("อ่าน")).expect("ต้องบอก");
    assert!(said.note.contains("ใช้ 25 ตามหนัง หนัง.mkv"), "{}", said.note);
    std::fs::remove_file(&film).expect("ลบหนัง");
    let alone = rate_for(&tools, &sub, b"{1}{2}x").expect("ต้องบอก");
    assert!(alone.fps.is_none() && alone.note.contains("23.976"));
}
