//! คำสั่งของการ์ดที่เก็บข้อมูลในหน้าตั้งค่าคลังหนังผู้ใหญ่ (BUGS ข้อ 1000 1000.1) · ตัวย้ายไฟล์อยู่ home.rs
//! ห้ามใช้ unsafe / unwrap / expect

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

use super::home::{self, Phase};
use super::{covers, site_store};
use crate::app::actlog;
use crate::app::lock::LockExt;

static RUNNING: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);

/// กำลังย้ายที่เก็บอยู่ งานเบื้องหลังที่เขียนลงที่เก็บต้องหยุดก่อน
pub fn moving() -> bool {
    RUNNING.load(Ordering::SeqCst)
}

/// ปล่อยป้ายกำลังย้ายทุกทางออก รวมตอนล้ม
struct Busy;
impl Drop for Busy {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::SeqCst);
    }
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HomeInfo {
    /// ที่เก็บตอนนี้
    pub root: String,
    /// ย้ายออกจาก AppData แล้ว
    pub outside: bool,
    /// ไดรฟ์ที่เก็บไม่ได้ต่ออยู่ หรือโฟลเดอร์หายไป
    pub missing: bool,
    pub files: usize,
    pub bytes: u64,
    pub free: u64,
    pub drive: String,
}

#[derive(Clone, serde::Serialize)]
struct Progress {
    phase: Phase,
    done: u64,
    total: u64,
}

fn local_of(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลไม่ได้ {e}"))
}

/// ตอนเปิดโปรแกรม โฟลเดอร์ใหม่ของรุ่นนี้ตามไปที่เก็บที่ย้ายไว้ แล้วเปิดให้หน้าจออ่านรูป
pub fn settle(app: &AppHandle) {
    if let Err(why) = local_of(app).and_then(|local| home::settle(&local)) {
        actlog::note("วางโฟลเดอร์ใหม่ในที่เก็บที่ย้ายไว้ไม่ได้", &why);
    }
    allow_images(app);
}

/// รูปในที่เก็บใหม่ให้หน้าจอเปิดได้ · Tauri เทียบกติกากับที่อยู่จริงหลังคลี่ทางเชื่อม
fn allow_images(app: &AppHandle) {
    let Ok(local) = local_of(app) else { return };
    for part in home::PARTS {
        let link = local.join(part);
        if std::fs::read_link(&link).is_ok()
            && let Ok(real) = std::fs::canonicalize(&link)
            && let Err(e) = app.asset_protocol_scope().allow_directory(&real, true)
        {
            actlog::note("เปิดรูปจากที่เก็บใหม่ไม่ได้", &format!("{} {e}", real.display()));
        }
    }
}

#[tauri::command]
pub async fn jav_home_info(app: AppHandle) -> Result<HomeInfo, String> {
    let local = local_of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let now = home::root_now(&local);
        let (files, bytes, missing) = home::count(&local);
        let root = now.clone().unwrap_or(local);
        HomeInfo {
            outside: now.is_some(),
            missing,
            files,
            bytes,
            free: crate::app::outfile::free_space(&root),
            drive: crate::app::outfile::drive_letter(&root),
            root: root.display().to_string(),
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// ย้ายไปโฟลเดอร์ที่เลือก · ไม่ส่งที่อยู่คือย้ายกลับ AppData · คืนคำเตือนถ้าลบของเดิมไม่หมด
#[tauri::command]
pub async fn jav_home_move(app: AppHandle, dest: Option<String>) -> Result<Option<String>, String> {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err("กำลังย้ายอยู่".into());
    }
    let busy = Busy;
    STOP.store(false, Ordering::SeqCst);
    let local = local_of(&app)?;
    let root = dest
        .map(|d| home::root_for(Path::new(d.trim()), &local))
        .transpose()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _busy = busy;
        let last = Mutex::new(None::<(Phase, Instant)>);
        let tick = |phase: Phase, done: u64, total: u64| {
            let mut l = last.lock_or_recover();
            let soon = matches!(*l, Some((p, at)) if p == phase && at.elapsed() < Duration::from_millis(100));
            if soon && done < total {
                return;
            }
            *l = Some((phase, Instant::now()));
            let _ = app.emit("jav-home-progress", Progress { phase, done, total });
        };
        let hold = || (covers::hold(), site_store::hold());
        let done = home::move_to(&local, root.as_deref(), hold, &tick, &STOP);
        allow_images(&app);
        let to = root.unwrap_or(local).display().to_string();
        match &done {
            Ok(left) => actlog::note(
                "ย้ายที่เก็บข้อมูลหนังผู้ใหญ่",
                &format!("ไป {to} {}", left.as_deref().unwrap_or("ครบ")),
            ),
            Err(e) => actlog::note("ย้ายที่เก็บข้อมูลหนังผู้ใหญ่ไม่สำเร็จ", &format!("ไป {to} {e}")),
        }
        done
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ยกเลิกระหว่างคัดลอก · เลยขั้นสลับไปแล้วไม่มีผล
#[tauri::command]
pub fn jav_home_stop() {
    STOP.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub fn jav_home_open(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let local = local_of(&app)?;
    let root = home::root_now(&local).unwrap_or(local);
    if !root.is_dir() {
        return Err(format!("หา {} ไม่เจอ ไดรฟ์อาจถอดออกอยู่", root.display()));
    }
    app.opener()
        .open_path(root.to_string_lossy(), None::<&str>)
        .map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้ {e}"))
}
