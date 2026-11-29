//! บันทึกหรือคัดลอกเฟรม (BUGS ข้อ 170 ขั้น 1 · ROADMAP 28.15 28.16 28.17 28.18 28.19 28.24.6 28.28.3)
//! ภาพจากแคชภาพเต็มของรอบที่ดูอยู่ ไม่มีในแคชถอดเฟรมนั้นใหม่ตรงเฟรม · ขนาดเต็มของหนัง ไม่ย่อ
//! มีซับ ซับข้อความวาดด้วยตัววาดเดียวกับหน้าแก้ซับ (subshot.rs subs_on_png ฟอนต์ในหนังด้วย movie_fonts) · ซับรูปหน้าจอส่งภาพซับของเวลานั้นมาวางทับ
//! แปลงชนิดไฟล์ตามหน้าตั้งค่าหัวข้อเฟรม (encode_image ตัวเดียวกับรูปกราฟ) · ชื่อไฟล์ตาม calc.rs เก็บในโฟลเดอร์ย่อยของเรื่อง
//! เฟรมที่มีไฟล์ในโฟลเดอร์แล้ว (ชื่อบอกเลขเฟรม ชนิดไหนก็นับ) ไม่บันทึกซ้ำ ตอบว่าบันทึกไว้แล้ว · ไม่เขียนทับไฟล์ใด ๆ
//! คัดลอกได้ทีละภาพ (28.24.6) ใส่คลิปบอร์ดเป็น PNG
use std::ffi::OsString;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use super::{calc, FrameImg};
use crate::app::library::LibraryStore;
use crate::app::store::SettingsStore;
use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};
use crate::subtitle::subdoc::SubDoc;

/// ตำแหน่งของภาพซับรูปบนผืนของซับ (ขนาดผืน cw × ch)
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct OvGeo { pub x: i32, pub y: i32, pub cw: u32, pub ch: u32 }

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SaveItem {
    /// เลขเฟรมนับจากต้นเรื่อง
    pub n: u32,
    /// เวลาเริ่มของเฟรม มิลลิวินาที นับจากเฟรมแรก (ใส่ในชื่อไฟล์)
    pub ms: i64,
    /// เวลาที่สั่ง ffmpeg ไปหาเฟรมนี้ (seekOf ของหน้าจอ)
    pub ss: f64,
    /// เวลาของซับข้อความ มิลลิวินาที
    #[serde(default)]
    pub t_sub: f64,
    /// ไฟล์ในแคชภาพเต็ม ถ้ามี
    #[serde(default)]
    pub cache: Option<String>,
    /// ตำแหน่งภาพซับรูปของเฟรมนี้ (ภาพอยู่ใน bg ลำดับเดียวกัน)
    #[serde(default)]
    pub ov: Option<OvGeo>,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SaveReq {
    pub movie: String,
    /// เลขเรื่องในคลัง ไม่มี = ไฟล์ที่ไม่อยู่บนชั้นวาง ไม่จดรายการที่บันทึก
    #[serde(default)]
    pub id: Option<String>,
    pub items: Vec<SaveItem>,
    /// "save" | "copy"
    pub dest: String,
    /// ขนาดภาพจริงของหนัง (libass ใช้คิดเส้นขอบตอน ScaledBorderAndShadow ไม่ใช่ yes)
    #[serde(default)]
    pub ow: u32,
    #[serde(default)]
    pub oh: u32,
    /// รุ่นทดสอบ ไม่ใส่คลิปบอร์ดจริง
    #[serde(default)]
    pub dry: bool,
}

#[derive(Serialize, Clone, Debug)]
pub struct SaveOut {
    pub n: u32,
    /// "saved" บันทึกใหม่ | "exists" มีไฟล์ของเฟรมนี้อยู่แล้ว | "copied" ใส่คลิปบอร์ดแล้ว | "failed"
    pub status: String,
    pub path: Option<String>,
    pub w: u32,
    pub h: u32,
    pub error: Option<String>,
}

/// ไฟล์ในโฟลเดอร์ที่เป็นภาพของเฟรม n ของหนังเรื่องนี้อยู่แล้ว (ชนิดไหนก็ได้)
pub fn existing(dir: &Path, stem: &str, n: u32) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().find(|e| calc::parse_frame_of(stem, &e.file_name().to_string_lossy()) == Some(n)).map(|e| e.path())
}

