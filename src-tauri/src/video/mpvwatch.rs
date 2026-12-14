//! ตัวเล่นหนังของหน้าดูหนัง แบบคร่าว ๆ (BUGS ข้อ 170 ขั้น 2 · ROADMAP 28.8 28.27.2)
//! ใช้ mpv ตัวเดียวกับหน้าแก้ซับ (mpvplay.rs หน้าต่างลูก ถอดภาพด้วยการ์ดจอ เต็มความละเอียด) ต่างกันตรงที่หน้านี้เปิดหนังพร้อมแทร็กซับในไฟล์
//! และซับที่จับคู่ไว้ เลือกแทร็กเสียงและซับได้ เดินทีละเฟรมได้ · ย้ายกรอบ ความดัง หยุด ใช้ mpv_rect mpv_volume mpv_stop mpv_state เดิม
//! หน้าจอคุมว่าใครเป็นเจ้าของ mpv ตอนนี้ (src/lib/mpvOwner.ts) หน้าอื่นเอาไปใช้แล้วหน้านี้หยุดและซ่อนภาพ
//! mpv_still ถ่ายภาพที่ mpv วาดอยู่ลงไฟล์ชั่วคราว ให้หน้าจอขึ้นภาพนิ่งแทนตอนมีเมนูหรือหน้าต่างทับกรอบ (BUGS ข้อ 134 ข้อ ②)
//! ไม่เขียนไฟล์ข้างหนัง ไม่แปลงไฟล์ ไม่แก้ภาพหรือเสียงของหนัง
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, Once};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::mpvplay::{cur, load, open_new, place, slot, Mpv, PLAY, SUB_ID};

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct WatchTrack {
    /// เลขแทร็กของ mpv
    pub id: i64,
    /// "audio" | "sub"
    pub kind: String,
    pub title: String,
    pub lang: String,
    pub codec: String,
    /// ไฟล์ซับข้างนอกที่ใส่เพิ่ม (ซับที่จับคู่ไว้)
    pub external: bool,
    /// นามสกุลของไฟล์ข้างนอก เช่น mka ass · แทร็กในไฟล์หนังว่าง (BUGS ข้อ 274)
    #[serde(default)]
    pub ext: String,
    pub selected: bool,
    /// ภาพซับ (PGS VobSub) · ซับตัวหนังสือเป็น false
    pub image: bool,
    /// รายละเอียดที่ขึ้นในเมนูเลือกแทร็ก (BUGS ข้อ 175.86 175.88) · ไฟล์ไม่บอกเป็น 0
    pub channels: i64,
    pub samplerate: i64,
    pub bitrate: i64,
    pub default: bool,
    pub forced: bool,
}

/// ค่าตั้งการเล่นวิดีโอของหน้าดูหนัง ตั้งในหน้าตั้งค่าหัวข้อการเล่นวิดีโอ (BUGS ข้อ 256.1)
/// alang slang รหัสภาษาแบบ mpv คั่นด้วยจุลภาค เช่น "jpn,ja" ว่าง = ตามไฟล์ · sub_off ปิดซับไว้ก่อน
/// hwdec ถอดรหัสด้วยการ์ดจอ · hdr_pass ส่งภาพ HDR ให้จอ HDR ตรง ไม่แปลงเป็นภาพปกติ · sub_scale ขนาดซับ 0.5 ถึง 2 เท่า · fill ภาพเต็มกรอบตัดขอบ
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct WatchPrefs {
    #[serde(default)] pub alang: String,
    #[serde(default)] pub slang: String,
    #[serde(default)] pub sub_off: bool,
    #[serde(default = "yes")] pub hwdec: bool,
    #[serde(default)] pub hdr_pass: bool,
    #[serde(default = "one")] pub sub_scale: f64,
    #[serde(default)] pub fill: bool,
}
fn yes() -> bool { true }
fn one() -> f64 { 1.0 }

