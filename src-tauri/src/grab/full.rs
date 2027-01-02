//! แคชภาพเต็มของภาพขยาย (BUGS ข้อ 170 ขั้น 1 · ROADMAP 28.21 28.22.4 28.24.5 28.27.6)
//! ภาพเต็มขนาดจริงของหนังเป็น PNG ห้ามย่อ (จุดภาพไม่จัตุรัสขยายด้านเดียวให้สัดส่วนถูก) เขียนลง <ข้อมูลโปรแกรม>/grab/<รอบ>/<เลขเฟรม>.png
//! หน้าจอขอเป็นก้อน ±1 วินาทีรอบเฟรมที่ดู ffmpeg ถอดรวดเดียวทั้งก้อน · ส่งความคืบหน้าทีละเฟรมที่เขียนเสร็จ หน้าจอคิดเวลาที่เหลือเอง
//! ลบเฟรมที่หลุดช่วงด้วย grab_clean · ออกจากหน้าหรือเปลี่ยนเรื่องล้างทั้งรอบ · โปรแกรมเปิดใหม่กวาดทั้งโฟลเดอร์ grab ทิ้ง (lib.rs)
//! ไม่แตะไฟล์หนัง
use std::collections::HashSet;
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;

use serde_json::json;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager};

use super::calc;
use crate::app::last_words::{last_words, why};
use crate::app::tools::tools_dir;
use crate::video::vidframes::seek_args;

/// งานที่กำลังรันกับงานที่สั่งหยุดแล้ว (เลขงานจากหน้าจอ) · สั่งหยุดงานที่จบไปแล้วไม่จดค้าง เลขซ้ำหลังหน้าโหลดใหม่จึงไม่โดนหยุดผิดงาน (ผู้ช่วยตรวจทาน ข้อ 8)
static RUNNING: Mutex<Option<HashSet<u64>>> = Mutex::new(None);
static STOPPED: Mutex<Option<HashSet<u64>>> = Mutex::new(None);
fn stopped(job: u64) -> bool {
    STOPPED
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.contains(&job)))
        .unwrap_or(false)
}
fn running(job: u64) -> bool {
    RUNNING
        .lock()
        .ok()
        .and_then(|r| r.as_ref().map(|r| r.contains(&job)))
        .unwrap_or(false)
}

/// โฟลเดอร์แคชตั้งต้นในข้อมูลโปรแกรม (asset protocol เปิดให้หน้าจออ่าน tauri.conf.json)
pub fn default_cache_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("grab"))
}

/// ไฟล์ป้ายในโฟลเดอร์แคชที่โปรแกรมสร้างเอง · ตัวกวาดลบของข้างในถาวร ต้องแน่ใจว่าไม่ใช่โฟลเดอร์ของผู้ใช้ (BUGS ข้อ 1526)
pub const MARK: &str = ".medikammer-cache";

/// โฟลเดอร์แคชในที่ที่ผู้ใช้เลือก · มีโฟลเดอร์ชื่อเดียวกันของผู้ใช้อยู่ก่อน ใช้ชื่ออื่น
fn own_root(dir: &Path) -> PathBuf {
    let free = |root: &PathBuf| {
        root.join(MARK).is_file()
            || std::fs::read_dir(root).map_or_else(
                |e| e.kind() == std::io::ErrorKind::NotFound,
                |mut all| all.next().is_none(),
            )
    };
    let more = (2..50).map(|n| format!("medikammer-grab-{n}"));
    let names = ["grab".to_string(), "medikammer-grab".into()]
        .into_iter()
        .chain(more);
    let mut roots = names.map(|name| dir.join(name));
    roots
        .find(free)
        .unwrap_or_else(|| dir.join("medikammer-grab"))
}

