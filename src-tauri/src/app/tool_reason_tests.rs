//! ชื่อหนังต้องไม่ทำให้แปลสาเหตุผิด (BUGS ข้อ 1534)
use super::*;

fn why(line: &str) -> String {
    explain_fail("ffprobe", &tool_lines(line), None).why
}

#[test]
fn a_film_named_corrupt_that_is_gone_is_not_a_broken_film() {
    for line in [
        r"D:\หนัง\Corrupt.mkv: No such file or directory",
        r"D:\หนัง\The Premature Burial (1962).mkv: No such file or directory",
        r"\\?\D:\หนัง\Corrupt.mkv: No such file or directory",
        r"\\nas\หนัง\Corrupt Cop.mkv: No such file or directory",
        r"The file 'D:\หนัง\It's Corrupt.mkv' could not be found",
    ] {
        assert!(
            why(line).starts_with("หาไฟล์หนังหรือโฟลเดอร์"),
            "{line} {}",
            why(line)
        );
    }
}

#[test]
fn a_broken_film_is_still_called_broken() {
    for line in [
        r"D:\หนัง\a.mkv: Invalid data found when processing input",
        r"[matroska @ 0x1] D:\หนัง\a.mkv: File ended prematurely",
        r"'D:\หนัง\a.mkv': Packet corrupt",
        "[mov,mp4 @ 0x1] moov atom not found",
    ] {
        assert!(why(line).starts_with("ไฟล์หนังเสีย"), "{line} {}", why(line));
    }
}

#[test]
fn every_path_on_the_line_is_dropped() {
    let said = without_paths(r"copy 'C:\corrupt\a.mkv' to 'D:\ebml ไทย\b.mkv' failed");
    assert!(
        !said.contains("corrupt") && !said.contains("ebml"),
        "{said}"
    );
    assert!(said.contains("copy") && said.contains("failed"), "{said}");
    assert_eq!(without_paths("ไม่มีที่อยู่ไฟล์ 10:20"), "ไม่มีที่อยู่ไฟล์ 10:20");
    assert_eq!(without_paths(""), "");
}