/// รหัสภาษาที่ส่งให้ mpv ได้ เฉพาะตัวอักษรอังกฤษเล็กกับจุลภาค ไม่เกิน 32 ตัว ไม่ตรงคืนว่าง (ตามไฟล์)
fn lang_list(s: &str) -> String {
    if s.len() <= 32 && s.chars().all(|c| c.is_ascii_lowercase() || c == ',') { s.to_string() } else { String::new() }
}

/// ค่า mpv ของค่าตั้งการเล่นวิดีโอ · หน้าแก้ซับเรียกด้วยค่าตั้งต้นเพื่อคืนค่า (mpv ตัวเดียวกัน)
pub fn prefs_props(p: &WatchPrefs) -> Vec<(&'static str, String)> {
    vec![
        ("alang", lang_list(&p.alang)),
        ("slang", lang_list(&p.slang)),
        ("hwdec", if p.hwdec { "auto-safe".into() } else { "no".into() }),
        ("target-colorspace-hint", if p.hdr_pass { "yes".into() } else { "no".into() }),
        ("sub-scale", format!("{:.2}", if p.sub_scale.is_finite() { p.sub_scale.clamp(0.5, 2.0) } else { 1.0 })),
        ("panscan", if p.fill { "1.0".into() } else { "0.0".into() }),
        // หน้าดูหนังโหลดไฟล์ซับข้างไฟล์หนังที่ชื่อมีชื่อหนังอยู่ เช่น ชื่อหนัง.JPSC.ass (BUGS ข้อ 269 · หน้าแก้ซับปิดไว้ ดู default_props)
        ("sub-auto", "fuzzy".into()),
        // ไฟล์เสียงแยกข้างไฟล์หนัง เช่น ชื่อหนัง.mka แบบ MPC-HC (BUGS ข้อ 269.1 พี่กันบอก "มันมีไฟล์เสียงเเยกด้วยมันก็ไม่อ่าน")
        ("audio-file-auto", "fuzzy".into()),
    ]
}

/// ค่าตั้งต้นของ mpv ที่หน้าแก้ซับใช้ (ตรงกับ mpvplay load)
pub fn default_props() -> Vec<(&'static str, String)> {
    prefs_props(&WatchPrefs { hwdec: true, sub_scale: 1.0, ..Default::default() }).into_iter()
        .map(|(k, v)| if k == "sub-auto" || k == "audio-file-auto" { (k, "no".to_string()) } else { (k, v) }).collect()
}

/// ซับที่เป็นภาพ อ่านชนิดจาก codec ของ mpv
pub fn image_codec(codec: &str) -> bool {
    matches!(codec, "hdmv_pgs_subtitle" | "pgssub" | "dvd_subtitle" | "dvdsub" | "dvb_subtitle" | "dvbsub" | "xsub")
}

fn tracks_of(m: &Mpv) -> Vec<WatchTrack> {
    let n: i64 = m.get("track-list/count").and_then(|v| v.parse().ok()).unwrap_or(0);
    (0..n).filter_map(|i| {
        let g = |k: &str| m.get(&format!("track-list/{i}/{k}")).unwrap_or_default();
        let kind = g("type");
        if kind != "audio" && kind != "sub" { return None; }
        let codec = g("codec");
        Some(WatchTrack { id: g("id").parse().ok()?, image: image_codec(&codec), kind, title: g("title"), lang: g("lang"), codec, external: g("external") == "yes",
            ext: Path::new(&g("external-filename")).extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default(), selected: g("selected") == "yes",
            channels: g("demux-channel-count").parse().unwrap_or(0), samplerate: g("demux-samplerate").parse().unwrap_or(0), bitrate: g("demux-bitrate").parse().unwrap_or(0),
            default: g("default") == "yes", forced: g("forced") == "yes" })
    }).collect()
}

