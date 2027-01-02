//! ภาพตัวอย่างตอนชี้เส้นเวลาของทั้งเรื่อง ถอดล่วงหน้าเป็นงานเบื้องหลังครั้งเดียวต่อหนังหนึ่งเรื่อง แบบที่ Plex กับ Jellyfin ทำ (BUGS ข้อ 175.71) · สูง 108 จุด JPEG ภาพละไม่กี่ KB
//! ถอดสองรอบ ชื่อไฟล์ทุกภาพคือเวลาของภาพนั้นหน่วยมิลลิวินาทีนับจากต้นไฟล์
//! รอบแรก ถอดเฉพาะคีย์เฟรม เร็ว ได้ภาพทั้งเรื่องในไม่กี่นาที แต่คีย์เฟรมบางเรื่องห่างกันถึง 10 วินาที ภาพที่ใกล้ที่สุดอาจเป็นคนละช็อตกับจุดที่ชี้
//! รอบสอง ถอดทุกเฟรมแล้วเก็บเฟรมแรกของทุกช่วง 2 วินาทีลงโฟลเดอร์ x ภาพตรงฉากเสมอ หนังสองชั่วโมง 1080p ราว 12 นาทีที่ 3 เธรด (BUGS ข้อ 177.2)
//! เลือกเฟรมด้วยตัวกรอง select ที่ดูเวลาจริงของเฟรม ห้ามใช้ตัวกรอง fps ลองกับ shin godzilla แล้วภาพเลื่อนจากเวลาจริงหลายวินาที คนละฉากกับที่ mpv เล่น
//! (BUGS ข้อ 175.101 "ทำไมภาพในจอเล็กกับจอใหญ่ไม่ใช่ภาพเดียวกัน" ที่ 29:33 · วัด 30 จุดช่วง 28:40 ถึง 29:38 แบบ select ตรงกับเฟรมจริงทุกจุด)
//! เก็บที่โฟลเดอร์แคชของหน้าเฟรม trick2/<รหัสของไฟล์> ไฟล์หนังเปลี่ยนขนาดหรือเวลาแก้แล้วรหัสเปลี่ยน ถอดใหม่ · รอบแรกครบมีไฟล์ done รอบสองครบมีไฟล์ xdone
//! ใช้ 3 เธรด รอบแรกความสำคัญต่ำกว่าปกติ รอบสองความสำคัญต่ำสุด ไม่แย่งเครื่องตอนดูหนัง · ส่งเหตุการณ์ trick-progress ทุกวินาที · อ่านไฟล์หนังอย่างเดียว
use std::collections::HashSet;
use std::ffi::OsString;
use std::hash::{Hash, Hasher};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::app::last_words::{last_words, why};
use crate::app::lock::LockExt;
use crate::app::tools::{BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW, tool_command, tools_dir};

/// โฟลเดอร์ในแคช · ภาพชุดเดิม (trick ตั้งชื่อตามลำดับ) ภาพผิดเวลา ไม่ใช้ต่อ
const SUB: &str = "trick2";
/// โฟลเดอร์ย่อยของภาพตรงฉากรอบสอง
const EXACT: &str = "x";
/// ความสูงของภาพ เท่าภาพตอนชี้ (PEEK_H ใน Timeline.tsx)
pub const HEIGHT: u32 = 108;
const IDLE_PRIORITY_CLASS: u32 = 0x0000_0040;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TrickInfo {
    movie: String,
    dir: String,
    times: Vec<u64>,
    done: bool,
    exact: Vec<u64>,
    exact_done: bool,
}

/// หนังที่กำลังถอด กับหนังที่ปิดระหว่างยังถอดอยู่ (งานถอดเห็นแล้วหยุด ffmpeg แล้วลบโฟลเดอร์เอง BUGS ข้อ 175.72)
/// อยู่ใต้ล็อกเดียวกัน เดิมแยกสองล็อก ปิดหนังตรงช่องว่างตอนงานจบ ชื่อค้างในรายการปิด เปิดเรื่องเดิมรอบหน้าภาพตัวอย่างถูกลบทันที (BUGS ข้อ 334.3 รายงาน Gemini ข้อ 2)
#[derive(Default)]
pub(crate) struct Jobs {
    pub running: HashSet<String>,
    pub dropped: HashSet<String>,
    /// เปิดเรื่องเดิมกลับมาระหว่างที่งานเก่ากำลังเลิก จบแล้วต้องเริ่มใหม่
    pub again: HashSet<String>,
}