/// ไฟล์แคชที่หน้าจอส่งมา ใช้ได้เฉพาะไฟล์ในโฟลเดอร์แคชของโปรแกรม ไม่มีส่วน .. หรือรากไดรฟ์ซ้อนหลังโฟลเดอร์แคช (ผู้ช่วยตรวจทาน ข้อ 5)
pub fn cache_ok(root: &Path, p: &Path) -> bool {
    p.strip_prefix(root).map(|rest| rest.components().all(|c| matches!(c, std::path::Component::Normal(_)))).unwrap_or(false) && p.is_file()
}

/// ภาพเต็มของเฟรมจากไฟล์หนังตรงเฟรม เป็น PNG
fn frame_png(tools: &Path, movie: &Path, ss: f64) -> Result<Vec<u8>, String> {
    let mut a = crate::video::vidframes::seek_args(movie, ss, 1);
    a.extend(["-an".into(), "-sn".into(), "-vf".into(), calc::full_filter().into(), "-f".into(), "image2pipe".into(), "-c:v".into(), "png".into(), "-".into()]);
    let o = run_tool_timeout(tools, "ffmpeg", &a as &[OsString], Duration::from_secs(90))?;
    if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 8 { return Err("ถอดภาพเฟรมจากไฟล์หนังไม่ได้".into()); }
    Ok(o.stdout)
}

/// วางภาพซับรูป (PNG มีช่องโปร่งใส) ลงบนภาพเฟรม ย่อขยายตามสัดส่วนของผืนซับต่อภาพ
pub fn overlay_sub(base: &[u8], sub: &[u8], g: OvGeo) -> Result<Vec<u8>, String> {
    let mut bg = image::load_from_memory(base).map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))?.to_rgb8();
    let sub = image::load_from_memory(sub).map_err(|e| format!("อ่านภาพซับไม่ได้ {e}"))?.to_rgba8();
    let (w, h) = (bg.width(), bg.height());
    let (sx, sy) = (w as f64 / g.cw.max(1) as f64, h as f64 / g.ch.max(1) as f64);
    let (nw, nh) = (((sub.width() as f64 * sx).round() as u32).max(1), ((sub.height() as f64 * sy).round() as u32).max(1));
    let sub = if (nw, nh) != (sub.width(), sub.height()) { image::imageops::resize(&sub, nw, nh, image::imageops::FilterType::Triangle) } else { sub };
    let (ox, oy) = ((g.x as f64 * sx).round() as i64, (g.y as f64 * sy).round() as i64);
    for (x, y, s) in sub.enumerate_pixels() {
        let (px, py) = (ox + x as i64, oy + y as i64);
        if px < 0 || py < 0 || px >= w as i64 || py >= h as i64 || s.0[3] == 0 { continue; }
        let p = bg.get_pixel_mut(px as u32, py as u32);
        let a = s.0[3] as u32;
        for k in 0..3 { p.0[k] = ((s.0[k] as u32 * a + p.0[k] as u32 * (255 - a) + 127) / 255) as u8; }
    }
    let mut v = std::io::Cursor::new(Vec::new());
    bg.write_to(&mut v, image::ImageFormat::Png).map_err(|e| e.to_string())?;
    Ok(v.into_inner())
}

/// เขียนไฟล์ใหม่ ไม่ทับไฟล์เดิม
fn write_new(p: &Path, data: &[u8]) -> Result<(), String> {
    let mut f = std::fs::OpenOptions::new().write(true).create_new(true).open(p).map_err(|e| format!("เขียนไฟล์ภาพไม่ได้ {e}"))?;
    if let Err(e) = f.write_all(data).and_then(|_| f.sync_all()) { drop(f); let _ = std::fs::remove_file(p); return Err(format!("เขียนไฟล์ภาพไม่ได้ {e}")); }
    Ok(())
}