/// เปิดหนังที่เวลา t0 (วินาทีนับจาก start_time ของไฟล์) พร้อมซับที่จับคู่ไว้ (subs ที่อยู่ไฟล์) · aid sid เลขแทร็กที่เลือกไว้ ไม่ส่ง = ตามไฟล์
/// วางภาพตรงกรอบ x y w h · play false เปิดแล้วหยุดไว้ที่ t0 · คืนรายการแทร็ก
#[allow(clippy::too_many_arguments, reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)")]
#[tauri::command]
pub async fn mpv_watch_open(
    app: AppHandle, movie: String, t0: f64, subs: Vec<String>, aid: Option<i64>, sid: Option<i64>,
    x: i32, y: i32, w: i32, h: i32, volume: f64, play: bool, prefs: Option<WatchPrefs>,
) -> Result<Vec<WatchTrack>, String> {
    let prefs = prefs.unwrap_or(WatchPrefs { hwdec: true, sub_scale: 1.0, ..Default::default() });
    tauri::async_runtime::spawn_blocking(move || {
        if !Path::new(&movie).exists() { return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string()); }
        let _one = PLAY.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())?;
        let m = match cur() {
            Some(m) => m,
            None => { let m = load(&app)?; *slot().lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = Some(m); m }
        };
        m.set("pause", "yes")?;
        m.set("volume", &format!("{:.1}", volume.clamp(0.0, 200.0)))?;
        m.view(0.0, 0.0, 0.0);
        // ซับที่หน้าแก้ซับใส่ไว้หายไปพร้อมไฟล์เดิม
        *SUB_ID.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = None;
        m.set("start", &format!("{:.4}", t0.max(0.0)))?;
        m.set("sid", "auto")?;
        m.set("aid", "auto")?;
        // ค่าตั้งการเล่นวิดีโอ ตั้งก่อนเปิดไฟล์ mpv เลือกแทร็กตามภาษาที่ตั้งเอง (BUGS ข้อ 256.1)
        for (k, v) in prefs_props(&prefs) { let _ = m.set(k, &v); }
        if !open_new(&m, &movie) { return Err("mpv เปิดไฟล์หนังไม่สำเร็จ".into()); }
        for s in subs.iter().filter(|s| Path::new(s).is_file()) { let _ = m.command(&["sub-add", s, "auto"]); }
        if let Some(a) = aid { let _ = m.set("aid", &a.to_string()); }
        match sid { Some(0) => { let _ = m.set("sid", "no"); } Some(s) => { let _ = m.set("sid", &s.to_string()); } None if prefs.sub_off => { let _ = m.set("sid", "no"); } None => {} }
        place(m.wnd, x, y, w, h, true);
        if play { m.set("pause", "no")?; }
        start_dog(&app);
        Ok(tracks_of(&m))
    }).await.map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- ตัวเฝ้าหน้าดูหนัง (BUGS ข้อ 271.2)
// พี่กันเจอจอดำรอบหน้าต่าง ขยับเมาส์ไม่เห็นอะไร หนังยังเล่น บันทึกเดิมไม่ได้จดสถานะหน้าต่าง หาต้นเหตุไม่ได้
// หน้าดูหนังถามเวลา (mpv_state) ทุกไม่กี่ร้อยมิลลิวินาที เงียบเกิน 3 วินาทีระหว่างเปิดหนังอยู่ = หน้าค้างหรือไม่ได้วาด
// จดสถานะหน้าต่างหลัก หน้าต่างภาพของ mpv และหน้าต่างหน้าสุดของจอ แล้วจดอีกครั้งตอนหน้ากลับมาถาม

static WATCH_ON: AtomicBool = AtomicBool::new(false);
static LAST_POLL: Mutex<Option<Instant>> = Mutex::new(None);
static DOG: Once = Once::new();

/// หน้าดูหนังเพิ่งถามเวลา
pub fn poll_seen() { if let Ok(mut l) = LAST_POLL.lock() { *l = Some(Instant::now()); } }
/// ปิดหนังหรือออกจากหน้าดูหนัง หยุดเฝ้า
pub fn watch_off() { WATCH_ON.store(false, Ordering::SeqCst); }

