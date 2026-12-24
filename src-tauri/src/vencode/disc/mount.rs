//! ไฟล์ ISO ให้ Windows เปิดเป็นไดรฟ์อ่านอย่างเดียว แล้วใช้ทางเดียวกับโฟลเดอร์ของแผ่น (BUGS ข้อ 1170)
//! ให้ ffmpeg อ่าน ISO เองได้ แต่ลองแล้วความยาวเพี้ยน มีแทร็กเกิน และไม่มีภาษา · ผู้ใช้เปิด ISO นี้ค้างไว้เองอยู่แล้ว ไม่ถอดให้
use std::collections::BTreeMap;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;

use crate::app::lock::LockExt;
use crate::app::tools::CREATE_NO_WINDOW;

/// ที่อยู่ไฟล์ส่งทางตัวแปร ชื่อที่มีเครื่องหมายคำพูดจึงไม่ปนกับคำสั่ง
const FILE: &str = "MEDIKAMMER_ISO";
const OPEN: &str = "$ErrorActionPreference='Stop'
$p=$env:MEDIKAMMER_ISO
$was=(Get-DiskImage -ImagePath $p).Attached
if(-not $was){Mount-DiskImage -ImagePath $p -Access ReadOnly | Out-Null}
$v=Get-DiskImage -ImagePath $p | Get-Volume
\"$was $($v.DriveLetter)\"";
/// มีโปรแกรมอื่นเปิดดูแผ่นอยู่ Windows ไม่ถอดให้และไม่บอกว่าล้ม ต้องเช็กเองแล้วสั่งซ้ำ
const CLOSE: &str = "$p=$env:MEDIKAMMER_ISO
foreach($n in 1..20){
Dismount-DiskImage -ImagePath $p -ErrorAction SilentlyContinue | Out-Null
if(-not (Get-DiskImage -ImagePath $p).Attached){exit 0}
Start-Sleep -Milliseconds 250}
exit 1";

/// ISO ที่โปรแกรมเปิดเองกับจำนวนงานที่ใช้อยู่ · ถอดไม่หลุดยังอยู่ในนี้ ไม่งั้นรอบหน้าเห็นเปิดค้างแล้วนึกว่าเป็นของผู้ใช้
/// ถือไว้ระหว่างสั่ง Windows ด้วย งานหนึ่งกำลังถอดอีกงานจะได้ไม่เข้ามาใช้ไดรฟ์ที่กำลังหาย
static OURS: Mutex<BTreeMap<PathBuf, u32>> = Mutex::new(BTreeMap::new());

fn windows(script: &str, iso: &Path) -> Result<String, String> {
    let out = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env(FILE, iso)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("เรียก PowerShell ไม่ได้ {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// แผ่นที่เปิดอยู่ · เลิกใช้แล้วถอดไดรฟ์ที่โปรแกรมเปิดเอง
pub struct Opened {
    pub root: PathBuf,
    ours: Option<PathBuf>,
}

impl Opened {
    pub fn at(path: &Path) -> Result<Self, String> {
        let iso = path.is_file() && is_iso(path);
        if !iso {
            return Ok(Self {
                root: path.to_path_buf(),
                ours: None,
            });
        }
        let mut ours = OURS.lock_or_recover();
        let said = windows(OPEN, path).map_err(|why| {
            crate::app::actlog::note("เปิด ISO เป็นไดรฟ์ไม่ได้", &why);
            "Windows เปิดไฟล์ ISO นี้ไม่ได้ ไฟล์อาจเสียหรือโหลดมาไม่ครบ"
        })?;
        let (was, letter) = said.split_once(' ').unwrap_or((&said, ""));
        let owned = was == "False" || ours.contains_key(path);
        if owned {
            *ours.entry(path.to_path_buf()).or_default() += 1;
        }
        drop(ours);
        let mut opened = Self {
            root: PathBuf::new(),
            ours: owned.then(|| path.to_path_buf()),
        };
        if letter.len() != 1 {
            return Err("Windows เปิด ISO แล้วแต่ไม่ได้ให้ตัวอักษรไดรฟ์".into());
        }
        opened.root = PathBuf::from(format!("{letter}:\\"));
        Ok(opened)
    }
}

impl Drop for Opened {
    fn drop(&mut self) {
        let Some(iso) = &self.ours else { return };
        let mut ours = OURS.lock_or_recover();
        let left = ours.get(iso).map_or(0, |n| n.saturating_sub(1));
        ours.insert(iso.clone(), left);
        if left > 0 {
            return;
        }
        match windows(CLOSE, iso) {
            Ok(_) => {
                ours.remove(iso);
            }
            Err(why) => crate::app::actlog::note("ถอดไดรฟ์ของ ISO ไม่ได้", &why),
        }
    }
}

pub fn is_iso(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("iso"))
}

#[cfg(test)]
#[path = "mount_tests.rs"]
mod tests;