/// งานถอดจบแล้วต้องทำอะไรต่อ
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum After {
    Keep,
    /// หนังถูกปิด ลบโฟลเดอร์
    Clear,
    /// หนังถูกปิดแล้วเปิดกลับมา ล้างของครึ่งทางแล้วถอดใหม่ งานยังนับว่ากำลังทำ
    Again,
}

impl Jobs {
    /// เริ่มงานของหนังเรื่องนี้ · กำลังถอดอยู่แล้วคืน false · ล้างชื่อที่อาจค้างในรายการปิดจากรอบก่อน
    pub(crate) fn start(&mut self, movie: &str) -> bool {
        if !self.running.insert(movie.to_string()) {
            if self.dropped.contains(movie) {
                self.again.insert(movie.to_string());
            }
            return false;
        }
        self.dropped.remove(movie);
        self.again.remove(movie);
        true
    }
    /// งานจบ
    pub(crate) fn finish(&mut self, movie: &str) -> After {
        let (dropped, again) = (self.dropped.remove(movie), self.again.remove(movie));
        if dropped && again {
            return After::Again;
        }
        self.running.remove(movie);
        if dropped { After::Clear } else { After::Keep }
    }
    /// ปิดหนัง · กำลังถอดอยู่ บอกงานให้หยุดแล้วคืน true · ไม่ได้ถอดอยู่คืน false ให้ผู้เรียกลบโฟลเดอร์เอง
    pub(crate) fn drop_movie(&mut self, movie: &str) -> bool {
        if !self.running.contains(movie) {
            return false;
        }
        self.dropped.insert(movie.to_string());
        self.again.remove(movie);
        true
    }
}

static JOBS: Mutex<Option<Jobs>> = Mutex::new(None);

fn with_jobs<R>(f: impl FnOnce(&mut Jobs) -> R) -> R {
    f(JOBS.lock_or_recover().get_or_insert_with(Jobs::default))
}

/// รหัสโฟลเดอร์ของหนังหนึ่งเรื่อง จากที่อยู่ ขนาด และเวลาแก้ไฟล์
pub(crate) fn key_of(movie: &Path) -> String {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    movie.to_string_lossy().to_lowercase().hash(&mut h);
    if let Ok(m) = std::fs::metadata(movie) {
        m.len().hash(&mut h);
        if let Ok(t) = m.modified() {
            t.duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_secs())
                .hash(&mut h);
        }
    }
    format!("{:016x}", h.finish())
}

/// ส่วนท้ายที่เหมือนกันของสองรอบ ส่งภาพตามลำดับที่ถอดได้ ไม่เรียงใหม่ ไม่ทิ้ง ไม่เติม ชื่อไฟล์คือเวลาของภาพหน่วยมิลลิวินาที
fn tail_args(vf: String, dir: &Path) -> Vec<OsString> {
    vec![
        "-map".into(),
        "0:V:0".into(),
        "-an".into(),
        "-sn".into(),
        "-dn".into(),
        "-vf".into(),
        vf.into(),
        "-fps_mode".into(),
        "passthrough".into(),
        "-enc_time_base".into(),
        "1:1000".into(),
        "-frame_pts".into(),
        "1".into(),
        "-c:v".into(),
        "mjpeg".into(),
        "-q:v".into(),
        "6".into(),
        super::calc::numbered_out(dir, "%d.jpg"),
    ]
}

/// คำสั่ง ffmpeg รอบแรก ถอดทุกคีย์เฟรมทั้งเรื่อง
/// ข้ามคีย์เฟรมที่เวลาถอยหลังจากภาพก่อนหน้า หนัง x265 บางเรื่องส่งคีย์เฟรมสลับลำดับ ตัวเข้ารหัส JPEG ไม่รับภาพเวลาถอยหลังแล้ว ffmpeg หยุดทั้งงาน
/// (BUGS ข้อ 177.9 shin godzilla ล้มที่ 1:26:55 ภาพเล็กหลังจากนั้นไม่มี) ช่วงที่ข้าม รอบสองเติมภาพตรงฉากให้
pub(crate) fn trick_args(movie: &Path, dir: &Path, pre: &str) -> Vec<OsString> {
    let mut a: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-threads".into(),
        "3".into(),
        "-skip_frame".into(),
        "nokey".into(),
        "-i".into(),
        movie.into(),
    ];
    a.extend(tail_args(format!("select='isnan(prev_selected_t)+gt(t\\,prev_selected_t)',{pre}scale=-2:{HEIGHT}:flags=fast_bilinear"), dir));
    a
}

