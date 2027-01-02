//! หน้ากราฟเสียง (ROADMAP · มอคอัป docs/mockups/audio-graph.html · พี่กันสั่ง "ลงมือทำเลย" 7 พ.ย. 2569)
//! ffmpeg ที่แนบอยู่ถอดแทร็กเสียงที่เลือกเป็นตัวเลขทศนิยม 32 บิต ส่งผ่านท่อ โปรแกรมคิดเองทั้งหมด ไม่แก้ไฟล์
//! - ภาพรวมทั้งเรื่อง (graph_overview) อ่านทั้งไฟล์ครั้งเดียว ได้รูปคลื่น ความถี่ ความดังตามมาตรฐาน EBU R128 (loudness.rs)
//!   ยอดเสียง เสียงแตก และช่วงเงียบผิดปกติ · เก็บไว้ในหน่วยความจำ เปิดซ้ำไม่ต้องอ่านใหม่
//! - ช่วงที่ซูม (graph_window) อ่านเฉพาะช่วงนั้น เร็ว · ความถี่เฉลี่ย (graph_psd) แบบ Plot Spectrum ของ Audacity
//! - ความถี่คิดด้วย FFT ของ realfft · หน้าต่าง Hann · เสียงเต็มสเกลเป็น 0 dB

use crate::app::lock::LockExt;
use std::collections::HashMap;
use std::ffi::{OsStr, OsString};
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager};

use crate::app::jobs::Jobs;
use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};

// ---------- คำสั่งที่หน้าจอเรียก ----------

static OVERVIEWS: OnceLock<Mutex<MemCache<Overview>>> = OnceLock::new();
/// ข้อมูลแทร็กของไฟล์ที่ดูอยู่ · ซูมหรือเลื่อนแต่ละครั้งไม่ต้องเปิด ffprobe ใหม่ (BUGS ข้อ 1507 · รายงานตรวจรวมข้อ 109)
static INFOS: OnceLock<Mutex<MemCache<GInfo>>> = OnceLock::new();
/// เลขรอบของภาพรวม · ภาพรวมอันใหม่หรือปุ่มหยุดเพิ่มเลข อันที่อ่านอยู่หยุดเอง อ่านได้ทีละอัน ไม่ซ้อนกัน
static OVERVIEW_GEN: AtomicU64 = AtomicU64::new(0);
static WINDOW_GEN: AtomicU64 = AtomicU64::new(0);

fn cache_key(path: &Path, track: usize) -> String {
    let m = std::fs::metadata(path).ok();
    let size = m.as_ref().map_or(0, std::fs::Metadata::len);
    let mt = m
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());
    format!("{}|{track}|{size}|{mt}", path.display())
}

#[tauri::command(async)]
pub fn graph_cache_info(app: AppHandle) -> CacheInfo {
    cache_dir(&app).map_or(CacheInfo { files: 0, bytes: 0 }, |d| cache_info_in(&d))
}

/// ล้างผลที่เก็บไว้ทั้งหมด ทั้งในเครื่องและในหน่วยความจำ · ไฟล์หนังไม่ถูกแตะ
#[tauri::command(async)]
pub fn graph_cache_clear(app: AppHandle) -> CacheInfo {
    OVERVIEWS
        .get_or_init(Default::default)
        .lock_or_recover()
        .clear();
    if let Some(d) = cache_dir(&app) {
        if let Ok(rd) = std::fs::read_dir(&d) {
            for e in rd.flatten().filter(|e| {
                e.path()
                    .extension()
                    .is_some_and(|x| x == "json" || x == "tmp")
            }) {
                let _ = std::fs::remove_file(e.path());
            }
        }
        return cache_info_in(&d);
    }
    CacheInfo { files: 0, bytes: 0 }
}

/// ลืมผลในหน่วยความจำ เหมือนปิดเปิดโปรแกรมใหม่ · ใช้ในตัวเทสหน้าจอ ตัวติดตั้งจริงไม่มีคำสั่งนี้
#[cfg(debug_assertions)]
#[tauri::command]
pub fn graph_dev_forget() {
    OVERVIEWS
        .get_or_init(Default::default)
        .lock_or_recover()
        .clear();
}

/// ข้อมูลแทร็ก อ่านครั้งเดียวต่อไฟล์ · ไฟล์เปลี่ยนขนาดหรือเวลาแก้ไขแล้วอ่านใหม่เอง
fn known_info(tools: &Path, p: &Path) -> Result<Arc<GInfo>, String> {
    let key = cache_key(p, 0);
    let memo = INFOS.get_or_init(Default::default);
    if let Some(g) = memo.lock_or_recover().get(&key) {
        return Ok(g);
    }
    let g = Arc::new(info(tools, p)?);
    memo.lock_or_recover().insert(key, g.clone());
    Ok(g)
}