/// โฟลเดอร์แคชทั้งหมดของระบบเฟรม · ตั้งในหน้าตั้งค่าหัวข้อเฟรมได้ (ที่ว่างไดรฟ์ C น้อย ย้ายไปไดรฟ์อื่น BUGS ข้อ 170.5 ③) ต่อท้ายด้วย grab เสมอ
/// โฟลเดอร์ที่ตั้งเองเปิดสิทธิ์ให้หน้าจออ่านภาพผ่าน asset protocol ตอนใช้ครั้งแรก (แบบโฟลเดอร์จริงใน lib.rs)
pub fn cache_root(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .try_state::<crate::app::store::SettingsStore>()
        .and_then(|st| {
            st.current
                .lock()
                .ok()
                .map(|s| s.frame_img.cache_dir.trim().to_string())
        })
        .unwrap_or_default();
    if dir.is_empty() {
        return default_cache_root(app);
    }
    let root = own_root(Path::new(&dir));
    static ALLOWED: Mutex<Option<PathBuf>> = Mutex::new(None);
    if let Ok(mut a) = ALLOWED.lock()
        && a.as_deref() != Some(root.as_path())
    {
        let made = std::fs::create_dir_all(&root);
        let _ = made.and_then(|()| std::fs::write(root.join(MARK), ""));
        let _ = app.asset_protocol_scope().allow_directory(&root, true);
        *a = Some(root.clone());
    }
    Ok(root)
}

fn run_dir(app: &AppHandle, run: &str) -> Result<PathBuf, String> {
    if !calc::run_ok(run) {
        return Err("ชื่อรอบของแคชไม่ถูกต้อง".into());
    }
    Ok(cache_root(app)?.join(run))
}

/// ตัวเลือก ffmpeg ถอด count เฟรมจาก ss เป็น PNG ขนาดเต็ม ชื่อไฟล์เป็นเลขเฟรมตั้งแต่ n0
/// pre ตัวกรองหน้าสุด (แปลงแสงของหนัง HDR ให้ภาพบนจอไม่ซีด hdr::sdr_pre · หนังธรรมดาว่าง)
pub(crate) fn full_args(
    tools: &Path,
    movie: &Path,
    ss: f64,
    n0: u32,
    count: u32,
    dir: &Path,
    pre: &str,
) -> Vec<OsString> {
    let mut a = seek_args(tools, movie, ss, count);
    // ถอดด้วย 4 เธรดแทนทุกเธรดของเครื่อง (ใส่ก่อน -i คือเธรดของตัวถอด) · BUGS ข้อ 196.2
    if let Some(i) = a.iter().position(|x| x == "-i") {
        a.splice(i..i, ["-threads".into(), "4".into()]);
    }
    // PNG ระดับบีบ 1 ภาพยังครบทุกจุดภาพเหมือนเดิม (PNG ไม่เสียคุณภาพทุกระดับ) ไฟล์ใหญ่ขึ้นบ้างแต่บีบเร็วกว่ามาก · ตัวบีบใช้ 4 เธรด
    a.extend([
        "-an".into(),
        "-sn".into(),
        "-vf".into(),
        format!("{pre}{},format=rgb24", calc::full_filter()).into(),
        "-c:v".into(),
        "png".into(),
        "-compression_level".into(),
        "1".into(),
        "-threads".into(),
        "4".into(),
        "-start_number".into(),
        n0.to_string().into(),
        "-progress".into(),
        "pipe:1".into(),
        "-nostats".into(),
        // เขียนชื่อชั่วคราวแล้วเปลี่ยนชื่อทีเดียว หน้าจอไม่เห็นไฟล์ที่เขียนไม่จบ (ผู้ช่วยตรวจทาน ข้อ 3)
        "-f".into(),
        "image2".into(),
        "-atomic_writing".into(),
        "1".into(),
        calc::numbered_out(dir, "%d.png"),
    ]);
    a
}

/// ถอดภาพเต็ม count เฟรมตั้งแต่เฟรม n0 (ss คือเวลาแบบ seekOf ของเฟรม n0) · เฟรมที่มีไฟล์แล้วหน้าจอไม่ขอซ้ำ
/// ส่ง { done: เฟรมที่เขียนเสร็จ, dir } ทุกครั้งที่ ffmpeg รายงาน แล้ว { end: true, dir } ตอนจบ · คืนจำนวนเฟรมที่เขียน
/// คำขอถอดภาพเต็มของ grab_full · รวมค่าของคำขอเป็นก้อนเดียว หน้าจอส่ง { req: {...} } (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(serde::Deserialize)]
pub struct FullReq {
    pub movie: String,
    pub run: String,
    pub job: u64,
    pub ss: f64,
    pub n0: u32,
    pub count: u32,
}

