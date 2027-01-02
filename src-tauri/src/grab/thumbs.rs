//! ภาพเล็กของช่วงเวลา กับภาพเล็กตอนชี้เส้นเวลา (BUGS ข้อ 170 ขั้น 1)
//! ภาพเล็กแตกรวดเดียวทั้งช่วงที่ขนาดภาพเล็กใหญ่สุดของตาราง บีบ JPEG คุณภาพ 50 (ROADMAP 28.21 28.27.5)
//! ffmpeg ส่งภาพดิบ rgb24 ขนาดตายตัวออกท่อ ตัดทีละ w × h × 3 ไบต์ แล้วบีบด้วย crate image ให้ได้คุณภาพ 50 ตรงตามที่เคาะ
//! ส่งทีละภาพผ่าน Channel ภาพเล็กค่อย ๆ ขึ้นตามที่แตกเสร็จ · หยุดด้วย grab_thumbs_stop(เลขงาน) เฉพาะงานนั้น · ไม่เขียนไฟล์ ไม่แตะไฟล์หนัง
use std::collections::HashSet;
use std::ffi::OsString;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Mutex;
use std::time::Duration;

use tauri::AppHandle;
use tauri::ipc::{Channel, InvokeResponseBody};

use crate::app::last_words::{last_words, why};
use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};
use crate::video::vidframes::seek_args;

/// งานที่กำลังแตกภาพเล็กอยู่ กับงานที่สั่งหยุดแล้ว (เลขงานจากหน้าจอ) · หยุดเฉพาะงานนั้น งานอื่นที่รันพร้อมกันไม่โดนตัด (ผู้ช่วยตรวจทาน ข้อ 1)
static RUNNING: Mutex<Option<HashSet<u64>>> = Mutex::new(None);
static STOPPED: Mutex<Option<HashSet<u64>>> = Mutex::new(None);
fn stopped(job: u64) -> bool {
    STOPPED
        .lock()
        .ok()
        .and_then(|s| s.as_ref().map(|s| s.contains(&job)))
        .unwrap_or(false)
}
fn begin(job: u64) {
    if let Ok(mut r) = RUNNING.lock() {
        r.get_or_insert_with(HashSet::new).insert(job);
    }
}
fn end(job: u64) {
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
}

/// คุณภาพ JPEG ของภาพเล็ก (พี่กันเคาะ 28.27.5 "หมายถึงการบีบ jpeg สิ")
pub const THUMB_QUALITY: u8 = 50;

/// ตัวเลือก ffmpeg แตก count เฟรมจาก ss เป็นภาพดิบ rgb24 ขนาด w × h
/// pre ตัวกรองหน้าสุด (แปลงแสงของหนัง HDR hdr::sdr_pre · หนังธรรมดาว่าง)
pub(crate) fn thumb_args(
    tools: &Path,
    movie: &Path,
    ss: f64,
    count: u32,
    w: u32,
    h: u32,
    pre: &str,
) -> Vec<OsString> {
    let mut a = seek_args(tools, movie, ss, count);
    a.extend([
        "-an".into(),
        "-sn".into(),
        "-vf".into(),
        format!("{pre}scale={w}:{h}:flags=bilinear,setsar=1,format=rgb24").into(),
        "-f".into(),
        "rawvideo".into(),
        "-".into(),
    ]);
    a
}

/// ภาพดิบหนึ่งภาพเป็น JPEG
pub fn jpeg_of(rgb: &[u8], w: u32, h: u32, q: u8) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, q)
        .encode(rgb, w, h, image::ExtendedColorType::Rgb8)
        .map_err(|e| format!("บีบภาพเล็กไม่ได้ {e}"))?;
    Ok(out)
}

/// ขนาดภาพเล็กที่ ffmpeg รับ ด้านละเป็นเลขคู่ 32 ถึง 1920
fn even(v: u32) -> u32 {
    (v.clamp(32, 1920) / 2) * 2
}

/// แตกภาพเล็ก count เฟรมจาก ss (เวลาแบบ seekOf ของหน้าจอ เฟรมแรกที่ได้คือเฟรมที่ขอ) · ส่ง JPEG ทีละภาพตามลำดับเฟรม
/// คำขอภาพเล็กของ grab_thumbs · รวมค่าของคำขอเป็นก้อนเดียว หน้าจอส่ง { req: {...} } (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(serde::Deserialize)]
pub struct ThumbsReq {
    pub movie: String,
    pub job: u64,
    pub ss: f64,
    pub count: u32,
    pub w: u32,
    pub h: u32,
}

