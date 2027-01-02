//! เครื่องช่วยของงานที่ทำไฟล์ใหม่ ใช้ทั้งโปรแกรม ใส่โปสเตอร์ รวมไฟล์ แปลงเสียง แปลงวิดีโอ ฉาก OCR
//! ที่ว่างในไดรฟ์ · ไฟล์ถูกเปิดอยู่ไหม · ถังขยะ · เรียกเครื่องมือพร้อมความคืบหน้าและตัวหยุด
//! อ่านแทร็กอยู่ streams.rs · จบงานกับจัดการไฟล์เดิมอยู่ finish.rs (BUGS ข้อ 840.5)
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]

use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};

use crate::app::tools::tool_command;

/// ตัวหลอกที่ว่างในไดรฟ์ ใช้ในเทส (0 = ไม่หลอก) · ตัวติดตั้งจริงตั้งค่านี้ไม่ได้
pub static FAKE_FREE: AtomicU64 = AtomicU64::new(0);

pub fn wide(p: &Path) -> Vec<u16> {
    p.as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

/// ที่ว่างในไดรฟ์ของโฟลเดอร์นี้ · โฟลเดอร์ที่ยังไม่ได้สร้างถามจากโฟลเดอร์แม่ เดิมถามไม่ได้แล้วถือว่าว่างไม่จำกัด (BUGS ข้อ 1534)
/// ไม่มีโฟลเดอร์ไหนตอบเลยคือไดรฟ์หลุด ได้ u64::MAX งานจะล้มตั้งแต่เขียนไบต์แรกพร้อมเหตุของ Windows
pub fn free_space(dir: &Path) -> u64 {
    let fake = FAKE_FREE.load(Ordering::SeqCst);
    if fake > 0 {
        return fake;
    }
    dir.ancestors().find_map(free_at).unwrap_or(u64::MAX)
}

/// ไม่มีคือ Windows ตอบไม่ได้ · คำสั่งนี้ไม่รับที่อยู่ยาวที่ไม่มีคำนำหน้า
fn free_at(dir: &Path) -> Option<u64> {
    let long = dir.to_str().and_then(crate::app::long_path::prefixed);
    let dir = long.as_ref().map_or(dir, Path::new);
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let mut free: u64 = 0;
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide(dir).as_ptr(),
            &mut free,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    (ok != 0).then_some(free)
}

/// ไดรฟ์หรือเครื่องที่แชร์โฟลเดอร์ไม่ได้ต่ออยู่
pub fn is_away(path: &Path) -> bool {
    path.ancestors().last().is_some_and(|root| !root.exists())
}

pub fn drive_letter(dir: &Path) -> String {
    let s = dir.to_string_lossy();
    if s.len() >= 2 && s.as_bytes()[1] == b':' {
        s[..1].to_uppercase()
    } else {
        s.to_string()
    }
}

pub fn drive_is_fixed(dir: &Path) -> bool {
    use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
    let s = dir.to_string_lossy();
    if s.len() < 2 || s.as_bytes()[1] != b':' {
        return false;
    }
    let root: Vec<u16> = format!("{}:\\", &s[..1])
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();
    unsafe { GetDriveTypeW(root.as_ptr()) == 3 } // DRIVE_FIXED
}

/// เปิดแบบห้ามคนอื่นแตะได้ไหม · ไม่ได้ = มีโปรแกรมอื่นเปิดไฟล์อยู่ (ล็อกแบบยอมให้เขียนยังผ่าน mkvpropedit ได้ จึงต้องเช็กแบบนี้ · ผลลองขั้นเตรียม)
pub fn not_in_use(p: &Path) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    std::fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(p)
        .is_ok()
}

/// ไม่มีโปรแกรมไหนถือสิทธิ์เขียนไฟล์นี้อยู่ · เปิดอ่านแบบยอมให้คนอื่นอ่านและลบ แต่ไม่ยอมให้เขียน · ไม่ขวางโปรแกรมอื่นที่เปิดอ่าน
/// ตัวเฝ้าโฟลเดอร์ใช้ตัวนี้ (AUDIT 2026-12-12 ข้อ 41 · เดิมใช้ not_in_use ที่ห้ามทุกคนแตะ ทุก 3 วินาที โปรแกรมโหลดไฟล์ที่เปิดซ้ำจังหวะนั้นเจอไฟล์ถูกใช้อยู่)
/// not_in_use ที่ห้ามทุกคนแตะ เก็บไว้ใช้เฉพาะจังหวะก่อนแก้ไฟล์จริง
pub fn no_writer(p: &Path) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    const SHARE_READ_DELETE: u32 = 0x1 | 0x4; // FILE_SHARE_READ | FILE_SHARE_DELETE
    std::fs::OpenOptions::new()
        .read(true)
        .share_mode(SHARE_READ_DELETE)
        .open(p)
        .is_ok()
}

