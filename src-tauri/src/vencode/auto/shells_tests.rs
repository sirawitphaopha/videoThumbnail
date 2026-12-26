//! เทสโปรแกรมที่อ่านชื่อหนังเป็นคำสั่ง (BUGS ข้อ 1235)
use super::*;

fn refused(tool: &str, args: &[&str]) -> bool {
    let args: Vec<String> = args.iter().map(ToString::to_string).collect();
    problem(Path::new(tool), &args, |arg| arg.contains("{file}")).is_some()
}

#[test]
fn cmd_never_gets_a_film_name() {
    assert!(refused(
        r"C:\Windows\System32\CMD.EXE",
        &["/c", "copy", "{file}"]
    ));
    assert!(!refused("cmd.exe", &["/c", "echo", "x"]));
    assert!(!refused("ffmpeg.exe", &["-c", "{file}"]));
}

#[test]
fn powershell_gets_a_film_name_only_after_its_script() {
    let shell = |args: &[&str]| refused("powershell.exe", args);
    assert!(!shell(&[
        "-NoProfile",
        "-ep",
        "Bypass",
        "-File",
        "a.ps1",
        "{file}"
    ]));
    assert!(!shell(&["/f", "a.ps1", "-To", "{file}"]));
    assert!(!refused(
        "pwsh.exe",
        &["-ExecutionPolicy", "Bypass", "-file", "a.ps1", "{file}"]
    ));
    // หลัง -Command หรือชื่อย่อของมัน ทุกช่องเป็นคำสั่ง แม้มีคำว่า -File ตามหลัง
    assert!(shell(&["-Command", "Copy-Item", "{file}"]));
    assert!(shell(&["-c", "-File", "a.ps1", "{file}"]));
    assert!(shell(&["-e", "{file}"]));
    // ไม่บอกอะไรเลย powershell.exe ถือว่าเป็นคำสั่ง
    assert!(shell(&["Copy-Item", "{file}"]));
    assert!(shell(&["{file}"]));
    // ที่อยู่สคริปต์มาจากชื่อหนังไม่ได้
    assert!(shell(&["-File", "{file}", "x"]));
    assert!(!shell(&["-Command", "Start-Sleep 1"]));
}