#[tauri::command]
pub async fn grab_thumbs(
    app: AppHandle,
    req: ThumbsReq,
    out: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    let ThumbsReq {
        movie,
        job,
        ss,
        count,
        w,
        h,
    } = req;
    let tools = tools_dir(&app)?;
    begin(job);
    let r = tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&movie);
        if !p.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let (w, h) = (even(w), even(h));
        let count = count.clamp(1, super::calc::MAX_FRAMES);
        let mut child = crate::app::tools::tool_command(
            &tools,
            "ffmpeg",
            thumb_args(
                &tools,
                &p,
                ss,
                count,
                w,
                h,
                &super::hdr::sdr_pre(&super::hdr::color_of(&tools, &p)),
            ),
        )
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เรียก ffmpeg ไม่ได้: {e}"))?;
        crate::app::winutil::kill_with_app(&child);
        let said = child.stderr.take().map(last_words);
        let mut stdout = child.stdout.take().ok_or("อ่านภาพจาก ffmpeg ไม่ได้")?;
        let size = (w * h * 3) as usize;
        let mut buf = vec![0u8; size];
        let mut sent = 0u32;
        while sent < count {
            if stopped(job) {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(sent);
            }
            if stdout.read_exact(&mut buf).is_err() {
                break;
            }
            let jpg = jpeg_of(&buf, w, h, THUMB_QUALITY)?;
            if out.send(InvokeResponseBody::Raw(jpg)).is_err() {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(sent);
            }
            sent += 1;
        }
        let status = child.wait().ok();
        if sent == 0 && !stopped(job) {
            let why = why(said, status.as_ref());
            return Err(format!("แตกภาพจากไฟล์หนังไม่ได้ {why}"));
        }
        Ok(sent)
    })
    .await
    .map_err(|e| e.to_string());
    end(job);
    r?
}

/// หยุดงานแตกภาพเล็กงานนี้ · จดเฉพาะงานที่ยังรันอยู่ เลขงานที่จบไปแล้วไม่ค้าง
#[tauri::command]
pub fn grab_thumbs_stop(job: u64) {
    let running = RUNNING
        .lock()
        .ok()
        .and_then(|r| r.as_ref().map(|r| r.contains(&job)))
        .unwrap_or(false);
    if running && let Ok(mut s) = STOPPED.lock() {
        s.get_or_insert_with(HashSet::new).insert(job);
    }
}

/// ภาพเล็กตอนชี้เส้นเวลา กระโดดไป keyframe ใกล้ที่สุดก่อนเวลานั้นแล้วเอาภาพแรก ขึ้นเร็วแต่อาจคลาดจากจุดที่ชี้นิดหน่อย (28.22.5)
pub(crate) fn peek_args(movie: &Path, t: f64, h: u32, pre: &str) -> Vec<OsString> {
    // อ่านหัวไฟล์สั้น ถอดแค่คีย์เฟรม ย่อแบบเร็ว ภาพเดิมทุกจุด (ภาพแรกหลังกระโดดเป็นคีย์เฟรมอยู่แล้ว) เร็วขึ้นราวสามเท่า
    // วัดกับหนัง 1080p 2 ชั่วโมง เดิม 258 ถึง 609 ms ใหม่ 93 ถึง 203 ms (BUGS ข้อ 175.49 "ช้าจัง ทำให้มันเร็วกว่านี้ได้มั้ย")
    vec![
        "-v".into(),
        "error".into(),
        "-nostdin".into(),
        "-threads".into(),
        "3".into(),
        "-probesize".into(),
        "1M".into(),
        "-analyzeduration".into(),
        "0".into(),
        "-skip_frame".into(),
        "nokey".into(),
        "-noaccurate_seek".into(),
        "-ss".into(),
        format!("{:.3}", t.max(0.0)).into(),
        "-i".into(),
        movie.into(),
        "-map".into(),
        "0:V:0".into(),
        "-frames:v".into(),
        "1".into(),
        "-an".into(),
        "-sn".into(),
        "-dn".into(),
        "-vf".into(),
        format!("{pre}scale=-2:{}:flags=fast_bilinear", even(h)).into(),
        "-f".into(),
        "image2pipe".into(),
        "-c:v".into(),
        "mjpeg".into(),
        "-q:v".into(),
        "6".into(),
        "-".into(),
    ]
}

/// ภาพเล็กตอนชี้เส้นเวลา t วินาทีของไฟล์ สูง h จุด เป็น data URL
#[tauri::command]
pub async fn grab_peek(app: AppHandle, movie: String, t: f64, h: u32) -> Result<String, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&movie);
        if !p.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let o = run_tool_timeout(
            &tools,
            "ffmpeg",
            peek_args(
                &p,
                t,
                h,
                &super::hdr::sdr_pre(&super::hdr::color_of(&tools, &p)),
            ),
            Duration::from_secs(15),
        )?;
        if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 4 {
            return Err("ดึงภาพตัวอย่างไม่ได้".into());
        }
        Ok(format!(
            "data:image/jpeg;base64,{}",
            crate::audio::audiograph::b64(&o.stdout)
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}
