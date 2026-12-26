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

/// สองงานใช้แผ่นเดียวกัน งานแรกจบก่อนต้องไม่ถอดไดรฟ์ของอีกงาน จบทั้งคู่ต้องไม่เหลือไดรฟ์ค้าง
#[test]
fn a_disc_is_let_go_after_its_last_user() {
    let dir = TempDir::new("disc-iso-two");
    let iso = disc(&dir);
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
    windows(OPEN, &iso).unwrap();
    drop(Opened::at(&iso).unwrap());
    assert!(attached(&iso), "ของผู้ใช้ไม่ถอด");
    OURS.lock_or_recover().insert(iso.clone(), 0);
    drop(Opened::at(&iso).unwrap());
    assert!(!attached(&iso));
    assert!(!OURS.lock_or_recover().contains_key(&iso));
}
