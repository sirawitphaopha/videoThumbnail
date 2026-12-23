use super::*;

/// ดูแค่คำสั่งที่จะใช้ ไม่สั่งจริง
#[test]
fn each_choice_has_its_own_command() {
    let windows = Path::new("C:\\Windows");
    assert!(order(After::Nothing, windows).is_none());

    let off = order(After::Shutdown, windows).unwrap();
    assert_eq!(off.tool, Path::new("C:\\Windows\\System32\\shutdown.exe"));
    assert_eq!(off.args, ["/s", "/t", "0"]);
    assert!(!off.args.contains(&"/f"), "ห้ามบังคับปิดโปรแกรมที่มีงานยังไม่บันทึก");

    let sleep = order(After::Sleep, windows).unwrap();
    assert!(sleep.tool.ends_with("powershell.exe"));
    let text = sleep.args.last().unwrap();
    assert!(
        text.contains("'Suspend', $false, $false"),
        "หลับ ไม่ใช่จำศีล {text}"
    );
}

/// คำสั่งที่จะใช้มีอยู่จริงในเครื่อง
#[test]
fn the_tools_are_part_of_windows() {
    let windows = std::env::var_os("SystemRoot").unwrap();
    for kind in [After::Sleep, After::Shutdown] {
        let tool = order(kind, Path::new(&windows)).unwrap().tool;
        assert!(tool.is_file(), "{}", tool.display());
    }
}

#[test]
fn the_screen_sends_short_words() {
    for (word, kind) in [
        ("\"\"", After::Nothing),
        ("\"sleep\"", After::Sleep),
        ("\"shutdown\"", After::Shutdown),
    ] {
        assert_eq!(serde_json::from_str::<After>(word).unwrap(), kind);
        assert_eq!(serde_json::to_string(&kind).unwrap(), word);
    }
    assert!(serde_json::from_str::<After>("\"reboot\"").is_err());
}

/// กันหลับสร้างและทิ้งได้ในเธรดเดียว · สร้างไม่ได้ได้ None ไม่ล้ม
#[test]
fn staying_awake_never_breaks_the_queue() {
    std::thread::spawn(|| drop(stay_awake())).join().unwrap();
}
