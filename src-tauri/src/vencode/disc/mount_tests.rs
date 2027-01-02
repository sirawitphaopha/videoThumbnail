//! เทสการเปิดและถอดไฟล์ ISO กับ Windows จริง (BUGS ข้อ 1170) · แผ่นตัวอย่างมีไฟล์เดียว เขียนด้วยตัวเขียนแผ่นที่มากับ Windows
use super::*;
use crate::app::testkit::TempDir;

const MAKE: &str = r#"$ErrorActionPreference='Stop'
$fs=New-Object -ComObject IMAPI2FS.MsftFileSystemImage
$fs.FileSystemsToCreate=4
$fs.VolumeName='TEST_DISC'
$fs.Root.AddTree("$env:MEDIKAMMER_ISO.dir",$false)
Add-Type -TypeDefinition @"
using System; using System.IO; using System.Runtime.InteropServices; using System.Runtime.InteropServices.ComTypes;
public static class IsoOut { public static void Save(object s, string path) { var i = (IStream)s; var b = new byte[1 << 20]; var n = Marshal.AllocHGlobal(4); using (var f = File.Create(path)) { int got; do { i.Read(b, b.Length, n); got = Marshal.ReadInt32(n); f.Write(b, 0, got); } while (got > 0); } } }
"@
[IsoOut]::Save($fs.CreateResultImage().ImageStream,$env:MEDIKAMMER_ISO)"#;

fn disc(dir: &TempDir) -> PathBuf {
    let iso = dir.path().join("แผ่น 'ลอง'.iso");
    let inside = dir.path().join("แผ่น 'ลอง'.iso.dir");
    std::fs::create_dir(&inside).unwrap();
    std::fs::write(inside.join("a.txt"), "สวัสดี").unwrap();
    // ตัวเขียนแผ่นของ Windows ใช้ไฟล์พักชื่อเดียวกัน สร้างพร้อมกันแล้วบางครั้งล้มด้วย 0xC0AAB138 (BUGS ข้อ 1242)
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _turn = ONE_AT_A_TIME.lock_or_recover();
    windows(MAKE, &iso).unwrap();
    iso
}

fn attached(iso: &Path) -> bool {
    let ask = "(Get-DiskImage -ImagePath $env:MEDIKAMMER_ISO).Attached";
    windows(ask, iso).unwrap() == "True"
}

/// เทสตกกลางทางก็ไม่ทิ้งไดรฟ์แผ่นทดสอบไว้ในเครื่อง
struct LetGo<'a>(&'a Path);

impl Drop for LetGo<'_> {
    fn drop(&mut self) {
        if let Err(why) = windows(CLOSE, self.0) {
            eprintln!("ถอดแผ่นทดสอบไม่หลุด {why}");
        }
    }
}

/// เครื่องเต็ม Windows ไม่ถอดให้และไม่ตอบในครั้งแรก ห้ามอ่านว่าถอดแล้ว ไดรฟ์จะค้างโดยไม่มีใครจำ (BUGS ข้อ 1281.1)
#[test]
fn a_busy_windows_is_asked_again() {
    const BUSY: &str = "$global:asked=0;$global:told=0
function Get-DiskImage{if($global:asked++ -lt 1){Write-Error busy;return};Storage\\Get-DiskImage @args}
function Dismount-DiskImage{if($global:told++ -lt 1){return};Storage\\Dismount-DiskImage -ImagePath $env:MEDIKAMMER_ISO}";
    let dir = TempDir::new("disc-iso-busy");
    let iso = disc(&dir);
    let _let_go = LetGo(&iso);
    windows(OPEN, &iso).unwrap();
    windows(&format!("{BUSY}\n{CLOSE}"), &iso).unwrap();
    assert!(!attached(&iso));
}

/// เครื่องเต็ม Windows เปิดเสร็จแล้วแต่ยังไม่ให้ตัวอักษรไดรฟ์ ต้องรอถามซ้ำ ไม่ใช่บอกว่าเปิดไม่ได้ (BUGS ข้อ 1526.51)
#[test]
fn a_late_drive_letter_is_waited_for() {
    // จำลองทั้งสามคำสั่ง ไม่เปิดแผ่นจริง เปิดปิดถี่แล้วตัวขับไดรฟ์แผ่นของ Windows ค้างจนต้องรีสตาร์ต
    const LATE: &str = "$global:asked=0
function Get-DiskImage{@{Attached=$false}}
function Mount-DiskImage{}
function Get-Volume{if($global:asked++ -lt 2){return};@{DriveLetter='Q'}}";
    let said = windows(&format!("{LATE}\n{OPEN}"), Path::new("แผ่น.iso")).unwrap();
    assert_eq!(said, "False Q");
}

