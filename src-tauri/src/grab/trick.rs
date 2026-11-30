//! ภาพตัวอย่างตอนชี้เส้นเวลาของทั้งเรื่อง ถอดล่วงหน้าทุก 2 วินาทีเป็นงานเบื้องหลังครั้งเดียวต่อหนังหนึ่งเรื่อง แบบที่ Plex กับ Jellyfin ทำ (BUGS ข้อ 175.71)
//! ffmpeg ถอดเฉพาะคีย์เฟรม เก็บทุกคีย์เฟรม ชื่อไฟล์คือเวลาของภาพนั้นหน่วยมิลลิวินาทีนับจากต้นไฟล์ หน้าจอเลือกคีย์เฟรมสุดท้ายที่ไม่เกินเวลาที่ชี้ · สูง 108 จุด JPEG ภาพละไม่กี่ KB
//! เดิมใช้ตัวกรอง fps ออกภาพทุก 2 วินาที แต่ตัวถอด x265 บางไฟล์ส่งคีย์เฟรมออกมาสลับลำดับ ตัวกรองทิ้งภาพแล้วเอาภาพที่ล้ำหน้ามาเติม ภาพเล็กเป็นคนละฉากกับหนัง
//! (BUGS ข้อ 175.101 "ทำไมภาพในจอเล็กกับจอใหญ่ไม่ใช่ภาพเดียวกัน" shin godzilla ที่ 29:33)
//! เก็บที่โฟลเดอร์แคชของหน้าเฟรม trick2/<รหัสของไฟล์> ไฟล์หนังเปลี่ยนขนาดหรือเวลาแก้แล้วรหัสเปลี่ยน ถอดใหม่ · ถอดครบแล้วมีไฟล์ done
//! ใช้ 3 เธรด ความสำคัญต่ำกว่าปกติ คอมไม่ค้าง · ส่งเหตุการณ์ trick-progress ทุกวินาทีบอกจำนวนภาพที่ถอดแล้ว · อ่านไฟล์หนังอย่างเดียว
use std::collections::HashSet;
use std::ffi::OsString;
use std::hash::{Hash, Hasher};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::app::tools::{tool_command, tools_dir, CREATE_NO_WINDOW};

/// โฟลเดอร์ในแคช · ภาพชุดเดิม (trick ตั้งชื่อตามลำดับ) ภาพผิดเวลา ไม่ใช้ต่อ
const SUB: &str = "trick2";
/// ความสูงของภาพ เท่าภาพตอนชี้ (PEEK_H ใน Timeline.tsx)
pub const HEIGHT: u32 = 108;
const BELOW_NORMAL_PRIORITY_CLASS: u32 = 0x0000_4000;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TrickInfo { movie: String, dir: String, times: Vec<u64>, done: bool }

static RUNNING: Mutex<Option<HashSet<String>>> = Mutex::new(None);
/// หนังที่ปิดระหว่างยังถอดอยู่ งานถอดเห็นแล้วหยุด ffmpeg แล้วลบโฟลเดอร์เอง (BUGS ข้อ 175.72)
static DROPPED: Mutex<Option<HashSet<String>>> = Mutex::new(None);

/// รหัสโฟลเดอร์ของหนังหนึ่งเรื่อง จากที่อยู่ ขนาด และเวลาแก้ไฟล์
pub(crate) fn key_of(movie: &Path) -> String {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    movie.to_string_lossy().to_lowercase().hash(&mut h);
    if let Ok(m) = std::fs::metadata(movie) {
        m.len().hash(&mut h);
        if let Ok(t) = m.modified() { t.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0).hash(&mut h); }
    }
    format!("{:016x}", h.finish())
}

/// คำสั่ง ffmpeg ถอดทุกคีย์เฟรมทั้งเรื่อง ชื่อไฟล์คือเวลาของภาพหน่วยมิลลิวินาที (ส่งภาพตามลำดับที่ถอดได้ ไม่เรียงใหม่ ไม่ทิ้ง ไม่เติม)
pub(crate) fn trick_args(movie: &Path, dir: &Path, pre: &str) -> Vec<OsString> {
    let fps = format!("{pre}scale=-2:{HEIGHT}:flags=fast_bilinear");
    vec!["-v".into(), "error".into(), "-nostdin".into(), "-threads".into(), "3".into(), "-skip_frame".into(), "nokey".into(),
        "-i".into(), movie.into(), "-map".into(), "0:V:0".into(), "-an".into(), "-sn".into(), "-dn".into(),
        "-vf".into(), fps.into(), "-fps_mode".into(), "passthrough".into(), "-enc_time_base".into(), "1:1000".into(), "-frame_pts".into(), "1".into(),
        "-c:v".into(), "mjpeg".into(), "-q:v".into(), "6".into(), dir.join("%d.jpg").into_os_string()]
}