fn dog_detail(app: &AppHandle, gap: Duration) -> String {
    use tauri::Manager;
    let win = app.get_webview_window("main").map(|w| {
        let pos = w.outer_position().map(|p| format!("{},{}", p.x, p.y)).unwrap_or_else(|_| "?".into());
        let size = w.outer_size().map(|s| format!("{}×{}", s.width, s.height)).unwrap_or_else(|_| "?".into());
        let b = |r: tauri::Result<bool>| r.map(|v| v.to_string()).unwrap_or_else(|_| "?".into());
        format!("{pos} {size} มองเห็น {} ย่อ {} ขยายเต็ม {} เต็มจอ {} โฟกัส {}", b(w.is_visible()), b(w.is_minimized()), b(w.is_maximized()), b(w.is_fullscreen()), b(w.is_focused()))
    }).unwrap_or_else(|| "หาไม่เจอ".into());
    let mpv = super::mpvplay::LAST_PLACE.lock().ok().and_then(|l| *l)
        .map(|(x, y, w, h, show, t)| format!("{x},{y} {w}×{h} แสดง {show} สั่งวางเมื่อ {:.1} วินาทีก่อน", t.elapsed().as_secs_f32()))
        .unwrap_or_else(|| "ยังไม่เคยวาง".into());
    let paused = cur().and_then(|m| m.get("pause")).unwrap_or_default();
    format!("เงียบ {:.1} วินาที · หน้าต่างหลัก {win} · ภาพ mpv (เทียบหน้าต่างหลัก) {mpv} · หยุดอยู่ {paused}", gap.as_secs_f32())
}

fn start_dog(app: &AppHandle) {
    poll_seen();
    WATCH_ON.store(true, Ordering::SeqCst);
    let app = app.clone();
    DOG.call_once(move || {
        std::thread::spawn(move || {
            let mut quiet_since: Option<Instant> = None;
            loop {
                std::thread::sleep(Duration::from_secs(1));
                if !WATCH_ON.load(Ordering::SeqCst) { quiet_since = None; continue; }
                let gap = LAST_POLL.lock().ok().and_then(|l| *l).map(|t| t.elapsed()).unwrap_or_default();
                if gap >= Duration::from_secs(3) {
                    if quiet_since.is_none() {
                        quiet_since = Some(Instant::now());
                        crate::app::actlog::note("หน้าดูหนังไม่ถามเวลา", &dog_detail(&app, gap));
                    }
                } else if let Some(q) = quiet_since.take() {
                    crate::app::actlog::note("หน้าดูหนังกลับมาถามเวลา", &format!("เงียบไปราว {:.1} วินาที · {}", q.elapsed().as_secs_f32() + 3.0, dog_detail(&app, gap)));
                }
            }
        });
    });
}

/// แทร็กเสียงและซับของไฟล์ที่เปิดอยู่
#[tauri::command(async)]
pub fn mpv_watch_tracks() -> Vec<WatchTrack> { cur().map(|m| tracks_of(&m)).unwrap_or_default() }

/// เลือกแทร็ก kind "audio" | "sub" · id 0 คือปิดซับหรือปิดเสียง
#[tauri::command(async)]
pub fn mpv_watch_track(kind: String, id: i64) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    match (kind.as_str(), id) {
        ("sub", 0) => m.set("sid", "no"),
        ("sub", i) => m.set("sid", &i.to_string()),
        // id 0 ของเสียงคือปิดเสียง (BUGS ข้อ 275 พี่กันสั่ง "ต้องมีปุ่มปิดเสียงด้วย")
        ("audio", 0) => m.set("aid", "no"),
        ("audio", i) => m.set("aid", &i.to_string()),
        _ => Err("ชนิดแทร็กไม่ถูกต้อง".into()),
    }
}

