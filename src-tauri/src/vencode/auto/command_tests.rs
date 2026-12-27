//! เทสคำสั่งหลังแปลงเสร็จ (BUGS ข้อ 1171) · โปรแกรมที่ลองคือ PowerShell กับ whoami ของ Windows เขียนได้แค่ในโฟลเดอร์ชั่วคราว
use super::*;
use crate::app::testkit::TempDir;

fn windows(tail: &str) -> String {
    let root = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
    format!(r"{root}\System32\{tail}")
}

fn command(tool: String, args: &[&str]) -> AfterCommand {
    AfterCommand {
        on: true,
        tool,
        args: args.iter().map(ToString::to_string).collect(),
        when: When::Each,
        stamp: None,
    }
}

fn room() -> TempDir {
    TempDir::new("auto-after")
}

/// สคริปต์ที่จดอาร์กิวเมนต์ที่ได้รับลงไฟล์ บรรทัดละตัว
fn echo(room: &TempDir) -> AfterCommand {
    let script = room.path().join("จด.ps1");
    let to = room.path().join("ได้.txt");
    let text = format!(
        "\u{feff}[IO.File]::WriteAllLines('{}', [string[]]$args)",
        to.display()
    );
    std::fs::write(&script, text).unwrap();
    let script = script.to_string_lossy().to_string();
    command(
        windows(r"WindowsPowerShell\v1.0\powershell.exe"),
        &[
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            &script,
            "{file}",
            "ชื่อ {title}",
        ],
    )
}

fn heard(room: &TempDir) -> Vec<String> {
    let text = std::fs::read_to_string(room.path().join("ได้.txt")).unwrap();
    text.lines().map(str::to_string).collect()
}