/// คำสั่ง ffmpeg รอบสอง ถอดทุกเฟรม เก็บเฟรมแรกของทุกช่วง 2 วินาที (ช่วงที่ floor(t/2) เปลี่ยน) · เลือกก่อนแปลงแสงกับย่อ เฟรมที่ทิ้งไม่ต้องทำต่อ
pub(crate) fn exact_args(movie: &Path, dir: &Path, pre: &str) -> Vec<OsString> {
    let mut a: Vec<OsString> = vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-threads".into(),
        "3".into(),
        "-i".into(),
        movie.into(),
    ];
    a.extend(tail_args(format!("select='isnan(prev_selected_t)+gte(floor(t/2)\\,floor(prev_selected_t/2)+1)',{pre}scale=-2:{HEIGHT}:flags=fast_bilinear"), dir));
    a
}

/// เวลาของภาพที่ถอดแล้ว (มิลลิวินาที เรียงน้อยไปมาก) อ่านจากชื่อไฟล์
pub(crate) fn times_of(dir: &Path) -> Vec<u64> {
    let mut v: Vec<u64> = std::fs::read_dir(dir)
        .map(|r| {
            r.flatten()
                .filter_map(|e| {
                    e.file_name()
                        .to_string_lossy()
                        .strip_suffix(".jpg")
                        .and_then(|n| n.parse().ok())
                })
                .collect()
        })
        .unwrap_or_default();
    v.sort_unstable();
    v
}

fn info_of(movie: &str, dir: &Path) -> TrickInfo {
    let x = dir.join(EXACT);
    TrickInfo {
        movie: movie.to_string(),
        dir: dir.to_string_lossy().to_string(),
        times: times_of(dir),
        done: dir.join("done").is_file(),
        exact: times_of(&x),
        exact_done: dir.join("xdone").is_file(),
    }
}

fn is_dropped(movie: &str) -> bool {
    with_jobs(|j| j.dropped.contains(movie))
}

/// รัน ffmpeg จนจบ ระหว่างนั้นส่งความคืบหน้าทุกวินาที · Some(สำเร็จไหม) · None = ปิดหนังระหว่างถอด หยุด ffmpeg แล้ว
/// ล้มแล้วจดเหตุลงบันทึกการใช้งาน ภาพตัวอย่างไม่มาแต่หน้าดูหนังยังใช้ได้ จึงไม่ขึ้นแถบ (BUGS ข้อ 1534)
fn run_ff(mut cmd: Command, movie: &str, send: &dyn Fn()) -> Option<bool> {
    let failed = |why: &str| {
        crate::app::actlog::note("ถอดภาพตัวอย่างบนเส้นเวลาไม่สำเร็จ", &format!("{movie} {why}"));
        Some(false)
    };
    let mut child = match cmd.stderr(std::process::Stdio::piped()).spawn() {
        Ok(child) => child,
        Err(e) => return failed(&e.to_string()),
    };
    // ผูก ffmpeg ให้ตายตามโปรแกรมแบบทุกจุดที่เปิดเครื่องมือ เดิมไม่ผูก ปิดโปรแกรมกลางการถอด ffmpeg ค้างทำงานต่อ ถือไฟล์หนังไว้ (BUGS ข้อ 334.1 รายงาน Gemini ข้อ 1)
    crate::app::winutil::kill_with_app(&child);
    let said = child.stderr.take().map(last_words);
    loop {
        match child.try_wait() {
            Ok(Some(st)) if st.success() => return Some(true),
            Ok(Some(st)) => {
                return failed(&why(said, Some(&st)));
            }
            Ok(None) => {
                if is_dropped(movie) {
                    let _ = child.kill();
                    let _ = child.wait();
                    return None;
                }
                send();
                std::thread::sleep(Duration::from_secs(1));
            }
            Err(e) => return failed(&e.to_string()),
        }
    }
}