/// บันทึกหรือคัดลอกเฟรม · doc ซับข้อความ (ถ้าเปิดซับ) · bg ภาพซับรูปของแต่ละเฟรมเป็น data URL ลำดับเดียวกับ items
/// doc กับ bg อยู่นอก req บันทึกการใช้งานตัดสองค่านี้ออกก่อนจด (actlog json_detail)
#[tauri::command]
pub async fn grab_save(app: AppHandle, req: SaveReq, doc: Option<SubDoc>, bg: Option<Vec<Option<String>>>) -> Result<Vec<SaveOut>, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    let cache_root = super::full::cache_root(&app)?;
    let fi: FrameImg = app.state::<SettingsStore>().current.lock().map_err(|_| "อ่านค่าตั้งไม่ได้")?.frame_img.clone();
    let hwnd = app.get_webview_window("main").and_then(|w| w.hwnd().ok()).map(|h| h.0 as isize).unwrap_or(0);
    let lib = app.state::<Arc<LibraryStore>>().inner().clone();
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let movie = PathBuf::from(&req.movie);
        if !movie.exists() { return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string()); }
        let copy = req.dest == "copy";
        if copy && req.items.len() != 1 { return Err("คัดลอกได้ทีละภาพ".into()); }
        if req.items.is_empty() { return Err("ยังไม่ได้เลือกเฟรม".into()); }
        let dir = calc::save_dir(&movie, fi.folder().as_deref());
        let stem = movie.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_else(|| "video".into());
        let fonts = doc.as_ref().and_then(|_| crate::subtitle::subshot::movie_fonts(&tools, &work, &movie));
        let mut outs = vec![];
        let mut saved: Vec<(u32, String)> = vec![];
        for (i, it) in req.items.iter().enumerate() {
            let fail = |e: String| SaveOut { n: it.n, status: "failed".into(), path: None, w: 0, h: 0, error: Some(e) };
            if !copy {
                if let Some(p) = existing(&dir, &stem, it.n) {
                    outs.push(SaveOut { n: it.n, status: "exists".into(), path: Some(p.to_string_lossy().to_string()), w: 0, h: 0, error: None });
                    continue;
                }
            }
            // แคชต้องอยู่ในโฟลเดอร์แคชของโปรแกรมเท่านั้น
            let cached = it.cache.as_deref().map(PathBuf::from).filter(|p| cache_ok(&cache_root, p)).and_then(|p| std::fs::read(p).ok());
            let base = match cached { Some(b) => b, None => match frame_png(&tools, &movie, it.ss) { Ok(b) => b, Err(e) => { outs.push(fail(e)); continue; } } };
            let ov_png = bg.as_ref().and_then(|v| v.get(i).cloned().flatten()).and_then(|s| crate::audio::audiograph::unb64(s.split(',').next_back().unwrap_or("")).ok());
            let png = match (&doc, ov_png, it.ov) {
                (_, Some(sub), Some(g)) => overlay_sub(&base, &sub, g),
                (Some(d), _, _) => image::load_from_memory(&base).map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))
                    .and_then(|im| crate::subtitle::subshot::subs_on_png(&tools, &work, d, &base, fonts.as_deref(), it.t_sub, im.width(), im.height(), req.ow, req.oh)),
                _ => Ok(base),
            };
            let png = match png { Ok(p) => p, Err(e) => { outs.push(fail(e)); continue; } };
            let img = match image::load_from_memory_with_format(&png, image::ImageFormat::Png) { Ok(i) => i, Err(e) => { outs.push(fail(format!("อ่านภาพที่วาดไม่ได้ {e}"))); continue; } };
            let (w, h) = (img.width(), img.height());
            if copy {
                if !req.dry { crate::app::winutil::clipboard_image(hwnd, &png, &img.to_rgba8())?; }
                outs.push(SaveOut { n: it.n, status: "copied".into(), path: None, w, h, error: None });
                continue;
            }
            let (data, ext) = match fi.format.as_str() {
                "png" => (png, "png"),
                f => match crate::audio::graphimg::encode_image(&png, &fi.graph_img()) { Ok((b, _, _)) => (b, if f == "jpg" { "jpg" } else if f == "tiff" { "tif" } else { f }), Err(e) => { outs.push(fail(e)); continue; } },
            };
            if let Err(e) = std::fs::create_dir_all(&dir) { outs.push(fail(format!("สร้างโฟลเดอร์เก็บภาพไม่ได้ {e}"))); continue; }
            let p = dir.join(calc::frame_name(&stem, it.ms, it.n, ext));
            match write_new(&p, &data) {
                Ok(()) => { saved.push((it.n, p.to_string_lossy().to_string())); outs.push(SaveOut { n: it.n, status: "saved".into(), path: Some(p.to_string_lossy().to_string()), w, h, error: None }); }
                Err(e) => outs.push(fail(e)),
            }
        }
        // จดไว้ในคลังด้วย (28.28.2 "มี 26.1 บันทึกไว้ด้วยแหละ")
        if let (Some(id), false) = (req.id.as_deref(), saved.is_empty()) {
            if let Some(m) = lib.update_movie(id, |m| for (n, p) in &saved { super::record_saved(&mut m.frames_saved, *n, p); }) {
                let _ = lib.save();
                let _ = app2.emit("movie-updated", &m);
            }
        }
        Ok(outs)
    }).await.map_err(|e| e.to_string())?
}
