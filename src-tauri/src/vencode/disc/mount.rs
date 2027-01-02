//! ไฟล์ ISO ให้ Windows เปิดเป็นไดรฟ์อ่านอย่างเดียว แล้วใช้ทางเดียวกับโฟลเดอร์ของแผ่น (BUGS ข้อ 1170)
//! ให้ ffmpeg อ่าน ISO เองได้ แต่ลองแล้วความยาวเพี้ยน มีแทร็กเกิน และไม่มีภาษา · ผู้ใช้เปิด ISO นี้ค้างไว้เองอยู่แล้ว ไม่ถอดให้
use std::collections::BTreeMap;
use std::os::windows::fs::MetadataExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::app::tools::{CREATE_NO_WINDOW, run_command_timeout};

/// ที่อยู่ไฟล์ส่งทางตัวแปร ชื่อที่มีเครื่องหมายคำพูดจึงไม่ปนกับคำสั่ง
const FILE: &str = "MEDIKAMMER_ISO";
/// เครื่องเต็มแล้ว Windows เปิดเสร็จก่อนให้ตัวอักษรไดรฟ์ ต้องถามซ้ำ ไม่ใช่บอกว่าเปิดไม่ได้ (BUGS ข้อ 1526.51)
const OPEN: &str = "$ErrorActionPreference='Stop'
$p=$env:MEDIKAMMER_ISO
$was=(Get-DiskImage -ImagePath $p).Attached
if(-not $was){Mount-DiskImage -ImagePath $p -Access ReadOnly | Out-Null}
$drive=''
foreach($n in 1..20){
$v=Get-DiskImage -ImagePath $p | Get-Volume -ErrorAction SilentlyContinue
if($v.DriveLetter){$drive=$v.DriveLetter;break}
Start-Sleep -Milliseconds 250}
\"$was $drive\"";
/// มีโปรแกรมอื่นเปิดดูแผ่นอยู่ Windows ไม่ถอดให้และไม่บอกว่าล้ม ต้องเช็กเองแล้วสั่งซ้ำ
/// เครื่องเต็มแล้ว Windows ไม่ตอบว่ายังเปิดอยู่ไหม นับว่ายังไม่รู้ ไม่ใช่ถอดแล้ว (BUGS ข้อ 1281.1) · ไฟล์ที่หายไปแล้วไม่มีอะไรให้ถอด
const CLOSE: &str = "$p=$env:MEDIKAMMER_ISO
if(-not (Test-Path -LiteralPath $p)){exit 0}
foreach($n in 1..20){
Dismount-DiskImage -ImagePath $p -ErrorAction SilentlyContinue | Out-Null
$now=Get-DiskImage -ImagePath $p -ErrorAction SilentlyContinue
if($now -and -not $now.Attached){exit 0}
Start-Sleep -Milliseconds 250}
exit 1";
/// ไดรฟ์ที่ค้างจากรอบก่อน · ปิดเครื่องไปแล้ว Windows ถอดให้เอง ที่เปิดอยู่ตอนนี้จึงเป็นของผู้ใช้ · ไม่รู้เวลาเปิดเครื่องไม่ถอด รอบหน้าถามใหม่
const SWEEP: &str = "$boot=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime
if(-not $boot){exit 1}
if($boot -gt [DateTimeOffset]::FromUnixTimeSeconds([long]$env:MEDIKAMMER_SINCE).LocalDateTime){exit 0}";
const SINCE: &str = "MEDIKAMMER_SINCE";

/// ปกติไม่ถึงสามวินาที · Windows ค้างเมื่อไหร่ทุกงานที่ใช้ ISO ค้างตาม (AUDIT encode ข้อ 86)
const PATIENCE: Duration = Duration::from_secs(90);

/// ISO ที่โปรแกรมเปิดเองกับจำนวนงานที่ใช้อยู่ · ถอดไม่หลุดยังอยู่ในนี้ ไม่งั้นรอบหน้าเห็นเปิดค้างแล้วนึกว่าเป็นของผู้ใช้
/// ถือไว้ระหว่างสั่ง Windows ด้วย งานหนึ่งกำลังถอดอีกงานจะได้ไม่เข้ามาใช้ไดรฟ์ที่กำลังหาย
static OURS: Mutex<Ours> = Mutex::new(Ours {
    ledger: None,
    discs: BTreeMap::new(),
});

struct Ours {
    /// ไฟล์ที่จำข้ามการปิดโปรแกรม โปรแกรมล้มระหว่างใช้แผ่น รอบหน้ายังรู้ว่าไดรฟ์นั้นเป็นของเรา
    ledger: Option<PathBuf>,
    discs: BTreeMap<PathBuf, Open>,
}