// ส่งไฟล์ลงถังขยะย้ายไป app/trash.rs (BUGS ข้อ 309) ส่งต่อชื่อเดิมให้ผู้เรียกทุกที่
/// แยกไฟล์แล้วส่งต่อชื่อเดิม (BUGS ข้อ 840.5)
pub use crate::app::finish::*;
pub use crate::app::streams::*;
pub use crate::app::trash::to_trash;
#[cfg(test)]
use crate::app::trash::trash_reason;

#[cfg(test)]
#[path = "outfile_trash_tests.rs"]
mod trash_tests;

#[cfg(test)]
#[path = "outfile_lock_tests.rs"]
mod lock_tests;

#[cfg(test)]
#[path = "outfile_space_tests.rs"]
mod space_tests;

/// เขียนทั้งไฟล์แล้วรอให้ลงดิสก์จริง · เปลี่ยนชื่อก่อนเนื้อลงดิสก์ ไฟดับแล้วได้ไฟล์ว่าง (BUGS ข้อ 1526)
pub fn write_synced(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut f = std::fs::File::create(path)?;
    std::io::Write::write_all(&mut f, bytes)?;
    f.sync_all()
}

/// บันทึกไฟล์ของ OCR ที่เขียนบ่อย เนื้อลงดิสก์ก่อน แล้วแทนที่ · whole แทนทั้งไฟล์ด้วยของคนละชุด ไฟล์เดิมลงถังขยะทุกครั้ง
/// จดทะเบียนไว้ ไฟดับตอนไฟล์เดิมลงถังขยะไปแล้ว เปิดใหม่ย้ายไฟล์ที่เขียนครบเข้าชื่อจริงให้
pub fn save_over(target: &Path, bytes: &[u8], whole: bool) -> Result<(), String> {
    use crate::app::inflight::{Kind, track};
    if let Some(d) = target.parent() {
        std::fs::create_dir_all(d).map_err(|e| format!("สร้างโฟลเดอร์ {} ไม่ได้ {e}", d.display()))?;
    }
    let part = crate::app::long_path::beside(target, ".partial");
    let tracked = track(&part, Some(target), Kind::Temp)?;
    write_synced(&part, bytes).map_err(|e| {
        let _ = std::fs::remove_file(&part);
        format!("เขียนไฟล์ {} ไม่ได้ {e}", target.display())
    })?;
    tracked.ready()?;
    if whole {
        replace_with(&part, target)
    } else {
        replace_often(&part, target)
    }
}

/// เอาไฟล์ใหม่ที่เขียนเสร็จแล้ว (partial) มาแทน target · target เดิมลงถังขยะก่อน (กู้คืนได้ด้วยชื่อจริง)
/// ย้ายไม่สำเร็จหลังไฟล์เดิมลงถังขยะไปแล้ว ห้ามลบไฟล์ใหม่ บอกที่อยู่ของทั้งสองไฟล์ · เดิมลบไฟล์ใหม่ทิ้ง ทั้งเดิมทั้งใหม่หาย (ผู้ช่วยตรวจทาน R10)
pub fn replace_with(partial: &Path, target: &Path) -> Result<(), String> {
    let had = target.exists();
    if had {
        to_trash(target).inspect_err(|_e| {
            let _ = std::fs::remove_file(partial);
        })?;
    }
    crate::cover::rename::move_no_replace(partial, target).map_err(|p| {
        if had {
            format!(
                "เอาไฟล์ใหม่มาแทนไม่สำเร็จ {}  ไฟล์เดิมอยู่ในถังขยะ ไฟล์ใหม่อยู่ที่ {}",
                p.title,
                partial.display()
            )
        } else {
            let _ = std::fs::remove_file(partial);
            p.title
        }
    })
}

/// ไฟล์ที่ของเดิมลงถังขยะไปแล้วในการเปิดโปรแกรมรอบนี้
static DONE: std::sync::Mutex<Option<std::collections::HashSet<PathBuf>>> =
    std::sync::Mutex::new(None);