/// ลบไฟล์ภาพในโฟลเดอร์ (ไม่แตะโฟลเดอร์ย่อย) ภาพที่ค้างจากรอบที่ถูกปิดกลางทางอาจเขียนไม่ครบ
fn clear_files(dir: &Path) {
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if e.path().is_file() {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

/// ถอดสองรอบของเรื่องหนึ่งจนจบหรือหนังถูกปิด · ของครึ่งทางจากรอบก่อนล้างทิ้งก่อน
fn take_all(tools: &Path, film: &Path, movie: &str, dir: &Path, send: &dyn Fn()) {
    let key_done = dir.join("done").is_file();
    if !key_done {
        clear_files(dir);
    }
    clear_files(&dir.join(EXACT));
    let pre = &super::hdr::sdr_pre(&super::hdr::color_of(tools, film));
    if !key_done {
        let mut cmd = tool_command(tools, "ffmpeg", trick_args(film, dir, pre));
        cmd.creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS);
        match run_ff(cmd, movie, send) {
            Some(true) => {
                let _ = std::fs::write(dir.join("done"), b"1");
            }
            Some(false) => {}
            None => return,
        }
    }
    send();
    let mut cmd = tool_command(tools, "ffmpeg", exact_args(film, &dir.join(EXACT), pre));
    cmd.creation_flags(CREATE_NO_WINDOW | IDLE_PRIORITY_CLASS);
    if run_ff(cmd, movie, send) == Some(true) {
        let _ = std::fs::write(dir.join("xdone"), b"1");
    }
}

/// เริ่มถอดภาพตัวอย่างของทั้งเรื่องถ้ายังไม่มี · รอบแรกถอดครบแล้วเริ่มรอบสองต่อเลย · คืนโฟลเดอร์ เวลาของภาพที่ถอดแล้ว และถอดครบหรือยัง
#[tauri::command]
pub async fn trick_start(app: AppHandle, movie: String) -> Result<TrickInfo, String> {
    let root = super::full::cache_root(&app)?;
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&movie);
        if !p.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let dir = root.join(SUB).join(key_of(&p));
        if dir.join("xdone").is_file() {
            return Ok(info_of(&movie, &dir));
        }
        std::fs::create_dir_all(dir.join(EXACT)).map_err(|e| e.to_string())?;
        if !with_jobs(|j| j.start(&movie)) {
            return Ok(info_of(&movie, &dir));
        }
        let (m2, d2, app2) = (movie.clone(), dir.clone(), app.clone());
        std::thread::spawn(move || {
            let send = || {
                let _ = app2.emit("trick-progress", info_of(&m2, &d2));
            };
            loop {
                take_all(&tools, &p, &m2, &d2, &send);
                match with_jobs(|j| j.finish(&m2)) {
                    After::Keep => break send(),
                    After::Clear => {
                        let _ = std::fs::remove_dir_all(&d2);
                        break;
                    }
                    After::Again => {}
                }
            }
        });
        Ok(info_of(&movie, &dir))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ปิดหนังแล้วลบภาพตัวอย่างของเรื่องนั้น ไม่เก็บไว้เปลืองที่ เปิดใหม่ค่อยถอดใหม่ (BUGS ข้อ 175.72 "ถ้าปิดหนังก็ลบเเคชไปเลย เปลือง")
/// ยังถอดอยู่ บอกงานถอดให้หยุด ffmpeg แล้วลบเอง
#[tauri::command]
pub async fn trick_drop(app: AppHandle, movie: String) -> Result<(), String> {
    let root = super::full::cache_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        if with_jobs(|j| j.drop_movie(&movie)) {
            return Ok(());
        }
        let dir = root.join(SUB).join(key_of(Path::new(&movie)));
        if dir.exists() {
            std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
        }
        // ภาพชุดเดิมที่ตั้งชื่อตามลำดับ (เวลาผิด) ลบทิ้งด้วย
        let old = root.join("trick");
        if old.exists() {
            let _ = std::fs::remove_dir_all(&old);
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "trick_tests.rs"]
mod tests;