#[derive(Clone, Copy)]
struct Open {
    users: u32,
    /// เปิดเมื่อไหร่ วินาทีนับจาก 1970
    since: i64,
}

fn now() -> i64 {
    std::time::UNIX_EPOCH
        .elapsed()
        .map_or(0, |d| d.as_secs().cast_signed())
}

impl Ours {
    fn save(&self) {
        let Some(file) = &self.ledger else { return };
        let all: Vec<(&PathBuf, i64)> = self.discs.iter().map(|(p, o)| (p, o.since)).collect();
        let made = serde_json::to_vec(&all)
            .map_err(std::io::Error::other)
            .and_then(|bytes| write_atomic(file, &bytes, false));
        if let Err(e) = made {
            actlog::note("จดไดรฟ์ของ ISO ที่เปิดไว้ไม่ได้", &e.to_string());
        }
    }

    /// อ่านที่จดไว้รอบก่อนแล้วถอดให้ ที่ถอดไม่หลุดจำต่อ
    fn sweep(&mut self, ledger: PathBuf) {
        let old: Vec<(PathBuf, i64)> = std::fs::read(&ledger)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        self.ledger = Some(ledger);
        for (iso, since) in &old {
            if let Err(why) = asked(&format!("{SWEEP}\n{CLOSE}"), iso, *since) {
                actlog::note("ถอดไดรฟ์ของ ISO ที่ค้างจากรอบก่อนไม่ได้", &why);
                let open = Open {
                    users: 0,
                    since: *since,
                };
                self.discs.insert(iso.clone(), open);
            }
        }
        if !old.is_empty() {
            self.save();
        }
    }
}

/// ถอดไดรฟ์ที่ค้างจากรอบที่โปรแกรมล้ม เรียกครั้งเดียวตอนเปิดโปรแกรม ในเธรดของตัวเอง
pub fn init(ledger: PathBuf) {
    OURS.lock_or_recover().sweep(ledger);
}

fn windows(script: &str, iso: &Path) -> Result<String, String> {
    asked(script, iso, 0)
}

fn asked(script: &str, iso: &Path, since: i64) -> Result<String, String> {
    let mut shell = Command::new("powershell.exe");
    shell
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env(FILE, iso)
        .env(SINCE, since.to_string())
        .creation_flags(CREATE_NO_WINDOW);
    let out = run_command_timeout(shell, "PowerShell", PATIENCE)?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// ไฟล์ที่ Windows บีบอัด เข้ารหัส หรือเก็บแบบเว้นช่องไว้ เปิดเป็นไดรฟ์ไม่ได้ ทั้งที่ไฟล์ไม่เสีย
fn refused(iso: &Path, why: &str) -> String {
    let marks = std::fs::metadata(iso).map_or(0, |m| m.file_attributes());
    let kept = [
        (0x800, "บีบอัดไว้"),
        (0x4000, "เข้ารหัสไว้"),
        (0x200, "เก็บแบบเว้นช่องว่างไว้"),
    ];
    match kept.iter().find(|(bit, _)| marks & bit != 0) {
        Some((_, how)) => {
            format!(
                "Windows เปิดไฟล์ ISO นี้ไม่ได้ เพราะไฟล์ถูก Windows {how} คัดลอกไปไว้อีกโฟลเดอร์แล้วเลือกตัวนั้น"
            )
        }
        None => {
            let said = why.lines().map(str::trim).find(|l| !l.is_empty());
            let said: String = said.unwrap_or("ไม่บอกเหตุ").chars().take(200).collect();
            format!("Windows เปิดไฟล์ ISO นี้ไม่ได้ ไฟล์อาจเสียหรือโหลดมาไม่ครบ Windows บอกว่า {said}")
        }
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
            actlog::note("เปิด ISO เป็นไดรฟ์ไม่ได้", &why);
            refused(path, &why)
        })?;
        let (was, letter) = said.split_once(' ').unwrap_or((&said, ""));
        let owned = was == "False" || ours.discs.contains_key(path);
        if owned {
            let fresh = Open {
                users: 0,
                since: now(),
            };
            let open = ours.discs.entry(path.to_path_buf()).or_insert(fresh);
            open.users += 1;
            if open.users == 1 {
                ours.save();
            }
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
        let left = ours.discs.get_mut(iso).map_or(0, |open| {
            open.users = open.users.saturating_sub(1);
            open.users
        });
        if left > 0 {
            return;
        }
        match windows(CLOSE, iso) {
            Ok(_) => {
                ours.discs.remove(iso);
                ours.save();
            }
            Err(why) => actlog::note("ถอดไดรฟ์ของ ISO ไม่ได้", &why),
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