/// ไฟล์ฐานตัวอักษรกับรายการคำของ OCR ที่บันทึกบ่อย (สอนทีละตัว เพิ่มทีละคำ) · ไฟล์เดิมลงถังขยะครั้งแรกของการเปิดโปรแกรมรอบนี้ครั้งเดียว
/// ครั้งถัดไปแทนที่ตรง ๆ ไม่ผ่านถังขยะ · เดิมทุกตัวที่สอนส่งฐานทั้งไฟล์ลงถังขยะ สอนร้อยตัวได้สำเนาร้อยชุดบนไดรฟ์ C (ผู้ช่วยตรวจทาน R2)
/// ยังกู้ฐานก่อนเปิดโปรแกรมรอบนี้ได้จากถังขยะเสมอ
pub fn replace_often(partial: &Path, target: &Path) -> Result<(), String> {
    let binned = DONE
        .lock()
        .is_ok_and(|g| g.as_ref().is_some_and(|s| s.contains(target)));
    if !binned || !target.exists() {
        // จดหลังลงถังขยะสำเร็จ ครั้งแรกไม่สำเร็จแล้วกดอีกครั้งต้องลองถังขยะใหม่ ไม่ทับตรง ๆ (BUGS ข้อ 1526)
        replace_with(partial, target)?;
        if let Ok(mut g) = DONE.lock() {
            g.get_or_insert_with(Default::default)
                .insert(target.to_path_buf());
        }
        return Ok(());
    }
    std::fs::rename(partial, target).map_err(|e| {
        let _ = std::fs::remove_file(partial);
        format!("บันทึกทับไฟล์ไม่ได้ {e}")
    })
}

pub fn fmt_gb(b: u64) -> String {
    let gb = b as f64 / 1024f64.powi(3);
    if gb >= 1.0 {
        format!("{gb:.1} GB")
    } else {
        format!("{:.0} MB", b as f64 / 1024f64.powi(2))
    }
}

// ---------------------------------------------------------------- เรียกเครื่องมือพร้อมความคืบหน้า

pub enum Run {
    Done(std::process::ExitStatus, String),
    Cancelled,
}

/// เรียกเครื่องมือ อ่านทีละบรรทัดจากช่องผลปกติ · กดหยุดแล้วฆ่าเครื่องมือทันที · อ่านช่องข้อผิดพลาดพร้อมกันไม่ให้ท่อเต็ม
pub fn run_live(
    tools: &Path,
    name: &str,
    args: &[OsString],
    stop: &dyn Fn() -> bool,
    on_line: &mut dyn FnMut(&str),
) -> Result<Run, String> {
    let mut child = tool_command(tools, name, args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก {name} ไม่ได้: {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let out = child.stdout.take().ok_or("อ่านผลของเครื่องมือไม่ได้")?;
    let mut err = child.stderr.take().ok_or("อ่านผลของเครื่องมือไม่ได้")?;
    let (tx, rx) = mpsc::channel::<String>();
    let reader = std::thread::spawn(move || {
        for line in BufReader::new(out).split(b'\n').flatten() {
            if tx
                .send(
                    String::from_utf8_lossy(&line)
                        .trim_end_matches('\r')
                        .to_string(),
                )
                .is_err()
            {
                break;
            }
        }
    });
    let err_reader = std::thread::spawn(move || {
        let mut s = Vec::new();
        let _ = err.read_to_end(&mut s);
        String::from_utf8_lossy(&s).to_string()
    });
    loop {
        while let Ok(l) = rx.try_recv() {
            on_line(&l);
        }
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = reader.join();
            let _ = err_reader.join();
            return Ok(Run::Cancelled);
        }
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            let _ = reader.join();
            while let Ok(l) = rx.try_recv() {
                on_line(&l);
            }
            let stderr = err_reader.join().unwrap_or_default();
            return Ok(Run::Done(status, stderr));
        }
        if let Ok(l) = rx.recv_timeout(Duration::from_millis(100)) {
            on_line(&l);
        }
    }
}

pub fn eta(t0: Instant, pct: f64) -> Option<f64> {
    (pct > 1.0).then(|| t0.elapsed().as_secs_f64() * (100.0 - pct) / pct)
}

/// ลบไฟล์ชั่วคราวตอนหลุดขอบเขต
pub struct TempFile(PathBuf);
impl TempFile {
    pub fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}
pub fn scopeguard(p: PathBuf) -> TempFile {
    TempFile(p)
}

/// SHA-256 ทั้งไฟล์ อ่านทีละ 4 MB บอกความคืบหน้า
pub fn sha256_file(p: &Path, on: &dyn Fn(f64)) -> Result<String, String> {
    let mut f = std::fs::File::open(p).map_err(|e| e.to_string())?;
    let total = f.metadata().map_or(0, |m| m.len()).max(1);
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 4 << 20];
    let mut done = 0u64;
    let mut last = Instant::now();
    loop {
        let n = f.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        done += n as u64;
        if last.elapsed() >= Duration::from_millis(100) {
            last = Instant::now();
            on(done as f64 / total as f64 * 100.0);
        }
    }
    Ok(crate::media::probe::hex(&h.finalize()))
}