fn track_of(g: &GInfo, track: usize) -> Result<GTrack, String> {
    g.tracks
        .get(track)
        .cloned()
        .ok_or_else(|| "ไม่มีแทร็กเสียงนี้".to_string())
}

#[tauri::command]
pub async fn graph_info(app: AppHandle, path: String) -> Result<GInfo, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&path);
        if !p.exists() {
            return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        // ภาพรวมที่ตามมาทันทีใช้ก้อนเดียวกัน ไม่เรียก ffprobe ซ้ำ
        known_info(&tools, p).map(Arc::unwrap_or_clone)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn exist_list(paths: &[String]) -> Vec<bool> {
    paths.iter().map(|p| Path::new(p).exists()).collect()
}

/// รายการเปิดล่าสุดถามว่าไฟล์ยังอยู่ไหม บอกคนใช้ได้ตั้งแต่ก่อนกด (พี่กันเคาะ 9 พ.ย. 2569)
/// ไฟล์บนไดรฟ์ที่ถอดออกหรือไดรฟ์เครือข่ายตอบช้าได้ จึงทำนอกเธรดหลัก
#[tauri::command]
pub async fn graph_exist(paths: Vec<String>) -> Result<Vec<bool>, String> {
    tauri::async_runtime::spawn_blocking(move || exist_list(&paths))
        .await
        .map_err(|e| e.to_string())
}

/// ภาพรวมทั้งเรื่อง · ส่งความคืบหน้าทางเหตุการณ์ graph-progress · None = กดหยุด
#[tauri::command]
pub async fn graph_overview(
    app: AppHandle,
    path: String,
    track: usize,
) -> Result<Option<Overview>, String> {
    let tools = tools_dir(&app)?;
    let at = path.clone();
    let key = tauri::async_runtime::spawn_blocking(move || cache_key(Path::new(&at), track))
        .await
        .map_err(|e| e.to_string())?;
    if let Some(o) = OVERVIEWS
        .get_or_init(Default::default)
        .lock_or_recover()
        .get(&key)
    {
        return Ok(Some((*o).clone()));
    }
    // ผลที่เก็บไว้ในเครื่องจากครั้งก่อน (ปิดเปิดโปรแกรมแล้วก็ยังใช้ได้)
    let dir = cache_dir(&app);
    if let Some(d) = dir.clone() {
        let k = key.clone();
        if let Ok(Some(o)) = tauri::async_runtime::spawn_blocking(move || disk_load(&d, &k)).await {
            OVERVIEWS
                .get_or_init(Default::default)
                .lock_or_recover()
                .insert(key, Arc::new(o.clone()));
            return Ok(Some(o));
        }
    }
    let my_gen = OVERVIEW_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    let app2 = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        let _guard = jobs.start();
        let p = Path::new(&path);
        let g = known_info(&tools, p)?;
        let t = track_of(&g, track)?;
        let on = |pct: f64| {
            let _ = app2.emit(
                "graph-progress",
                json!({ "path": path, "track": track, "percent": pct }),
            );
        };
        let stop = || OVERVIEW_GEN.load(Ordering::SeqCst) != my_gen || jobs.cancelled();
        overview(&tools, p, &t, g.duration, &on, &stop)
    })
    .await
    .map_err(|e| e.to_string())??;
    if let Some(o) = &res {
        OVERVIEWS
            .get_or_init(Default::default)
            .lock_or_recover()
            .insert(key.clone(), Arc::new(o.clone()));
        // อ่านไม่ครบเพราะไฟล์ขาดท้ายก็เก็บ (ผลเหมือนเดิมทุกครั้ง) · ไฟล์เปลี่ยนแล้วชื่อไม่ตรงเอง
        if let Some(d) = dir {
            let o = o.clone();
            tauri::async_runtime::spawn_blocking(move || disk_save(&d, &key, &o, CACHE_LIMIT));
        }
    }
    Ok(res)
}

#[tauri::command]
pub fn graph_cancel() {
    OVERVIEW_GEN.fetch_add(1, Ordering::SeqCst);
    WINDOW_GEN.fetch_add(1, Ordering::SeqCst);
}

/// คำขอช่วงซูมของ graph_window · รวมค่าของคำขอเป็นก้อนเดียว หน้าจอส่ง { req: {...} } (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(Deserialize)]
pub struct WindowReq {
    pub path: String,
    pub track: usize,
    pub t0: f64,
    pub t1: f64,
    pub cols: usize,
    pub bins: usize,
    pub log: bool,
    pub full: Option<bool>,
    pub nospec: Option<bool>,
}