/// เปิดไฟล์ซับจากเครื่องมาใส่หนังที่เล่นอยู่ แล้วเลือกแทร็กนั้นเลย (BUGS ข้อ 269 พี่กันถาม "ทำไมไม่มีเมนูเปิดซับ")
#[tauri::command(async)]
pub fn mpv_watch_sub_add(path: String) -> Result<Vec<WatchTrack>, String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    if !Path::new(&path).is_file() { return Err("หาไฟล์ซับไม่เจอ".into()); }
    m.command(&["sub-add", &path, "select"])?;
    Ok(tracks_of(&m))
}

/// เล่นหรือหยุด
#[tauri::command(async)]
pub fn mpv_watch_pause(paused: bool) -> Result<(), String> {
    cur().ok_or("ยังไม่ได้เปิดหนัง")?.set("pause", if paused { "yes" } else { "no" })
}

/// ความเร็วการเล่น 0.25 ถึง 2 เท่า จากเมนูคลิกขวาหน้าดูหนัง (BUGS ข้อ 177.8)
#[tauri::command(async)]
pub fn mpv_watch_speed(speed: f64) -> Result<(), String> {
    cur().ok_or("ยังไม่ได้เปิดหนัง")?.set("speed", &format!("{:.2}", speed.clamp(0.1, 4.0)))
}

/// ไปเวลา t วินาทีของไฟล์ · exact ตรงเฟรม (ช้ากว่า) ไม่งั้นไป keyframe ใกล้สุด ตอนลากเส้นเวลา
#[tauri::command(async)]
pub fn mpv_watch_seek(t: f64, exact: bool) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    m.command(&["seek", &format!("{:.4}", t.max(0.0)), if exact { "absolute+exact" } else { "absolute+keyframes" }])
}

/// เดินหน้า (dir 1) หรือถอยหลัง (dir -1) ทีละเฟรม หยุดไว้ที่เฟรมนั้น
#[tauri::command(async)]
pub fn mpv_watch_step(dir: i32) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    m.command(&[if dir < 0 { "frame-back-step" } else { "frame-step" }])
}

/// ถ่ายภาพที่ mpv วาดอยู่ (รวมซับที่เห็น) ลงไฟล์ชั่วคราวในโฟลเดอร์แคชของหน้าเฟรม ภาพก่อนหน้าลบทิ้ง · คืนที่อยู่ไฟล์
#[tauri::command]
pub async fn mpv_still(app: AppHandle) -> Result<String, String> {
    let root = crate::grab::full::cache_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        for e in std::fs::read_dir(&root).into_iter().flatten().flatten() {
            if e.file_name().to_string_lossy().starts_with("still-") { let _ = std::fs::remove_file(e.path()); }
        }
        // ภาพนิ่งเป็น JPG เล็กและเขียนเร็วกว่า PNG ราว 7.8 MB ของหนัง 1080p (BUGS ข้อ 175.34)
        let p = root.join(format!("still-{}.jpg", crate::cover::poster_image::unique()));
        m.command(&["screenshot-to-file", &p.to_string_lossy(), "subtitles"])?;
        let t = Instant::now();
        // รอจน mpv เขียนไฟล์ครบ ไฟล์ JPG จบด้วย FF D9 · เดิมส่งกลับทันทีที่ไฟล์โผล่ หน้าจอได้ไฟล์ครึ่งเดียวแล้วกรอบดำ
        loop {
            if std::fs::read(&p).map(|b| b.len() > 4 && b.ends_with(&[0xFF, 0xD9])).unwrap_or(false) { break; }
            if t.elapsed() > Duration::from_secs(3) { return Err("ถ่ายภาพจาก mpv ไม่ได้".into()); }
            std::thread::sleep(Duration::from_millis(15));
        }
        Ok(p.to_string_lossy().to_string())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "mpvwatch_tests.rs"]
mod tests;
