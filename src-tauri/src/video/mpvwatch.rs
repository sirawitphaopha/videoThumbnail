//! ตัวเล่นหนังของหน้าดูหนัง แบบคร่าว ๆ (BUGS ข้อ 170 ขั้น 2 · ROADMAP 28.8 28.27.2)
//! ใช้ mpv ตัวเดียวกับหน้าแก้ซับ (mpvplay.rs หน้าต่างลูก ถอดภาพด้วยการ์ดจอ เต็มความละเอียด) ต่างกันตรงที่หน้านี้เปิดหนังพร้อมแทร็กซับในไฟล์
//! และซับที่จับคู่ไว้ เลือกแทร็กเสียงและซับได้ เดินทีละเฟรมได้ · ย้ายกรอบ ความดัง หยุด ใช้ mpv_rect mpv_volume mpv_stop mpv_state เดิม
//! หน้าจอคุมว่าใครเป็นเจ้าของ mpv ตอนนี้ (src/lib/mpvOwner.ts) หน้าอื่นเอาไปใช้แล้วหน้านี้หยุดและซ่อนภาพ
//! mpv_still ถ่ายภาพที่ mpv วาดอยู่ลงไฟล์ชั่วคราว ให้หน้าจอขึ้นภาพนิ่งแทนตอนมีเมนูหรือหน้าต่างทับกรอบ (BUGS ข้อ 134 ข้อ ②)
//! ไม่เขียนไฟล์ข้างหนัง ไม่แปลงไฟล์ ไม่แก้ภาพหรือเสียงของหนัง
use std::path::Path;
use std::time::{Duration, Instant};

use serde::Serialize;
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
        Some(WatchTrack { id: g("id").parse().ok()?, image: image_codec(&codec), kind, title: g("title"), lang: g("lang"), codec, external: g("external") == "yes", selected: g("selected") == "yes",
            channels: g("demux-channel-count").parse().unwrap_or(0), samplerate: g("demux-samplerate").parse().unwrap_or(0), bitrate: g("demux-bitrate").parse().unwrap_or(0),
            default: g("default") == "yes", forced: g("forced") == "yes" })
    }).collect()
}

/// เปิดหนังที่เวลา t0 (วินาทีนับจาก start_time ของไฟล์) พร้อมซับที่จับคู่ไว้ (subs ที่อยู่ไฟล์) · aid sid เลขแทร็กที่เลือกไว้ ไม่ส่ง = ตามไฟล์
/// วางภาพตรงกรอบ x y w h · play false เปิดแล้วหยุดไว้ที่ t0 · คืนรายการแทร็ก
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn mpv_watch_open(
    app: AppHandle, movie: String, t0: f64, subs: Vec<String>, aid: Option<i64>, sid: Option<i64>,
    x: i32, y: i32, w: i32, h: i32, volume: f64, play: bool,
) -> Result<Vec<WatchTrack>, String> {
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
        if !open_new(&m, &movie) { return Err("mpv เปิดไฟล์หนังไม่สำเร็จ".into()); }
        for s in subs.iter().filter(|s| Path::new(s).is_file()) { let _ = m.command(&["sub-add", s, "auto"]); }
        if let Some(a) = aid { let _ = m.set("aid", &a.to_string()); }
        match sid { Some(0) => { let _ = m.set("sid", "no"); } Some(s) => { let _ = m.set("sid", &s.to_string()); } None => {} }
        place(m.wnd, x, y, w, h, true);
        if play { m.set("pause", "no")?; }
        Ok(tracks_of(&m))
    }).await.map_err(|e| e.to_string())?
}

/// แทร็กเสียงและซับของไฟล์ที่เปิดอยู่
#[tauri::command(async)]
pub fn mpv_watch_tracks() -> Vec<WatchTrack> { cur().map(|m| tracks_of(&m)).unwrap_or_default() }

/// เลือกแทร็ก kind "audio" | "sub" · id 0 ของซับคือปิดซับ
#[tauri::command(async)]
pub fn mpv_watch_track(kind: String, id: i64) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    match (kind.as_str(), id) {
        ("sub", 0) => m.set("sid", "no"),
        ("sub", i) => m.set("sid", &i.to_string()),
        ("audio", i) => m.set("aid", &i.to_string()),
        _ => Err("ชนิดแทร็กไม่ถูกต้อง".into()),
    }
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