/// ช่วงที่ซูม · คำขอใหม่ทำให้คำขอเก่าที่ยังอ่านอยู่หยุดเอง (เลื่อนซูมเร็ว ๆ ไม่ค้าง) · None = มีคำขอใหม่แทน
#[tauri::command]
pub async fn graph_window(app: AppHandle, req: WindowReq) -> Result<Option<Window>, String> {
    let tools = tools_dir(&app)?;
    let my_gen = WINDOW_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&req.path);
        let g = known_info(&tools, p)?;
        let t = track_of(&g, req.track)?;
        let stop = || WINDOW_GEN.load(Ordering::SeqCst) != my_gen;
        window_read(&tools, p, &t, &req, &stop)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// คำขอความถี่เฉลี่ยของช่วง · ms คู่ช่องซ้ายขวา ได้เส้นกลางกับเส้นข้างเพิ่ม · หน้าจอส่ง { req: {...} } (BUGS ข้อ 983)
#[derive(Deserialize)]
pub struct PsdReq {
    pub path: String,
    pub track: usize,
    pub t0: f64,
    pub t1: f64,
    pub series: Vec<Vec<usize>>,
    pub size: usize,
    pub ms: Option<Vec<usize>>,
}

#[tauri::command]
pub async fn graph_psd(app: AppHandle, req: PsdReq) -> Result<Option<Psd>, String> {
    let tools = tools_dir(&app)?;
    // คำขอใหม่ (เลือกช่วงใหม่ หรือกดหยุด) ทำให้คำขอเก่าหยุดเอง เหมือนช่วงที่ซูม
    let my_gen = WINDOW_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        let p = Path::new(&req.path);
        let g = known_info(&tools, p)?;
        let t = track_of(&g, req.track)?;
        let stop = || WINDOW_GEN.load(Ordering::SeqCst) != my_gen;
        psd(&tools, p, &t, &req, &stop)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ถอดรหัส base64 ด้วย crate base64 (ห้องสมุด Rust) แทนตัวที่เขียนเอง (BUGS ข้อ 313.1)
/// ยอมเหมือนตัวเดิม เว้นวรรคหรือขึ้นบรรทัดในข้อความ ไม่มี = ปิดท้าย บิตเศษท้ายไม่เป็นศูนย์
pub(crate) fn unb64(s: &str) -> Result<Vec<u8>, String> {
    use base64::engine::DecodePaddingMode;
    use base64::engine::general_purpose::{GeneralPurpose, GeneralPurposeConfig};
    use base64::{Engine, alphabet};
    const LOOSE: GeneralPurpose = GeneralPurpose::new(
        &alphabet::STANDARD,
        GeneralPurposeConfig::new()
            .with_decode_padding_mode(DecodePaddingMode::Indifferent)
            .with_decode_allow_trailing_bits(true),
    );
    let clean: Vec<u8> = s.bytes().filter(|c| !c.is_ascii_whitespace()).collect();
    LOOSE.decode(clean).map_err(|_| "ข้อมูลรูปเพี้ยน".to_string())
}

/// บันทึกรูปกราฟ (PNG แบบ base64) หรือตาราง (ข้อความ) · ชื่อซ้ำไม่เขียนทับ ต่อท้าย (2) (3) · คืนที่อยู่ที่บันทึกจริง
/// replace = ผ่านกล่องเลือกที่บันทึกของ Windows ซึ่งถามเขียนทับแล้ว เขียนตามชื่อที่เลือก (AUDIT ข้อ 112)
#[tauri::command(async)]
pub fn graph_save(
    path: &str,
    b64: Option<String>,
    text: Option<String>,
    replace: Option<bool>,
) -> Result<String, String> {
    let data = match (b64, text) {
        (Some(b), _) => unb64(b.split(',').next_back().unwrap_or(""))?,
        (None, Some(t)) => format!("\u{feff}{t}").into_bytes(), // BOM ให้ Excel อ่านภาษาไทยถูก
        _ => return Err("ไม่มีข้อมูลที่จะบันทึก".into()),
    };
    write_out(Path::new(&path), &data, replace.unwrap_or(false))
}

mod cache;
pub use cache::*;

mod save;
pub(crate) use save::*;

mod decode;
pub(crate) use decode::*;

mod dsp;
// fft ตัวเดียวที่เคยเป็น pub ย้ายไป crate realfft แล้ว (BUGS ข้อ 313.4)
pub(crate) use dsp::*;
mod range;
pub use range::*;
/// เสียงสำหรับเล่นในหน้ากราฟ เลือกตัวถอดได้ (BUGS ข้อ 163.4 164.3) · คำสั่ง graph_pcm ลงทะเบียนเป็น audio::audiograph::play::graph_pcm
pub mod play;
/// ถอดทั้งไฟล์ แยกจาก play.rs ไม่อยู่ใต้ป้าย unsafe (BUGS ข้อ 977.7)
mod play_whole;

mod tracks;
pub use tracks::*;

mod overview;
pub use overview::*;

#[cfg(test)]
mod tests;