/// เวลาของภาพที่ถอดแล้ว (มิลลิวินาที เรียงน้อยไปมาก) อ่านจากชื่อไฟล์
pub(crate) fn times_of(dir: &Path) -> Vec<u64> {
    let mut v: Vec<u64> = std::fs::read_dir(dir).map(|r| r.flatten().filter_map(|e| e.file_name().to_string_lossy().strip_suffix(".jpg").and_then(|n| n.parse().ok())).collect()).unwrap_or_default();
    v.sort_unstable();
    v
}

/// เริ่มถอดภาพตัวอย่างของทั้งเรื่องถ้ายังไม่มี · คืนโฟลเดอร์ เวลาของภาพที่ถอดแล้ว และถอดครบหรือยัง
#[tauri::command]
pub async fn trick_start(app: AppHandle, movie: String) -> Result<TrickInfo, String> {
    let root = super::full::cache_root(&app)?;
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&movie);
        if !p.exists() { return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string()); }
        let dir = root.join(SUB).join(key_of(&p));
        let info = |done: bool| TrickInfo { movie: movie.clone(), dir: dir.to_string_lossy().to_string(), times: times_of(&dir), done };
        if dir.join("done").is_file() { return Ok(info(true)); }
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut run = RUNNING.lock().map_err(|e| e.to_string())?;
        let set = run.get_or_insert_with(HashSet::new);
        if !set.insert(movie.clone()) { return Ok(info(false)); }
        drop(run);
        // ถอดใหม่ตั้งแต่ต้น ภาพที่ค้างจากรอบที่ถูกปิดกลางทางอาจเขียนไม่ครบ
        for e in std::fs::read_dir(&dir).into_iter().flatten().flatten() { let _ = std::fs::remove_file(e.path()); }
        let pre = super::hdr::sdr_pre(&super::hdr::color_of(&tools, &p));
        let mut cmd = tool_command(&tools, "ffmpeg", trick_args(&p, &dir, pre));
        cmd.creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
        let (m2, d2, app2) = (movie.clone(), dir.clone(), app.clone());
        std::thread::spawn(move || {
            let send = |done: bool| { let _ = app2.emit("trick-progress", TrickInfo { movie: m2.clone(), dir: d2.to_string_lossy().to_string(), times: times_of(&d2), done }); };
            let ok = match cmd.spawn() {
                Ok(mut child) => loop {
                    match child.try_wait() {
                        Ok(Some(st)) => break st.success(),
                        Ok(None) => {
                            if DROPPED.lock().ok().is_some_and(|d| d.as_ref().is_some_and(|s| s.contains(&m2))) { let _ = child.kill(); let _ = child.wait(); break false; }
                            send(false); std::thread::sleep(Duration::from_secs(1));
                        }
                        Err(_) => break false,
                    }
                },
                Err(_) => false,
            };
            let dropped = DROPPED.lock().ok().and_then(|mut d| d.as_mut().map(|s| s.remove(&m2))).unwrap_or(false);
            if dropped { let _ = std::fs::remove_dir_all(&d2); } else if ok { let _ = std::fs::write(d2.join("done"), b"1"); }
            if let Ok(mut r) = RUNNING.lock() { if let Some(s) = r.as_mut() { s.remove(&m2); } }
            if dropped { return; }
            send(ok);
        });
        Ok(info(false))
    }).await.map_err(|e| e.to_string())?
}

/// ปิดหนังแล้วลบภาพตัวอย่างของเรื่องนั้น ไม่เก็บไว้เปลืองที่ เปิดใหม่ค่อยถอดใหม่ (BUGS ข้อ 175.72 "ถ้าปิดหนังก็ลบเเคชไปเลย เปลือง")
/// ยังถอดอยู่ บอกงานถอดให้หยุด ffmpeg แล้วลบเอง
#[tauri::command]
pub async fn trick_drop(app: AppHandle, movie: String) -> Result<(), String> {
    let root = super::full::cache_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let running = RUNNING.lock().ok().is_some_and(|r| r.as_ref().is_some_and(|s| s.contains(&movie)));
        if running {
            if let Ok(mut d) = DROPPED.lock() { d.get_or_insert_with(HashSet::new).insert(movie); }
            return Ok(());
        }
        let dir = root.join(SUB).join(key_of(Path::new(&movie)));
        if dir.exists() { std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?; }
        // ภาพชุดเดิมที่ตั้งชื่อตามลำดับ (เวลาผิด) ลบทิ้งด้วย
        let old = root.join("trick");
        if old.exists() { let _ = std::fs::remove_dir_all(&old); }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "trick_tests.rs"]
mod tests;