/// สองงานใช้แผ่นเดียวกัน งานแรกจบก่อนต้องไม่ถอดไดรฟ์ของอีกงาน จบทั้งคู่ต้องไม่เหลือไดรฟ์ค้าง
#[test]
fn a_disc_is_let_go_after_its_last_user() {
    let dir = TempDir::new("disc-iso-two");
    let iso = disc(&dir);
    let _let_go = LetGo(&iso);
    let first = Opened::at(&iso).unwrap();
    let second = Opened::at(&iso).unwrap();
    assert_eq!(first.root, second.root);
    drop(first);
    let text = std::fs::read_to_string(second.root.join("a.txt")).unwrap();
    assert_eq!(text, "สวัสดี");
    drop(second);
    assert!(!attached(&iso));
}

/// รอบก่อนถอดไม่หลุด รอบนี้ต้องรู้ว่าเป็นของโปรแกรมแล้วถอดให้ · ISO ที่ผู้ใช้เปิดไว้เองต้องอยู่ต่อ
#[test]
fn a_leftover_is_ours_but_the_users_own_stays() {
    let dir = TempDir::new("disc-iso-left");
    let iso = disc(&dir);
    let _let_go = LetGo(&iso);
    windows(OPEN, &iso).unwrap();
    drop(Opened::at(&iso).unwrap());
    assert!(attached(&iso), "ของผู้ใช้ไม่ถอด");
    let left = Open {
        users: 0,
        since: now(),
    };
    OURS.lock_or_recover().discs.insert(iso.clone(), left);
    drop(Opened::at(&iso).unwrap());
    assert!(!attached(&iso));
    assert!(!OURS.lock_or_recover().discs.contains_key(&iso));
}

/// โปรแกรมล้มระหว่างใช้แผ่น เปิดใหม่ต้องถอดไดรฟ์ที่ค้าง · ไดรฟ์ที่ผู้ใช้เปิดหลังเปิดเครื่องใหม่ต้องอยู่ต่อ (AUDIT encode ข้อ 86)
#[test]
fn a_disc_left_by_a_crash_is_let_go() {
    let dir = TempDir::new("disc-iso-crash");
    let iso = disc(&dir);
    let _let_go = LetGo(&iso);
    let ledger = dir.path().join("disc-mounted.json");
    let left = |since: i64| std::fs::write(&ledger, serde_json::to_vec(&[(&iso, since)]).unwrap());
    // ทะเบียนของเทสนี้เอง ใช้ชุดกลางแล้วเทสอื่นที่รันพร้อมกันเขียนทับที่จดไว้ก่อนได้อ่าน (BUGS ข้อ 1285.1)
    let mut ours = Ours {
        ledger: None,
        discs: BTreeMap::new(),
    };
    windows(OPEN, &iso).unwrap();
    left(1).unwrap();
    ours.sweep(ledger.clone());
    assert!(attached(&iso), "จดไว้ก่อนเปิดเครื่องรอบนี้ ไดรฟ์ที่เปิดอยู่เป็นของผู้ใช้");
    left(now()).unwrap();
    ours.sweep(ledger.clone());
    let still = ours.discs.contains_key(&iso);
    assert!(!attached(&iso), "ถอดไม่หลุดแล้วจำไว้ไหม {still}");
    // จดตอนเปิด ลบชื่อออกตอนถอด · ชุดกลางมีแผ่นของเทสอื่นปนได้ ดูเฉพาะแผ่นนี้
    OURS.lock_or_recover().ledger = Some(ledger.clone());
    let noted = || {
        let all: Vec<(PathBuf, i64)> =
            serde_json::from_slice(&std::fs::read(&ledger).unwrap()).unwrap();
        all.iter().any(|(path, _)| *path == iso)
    };
    let opened = Opened::at(&iso).unwrap();
    assert!(noted());
    drop(opened);
    assert!(!noted());
    OURS.lock_or_recover().ledger = None;
}

/// เปิดไม่ได้เพราะ Windows บีบอัดไฟล์ไว้ ไม่ใช่ไฟล์เสีย ต้องบอกคนละอย่าง (AUDIT encode ข้อ 86)
#[test]
fn a_file_windows_squeezed_is_not_called_broken() {
    let dir = TempDir::new("disc-iso-why");
    let iso = dir.path().join("ก.iso");
    std::fs::write(&iso, vec![7; 100_000]).unwrap();
    let why = Opened::at(&iso).map(|_| ()).unwrap_err();
    assert!(
        why.contains("อาจเสีย") && why.contains("Windows บอกว่า"),
        "{why}"
    );
    let made = Command::new("compact.exe")
        .arg("/c")
        .arg(&iso)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .unwrap();
    assert!(made.status.success(), "{made:?}");
    let why = Opened::at(&iso).map(|_| ()).unwrap_err();
    assert!(why.contains("บีบอัดไว้"), "{why}");
}
