//! เทสบรรทัดคำสั่ง (BUGS ข้อ 1171)
use super::*;

fn args(line: &[&str]) -> Vec<String> {
    let exe = ["medikammer.exe"];
    exe.iter().chain(line).map(ToString::to_string).collect()
}

#[test]
fn opening_the_program_normally_asks_nothing() {
    let here = std::env::temp_dir();
    assert_eq!(read(&args(&[]), &here), None);
    assert_eq!(read(&[], &here), None);
    assert_eq!(read(&args(&["D:\\a.mkv"]), &here), None);
}

#[test]
fn files_folders_and_options_are_read_from_where_the_user_stands() {
    let dir =
        std::env::temp_dir().join(format!("mk-line-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(dir.join("โฟลเดอร์ หนัง")).unwrap();
    std::fs::write(dir.join("a & b.mkv"), b"x").unwrap();
    let ask = read(
        &args(&[
            "--encode",
            "a & b.mkv",
            "โฟลเดอร์ หนัง",
            "--preset",
            "ดูที่ทีวี",
            "--out",
            "ออก",
            "--start",
        ]),
        &dir,
    );
    let want = Ask {
        files: vec![dir.join("a & b.mkv"), dir.join("โฟลเดอร์ หนัง")],
        preset: "ดูที่ทีวี".into(),
        out: Some(dir.join("ออก")),
        start: true,
    };
    std::fs::remove_dir_all(&dir).unwrap();
    assert_eq!(ask, Some(Ok(want)));
}

#[test]
fn wrong_lines_say_what_is_wrong() {
    let here = std::env::temp_dir();
    let why = |line: &[&str]| read(&args(line), &here).unwrap().unwrap_err();
    assert!(why(&["--encode"]).contains("--encode"));
    assert!(why(&["--encode", "--start"]).contains("--encode"));
    assert!(why(&["--encode", "ไม่มีจริง.mkv"]).contains("ไม่มีจริง.mkv"));
    assert!(why(&["--encode", ".", "--preset"]).contains("ชื่อชุด"));
    assert!(why(&["--encode", ".", "--delete"]).contains("--delete"));
}