#[tauri::command]
pub async fn grab_full(
    app: AppHandle,
    req: FullReq,
    out: Channel<serde_json::Value>,
) -> Result<u32, String> {
    let FullReq {
        movie,
        run,
        job,
        ss,
        n0,
        count,
    } = req;
    let tools = tools_dir(&app)?;
    let dir = run_dir(&app, &run)?;
    if let Ok(mut r) = RUNNING.lock() {
        r.get_or_insert_with(HashSet::new).insert(job);
    }
    let res = tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&movie);
        if !p.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        std::fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์แคชไม่ได้ {e}"))?;
        let count = count.clamp(1, calc::MAX_FRAMES);
        let mut child = crate::app::tools::tool_command(
            &tools,
            "ffmpeg",
            full_args(
                &tools,
                &p,
                ss,
                n0,
                count,
                &dir,
                &super::hdr::sdr_pre(&super::hdr::color_of(&tools, &p)),
            ),
        )
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
        crate::app::winutil::kill_with_app(&child);
        let said = child.stderr.take().map(last_words);
        let stdout = child.stdout.take().ok_or("อ่านความคืบหน้าจาก ffmpeg ไม่ได้")?;
        let mut done = 0u32;
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if stopped(job) {
                let _ = child.kill();
                break;
            }
            if let Some(v) = line
                .strip_prefix("frame=")
                .and_then(|v| v.trim().parse::<u32>().ok())
                && v != done
            {
                done = v;
                let _ = out.send(json!({ "done": done, "dir": dir.to_string_lossy() }));
            }
        }
        let status = child.wait().ok();
        let ok = status.is_some_and(|s| s.success());
        let _ = out.send(json!({ "end": true, "dir": dir.to_string_lossy() }));
        if done == 0 && !stopped(job) {
            return Err(format!(
                "ถอดภาพเต็มจากไฟล์หนังไม่ได้ {}",
                why(said, status.as_ref())
            ));
        }
        // ffmpeg ล้มกลางทางหลังเขียนไปบางเฟรม เดิมทิ้งรหัสจบแล้วตอบว่าสำเร็จ เฟรมที่เหลือค้างวงหมุนบนจอไม่จบ (BUGS ข้อ 194.1 จากรายงาน Copilot ข้อ 1)
        // ถอดจนจบไฟล์ก่อนครบจำนวน ffmpeg จบแบบสำเร็จ ไม่นับว่าล้ม · ถูกสั่งหยุดแล้ว kill ไม่นับว่าล้ม
        if !ok && !stopped(job) {
            return Err(format!(
                "ถอดภาพเต็มได้ {done} จาก {count} เฟรม แล้ว ffmpeg หยุดกลางทาง {}",
                why(said, status.as_ref())
            ));
        }
        Ok(done)
    })
    .await
    .map_err(|e| e.to_string());
    if let Ok(mut r) = RUNNING.lock()
        && let Some(r) = r.as_mut()
    {
        r.remove(&job);
    }
    if let Ok(mut s) = STOPPED.lock()
        && let Some(s) = s.as_mut()
    {
        s.remove(&job);
    }
    res?
}

/// หยุดงานถอดภาพเต็ม
#[tauri::command]
pub fn grab_full_stop(job: u64) {
    if running(job)
        && let Ok(mut s) = STOPPED.lock()
    {
        s.get_or_insert_with(HashSet::new).insert(job);
    }
}

/// ลบไฟล์แคชของรอบที่อยู่นอกช่วง keep (เลขเฟรมรวมสองปลาย) · ไม่ส่งช่วง = ลบทั้งรอบ · คืนจำนวนไฟล์ที่ลบ
#[tauri::command(async)]
pub fn grab_clean(app: AppHandle, run: &str, keep: Option<(u32, u32)>) -> Result<u32, String> {
    let dir = run_dir(&app, run)?;
    Ok(clean_dir(&dir, keep))
}

pub(crate) fn clean_dir(dir: &Path, keep: Option<(u32, u32)>) -> u32 {
    let Some((a, b)) = keep else {
        let n = std::fs::read_dir(dir).map_or(0, |r| r.count() as u32);
        let _ = std::fs::remove_dir_all(dir);
        return n;
    };
    let mut n = 0;
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_string();
        let Some(f) = name
            .strip_suffix(".png")
            .and_then(|s| s.parse::<u32>().ok())
        else {
            continue;
        };
        if (f < a || f > b) && std::fs::remove_file(e.path()).is_ok() {
            n += 1;
        }
    }
    n
}

#[cfg(test)]
#[path = "full_tests.rs"]
mod tests;