#[test]
fn off_by_default_and_old_files_stay_off() {
    assert!(!AfterCommand::default().on);
    let old: AfterCommand = serde_json::from_str(r#"{"tool":"C:\\a.exe"}"#).unwrap();
    assert!(!old.on);
}

/// ชื่อหนังที่มีอักขระของเชลล์ ไปถึงโปรแกรมครบทุกตัวและเป็นอาร์กิวเมนต์เดียว ไม่มีอะไรถูกรัน
#[test]
fn names_with_shell_characters_stay_names() {
    let room = room();
    let bait = room.path().join("โดนรัน.txt");
    let nasty = format!(
        r#"D:\หนัง & echo x> "{}" | calc ; $(whoami) %PATH% ^ `n.mkv"#,
        bait.display()
    )
    .replace('"', "'");
    let done = Done {
        file: nasty.clone(),
        title: "{file} & del *".into(),
        ..Done::default()
    };
    echo(&room).run(&done, &|| false).unwrap();
    assert_eq!(heard(&room), [nasty, "ชื่อ {file} & del *".to_string()]);
    assert!(!bait.exists());
}

#[test]
fn quotes_and_ending_slashes_arrive_whole() {
    let room = room();
    let done = Done {
        file: r"D:\โฟลเดอร์ มีช่องว่าง\".into(),
        title: r#"a "b" c\"#.into(),
        ..Done::default()
    };
    let mut cmd = echo(&room);
    cmd.args.truncate(6);
    cmd.run(&done, &|| false).unwrap();
    assert_eq!(heard(&room), [r"D:\โฟลเดอร์ มีช่องว่าง\"]);
    assert_eq!(cmd.filled(&done).last().unwrap(), r"D:\โฟลเดอร์ มีช่องว่าง\");
}

#[test]
fn turning_on_needs_the_line_the_user_saw() {
    let cmd = command(windows("whoami.exe"), &["/user"]);
    let off = AfterCommand::default();
    assert!(cmd.allowed(None, &off).is_err());
    assert!(cmd.allowed(Some("อย่างอื่น"), &off).is_err());
    assert_eq!(cmd.allowed(Some(&cmd.shown()), &off), Ok(()));
    // เปิดอยู่แล้วและไม่เปลี่ยน ไม่ต้องยืนยันซ้ำ · เปลี่ยนอาร์กิวเมนต์ต้องยืนยันใหม่
    assert_eq!(cmd.allowed(None, &cmd), Ok(()));
    let more = command(windows("whoami.exe"), &["/all"]);
    assert!(more.allowed(None, &cmd).is_err());
    let asleep = AfterCommand { on: false, ..more };
    assert_eq!(asleep.allowed(None, &off), Ok(()));
}

/// ไฟล์โปรแกรมถูกเปลี่ยนหลังยืนยัน ไม่รันจนกว่าจะยืนยันใหม่ · ไฟล์จากรุ่นก่อนที่ไม่ได้จำไว้ยังรันได้ (AUDIT encode ข้อ 88)
#[test]
fn a_swapped_program_never_runs() {
    let room = room();
    let tool = room.path().join("ของฉัน.exe");
    std::fs::copy(windows("whoami.exe"), &tool).unwrap();
    let cmd = command(tool.to_string_lossy().into(), &[]);
    let line = cmd.shown();
    let kept = cmd.clone().confirmed(Some(&line), &AfterCommand::default());
    let kept = kept.unwrap();
    assert!(kept.stamp.is_some());
    kept.run(&Done::default(), &|| false).unwrap();
    // บันทึกซ้ำโดยไม่ได้ยืนยันใหม่ ไม่รับไฟล์ที่ถูกเปลี่ยนไปแล้ว
    std::fs::copy(windows("hostname.exe"), &tool).unwrap();
    let again = kept.clone().confirmed(None, &kept).unwrap();
    for held in [&kept, &again] {
        let why = held.run(&Done::default(), &|| false).unwrap_err();
        assert!(why.contains("เปลี่ยนไปจากตอนที่ยืนยัน"), "{why}");
    }
    let fresh = kept.clone().confirmed(Some(&line), &kept).unwrap();
    fresh.run(&Done::default(), &|| false).unwrap();
    cmd.run(&Done::default(), &|| false).unwrap();
}

#[test]
fn tools_that_cannot_be_trusted_are_refused() {
    let room = room();
    let bat = room.path().join("a.bat");
    std::fs::write(&bat, "echo").unwrap();
    let why = |tool: &str| command(tool.into(), &[]).problem().unwrap();
    assert!(why(&bat.to_string_lossy()).contains(".bat"));
    assert!(why("").contains("ยังไม่ได้เลือก"));
    assert!(why("whoami.exe").contains("ไม่เจอ"));
    assert!(why(r"C:\ไม่มีจริง.exe").contains("ไม่เจอ"));
    assert!(why(r"C:\a.ps1").contains(".exe"));
    let mut cmd = command(windows("whoami.exe"), &["{file}"]);
    assert_eq!(cmd.problem(), None);
    cmd.when = When::All;
    assert!(cmd.problem().unwrap().contains("{file}"));
}

#[test]
fn failing_tells_why_and_stopping_kills_it() {
    let shell = windows(r"WindowsPowerShell\v1.0\powershell.exe");
    let bad = command(
        shell.clone(),
        &[
            "-NoProfile",
            "-Command",
            "[Console]::Error.WriteLine('disk gone'); exit 3",
        ],
    );
    let why = bad.run(&Done::default(), &|| false).unwrap_err();
    assert!(why.contains('3') && why.contains("disk gone"), "{why}");
    let slow = command(shell, &["-NoProfile", "-Command", "Start-Sleep 60"]);
    let start = Instant::now();
    let why = slow.run(&Done::default(), &|| {
        start.elapsed() > Duration::from_millis(400)
    });
    assert_eq!(why, Err("หยุดตามที่สั่ง".into()));
    assert!(start.elapsed() < Duration::from_secs(20));
}

#[test]
fn the_line_shown_is_what_runs() {
    let cmd = command(
        r"C:\Program Files\a.exe".into(),
        &["{file}", "", r#"say "hi""#],
    );
    assert_eq!(
        cmd.shown(),
        r#""C:\Program Files\a.exe" {file} "" "say \"hi\"""#
    );
}
