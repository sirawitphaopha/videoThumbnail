//! ซับจริงบนภาพนิ่งของหน้าแก้ซับ กับบันทึกและคัดลอกภาพแบบ Aegisub (BUGS ข้อ 111 ส่วนที่สอง)
//! ตัวกรอง subtitles ของ ffmpeg ใช้ libass ตัวเดียวกับที่ mpv และ Aegisub ใช้ วาดซับของเอกสารที่กำลังแก้ ณ เวลาของเฟรม
//! ภาพนิ่งบนจอ วาดเฉพาะซับบนพื้นโปร่งใสแล้ววางทับภาพหนังที่เก็บไว้ ไม่ต้องถอดภาพหนังใหม่ทุกครั้งที่แก้ซับ
//! เมนูคลิกขวาบนภาพ (default_menu.json video_context) บันทึกภาพ PNG หรือคัดลอกภาพ สามแบบ มีซับ ไม่มีซับ เฉพาะซับพื้นโปร่งใส
//! บันทึกข้างหนังชื่อ <ชื่อหนัง>_<ลำดับ 3 หลัก>_<เลขเฟรม>.png นับลำดับขึ้นจนชื่อไม่ชน (command/video.cpp save_snapshot) ไม่เขียนทับไฟล์เดิม
//! ฟอนต์ที่ฝังในหนัง MKV ดึงออกมาครั้งเดียวต่อเรื่องไว้ในโฟลเดอร์ tmp ของโปรแกรม ซับจึงขึ้นฟอนต์เดียวกับตอนเล่นด้วย mpv
//! ไฟล์หนังถูกอ่านอย่างเดียว ไม่ถูกแก้
use std::ffi::OsString;
use std::fmt::Write as _;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};
use crate::subtitle::subdoc::SubDoc;

pub(crate) fn work_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("tmp");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

/// ที่อยู่ไฟล์ในคำสั่งตัวกรองของ ffmpeg ซึ่งถอดสองชั้น ชั้นคำสั่งตัวกรอง (เครื่องหมายคำพูดเดี่ยว) กับชั้นค่าของตัวเลือก (\: แทน :)
/// ใช้ / แทน \ · เครื่องหมาย ' ในที่อยู่ ปิดคำพูดแล้วใส่ \' ข้างนอก แล้วเปิดคำพูดใหม่
fn filter_path(p: &Path) -> String {
    let l1 = p
        .to_string_lossy()
        .replace('\\', "/")
        .replace(':', "\\:")
        .replace('\'', "\\'");
    format!("'{}'", l1.replace('\'', "'\\''"))
}

/// ตัวกรอง subtitles · original_size ขนาดจริงของภาพหนัง (libass ใช้คิดเส้นขอบและเงาตอน ScaledBorderAndShadow ไม่ใช่ yes)
pub(crate) fn subs_filter(
    sub: &Path,
    fonts: Option<&Path>,
    ow: u32,
    oh: u32,
    alpha: bool,
) -> String {
    let mut s = format!("subtitles=f={}", filter_path(sub));
    if ow > 0 && oh > 0 {
        let _ = write!(s, ":original_size={ow}x{oh}");
    }
    if let Some(f) = fonts {
        let _ = write!(s, ":fontsdir={}", filter_path(f));
    }
    if alpha {
        s.push_str(":alpha=1");
    }
    s
}

/// ซับทั้งไฟล์เป็นไฟล์ชั่วคราว UTF-8 (libass อ่าน UTF-8) · ชื่อขึ้นต้น sub- โปรแกรมกวาดทิ้งเองตอนเปิดครั้งหน้า (lib.rs)
pub(crate) struct TmpSub(pub(crate) PathBuf);
impl TmpSub {
    pub(crate) fn new(work: &Path, doc: &SubDoc) -> Result<Self, String> {
        let ext = match doc.kind.as_str() {
            "ass" => "ass",
            "ssa" => "ssa",
            "vtt" => "vtt",
            _ => "srt",
        };
        let p = work.join(format!(
            "sub-shot-{}.{ext}",
            crate::cover::poster_image::unique()
        ));
        std::fs::write(&p, crate::subtitle::subdoc::render(doc)).map_err(|e| e.to_string())?;
        Ok(Self(p))
    }
}
impl Drop for TmpSub {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn ffmpeg_png(tools: &Path, args: &[OsString]) -> Result<Vec<u8>, String> {
    let o = run_tool_timeout(tools, "ffmpeg", args, Duration::from_secs(60))?;
    if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 8 {
        let err = String::from_utf8_lossy(&o.stderr);
        let last = err
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .unwrap_or("")
            .trim()
            .to_string();
        return Err(if last.is_empty() {
            "วาดภาพไม่สำเร็จ".into()
        } else {
            format!("วาดภาพไม่สำเร็จ {last}")
        });
    }
    Ok(o.stdout)
}

const PNG_OUT: [&str; 6] = ["-frames:v", "1", "-f", "image2pipe", "-c:v", "png"];

/// เอกสารที่ส่งให้ libass วาดภาพนิ่ง กับว่าต้องคิดสีแบบตัวเล่นไหม (BUGS ข้อ 124 ยกวิธีจาก pgs.rs prepare)
/// ASS SSA ตั้ง YCbCr Matrix เป็น None ให้สีตรงสไตล์ ไม่งั้นตัวกรอง subtitles บีบสีเหลือช่วง 16 ถึง 235 (เหลือง 255,215,0 ได้ 235,201,16)
/// แล้วคิดสีแบบ VSFilter เมื่อซับเป็น TV.601 (หรือไม่บอก) บนหนัง HD สูงเกิน 576 จุด แบบที่ mpv แสดง · SRT VTT ffmpeg ใส่ None ให้เองอยู่แล้ว
fn prep(doc: &SubDoc, oh: u32) -> (SubDoc, bool) {
    if doc.kind == "ass" || doc.kind == "ssa" {
        let tv601 = crate::subtitle::pgs::script_tv601(doc);
        let mut d = doc.clone();
        crate::subtitle::pgs::set_matrix_none(&mut d);
        return (d, tv601 && oh > 576);
    }
    (doc.clone(), false)
}

/// ผืนที่วาดซับ w × h จุด ของหนังขนาดจริง ow × oh จุด
#[derive(Clone, Copy)]
pub(crate) struct Canvas {
    pub(crate) w: u32,
    pub(crate) h: u32,
    pub(crate) ow: u32,
    pub(crate) oh: u32,
}

impl Canvas {
    /// วาดเท่าขนาดจริงของหนัง
    pub(crate) fn same(w: u32, h: u32) -> Self {
        Canvas { w, h, ow: w, oh: h }
    }
}

/// ซับหนึ่งภาพที่จะวาด เวลา t_ms ของซับเป็น ms
pub(crate) struct SubPaint<'a> {
    pub(crate) tools: &'a Path,
    pub(crate) work: &'a Path,
    pub(crate) doc: &'a SubDoc,
    pub(crate) fonts: Option<&'a Path>,
    pub(crate) t_ms: f64,
    pub(crate) size: Canvas,
}

/// ซับ ณ เวลา t_ms ขนาด w × h เป็น RGBA แบบไม่คูณความโปร่งใส (แบบ PNG) · ow oh ขนาดจริงของหนัง
/// วาดบนพื้นดำทึบกับพื้นขาวทึบแล้วคิดความทึบเอง (pgs.rs spawn_pair pair_to_rgba) ไม่ใช้โหมด alpha=1 ที่คิดความทึบของสีโปร่งแสงผิด (เงาครึ่งหนึ่ง 128 ได้ 63)
fn subs_rgba(p: &SubPaint) -> Result<Vec<u8>, String> {
    let Canvas { w, h, ow, oh } = p.size;
    let size = if ow > 0 && oh > 0 {
        p.size
    } else {
        Canvas::same(w, h)
    };
    let (d, mangle) = prep(p.doc, size.oh);
    let sub = TmpSub::new(p.work, &d)?;
    let buf = crate::subtitle::pgs::render_pair(
        p.tools,
        &sub.0,
        p.fonts,
        size,
        (p.t_ms.max(0.0) * 1000.0).round() as i64,
    )?;
    Ok(crate::subtitle::pgs::straight_px(&buf, mangle, 0.0))
}

fn png_rgba(px: Vec<u8>, w: u32, h: u32) -> Result<Vec<u8>, String> {
    let img = image::RgbaImage::from_raw(w, h, px).ok_or("ทำภาพไม่ได้")?;
    let mut v = std::io::Cursor::new(Vec::new());
    img.write_to(&mut v, image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(v.into_inner())
}

/// ภาพเฉพาะซับที่วางทับภาพหนังบนจอ · ได้ PNG เป็น data URL
/// t เวลาของซับ ms (เวลาของเฟรมลบดีเลย์ของซับ) · w h ขนาดที่วาด (ขนาดภาพบนจอ) · ow oh ขนาดจริงของภาพหนัง
/// คำขอภาพซับทับภาพของ sub_overlay · รวมค่าของคำขอเป็นก้อนเดียว หน้าจอส่ง { req: {...} } (clippy too_many_arguments BUGS ข้อ 500.5)
#[derive(Deserialize)]
pub struct OverlayReq {
    pub doc: SubDoc,
    pub t: f64,
    pub w: u32,
    pub h: u32,
    pub ow: u32,
    pub oh: u32,
    pub movie: Option<String>,
}

#[tauri::command]
pub async fn sub_overlay(app: AppHandle, req: OverlayReq) -> Result<String, String> {
    let OverlayReq {
        doc,
        t,
        w,
        h,
        ow,
        oh,
        movie,
    } = req;
    let tools = tools_dir(&app)?;
    let work = work_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let film = movie.as_deref().map(Path::new);
        let fonts = paint_fonts(&tools, &work, film, doc.home())?;
        let png = overlay_png(&SubPaint {
            tools: &tools,
            work: &work,
            doc: &doc,
            fonts: fonts.as_deref(),
            t_ms: t,
            size: Canvas {
                w: w.clamp(16, 4096),
                h: h.clamp(16, 4096),
                ow,
                oh,
            },
        })?;
        Ok(format!(
            "data:image/png;base64,{}",
            crate::audio::audiograph::b64(&png)
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapReq {
    /// หนัง · ว่างคือวิดีโอจำลอง ใช้ภาพพื้น bg ที่หน้าจอวาดส่งมา
    movie: Option<String>,
    /// เวลาที่ใช้ seek ให้ได้เฟรมนั้น (วินาที แบบที่หน้าจอส่งให้ vid_frames)
    ss: f64,
    /// เวลาของซับ ms
    t: f64,
    /// ขนาดภาพที่ได้ (ขนาดแสดงผลของหนัง คิดอัตราส่วนภาพแล้ว)
    w: u32,
    h: u32,
    /// ขนาดจริงของภาพหนัง
    ow: u32,
    oh: u32,
    /// subs มีซับ · raw ไม่มีซับ · only เฉพาะซับพื้นโปร่งใส
    mode: String,
    frame: u32,
    /// save บันทึก PNG · copy คัดลอกลงคลิปบอร์ด
    dest: String,
    /// โฟลเดอร์ที่บันทึกตอนเป็นวิดีโอจำลอง (โฟลเดอร์ของไฟล์ซับ) · ไม่มีใช้โฟลเดอร์ผู้ใช้
    dir: Option<String>,
    /// ตัวตรวจ ไม่แตะคลิปบอร์ดของคนที่ใช้คอม คืนขนาดภาพอย่างเดียว
    #[serde(default)]
    dry: bool,
}

#[derive(Serialize)]
pub struct SnapOut {
    path: Option<String>,
    w: u32,
    h: u32,
    bytes: usize,
}

/// ที่บันทึก <โฟลเดอร์>/<ชื่อ>_<ลำดับ>_<เฟรม>.png ลำดับเริ่ม 001 นับขึ้นจนชื่อไม่ชน · สร้างแบบห้ามทับ ชนกันตอนเขียนก็นับต่อ
fn save_new(dir: &Path, stem: &str, frame: u32, png: &[u8]) -> Result<PathBuf, String> {
    // เผื่อ `_99999_9999999.png`
    let stem = crate::cover::rename::fit_stem(dir, stem, 18);
    for n in 1..100_000u32 {
        let p = dir.join(format!("{stem}_{n:03}_{frame}.png"));
        if p.exists() {
            continue;
        }
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&p)
        {
            Ok(mut f) => {
                if let Err(e) = f.write_all(png).and_then(|_| f.sync_all()) {
                    drop(f);
                    let _ = std::fs::remove_file(&p);
                    return Err(format!("เขียนไฟล์ภาพไม่ได้ {e}"));
                }
                return Ok(p);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("เขียนไฟล์ภาพไม่ได้ {e}")),
        }
    }
    Err("ตั้งชื่อไฟล์ภาพไม่ได้".into())
}

/// บันทึกหรือคัดลอกภาพของเฟรมที่เห็น ขนาดเต็มของหนัง (เมนูคลิกขวาบนภาพ)
/// doc กับ bg อยู่นอก req บันทึกการใช้งานจะตัดสองค่านี้ออกก่อนจด (actlog json_detail)
#[tauri::command]
pub async fn vid_snapshot(
    app: AppHandle,
    req: SnapReq,
    doc: Option<SubDoc>,
    bg: Option<String>,
) -> Result<SnapOut, String> {
    let tools = tools_dir(&app)?;
    let work = work_dir(&app)?;
    let hwnd = app
        .get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
        .map_or(0, |h| h.0 as isize);
    tauri::async_runtime::spawn_blocking(move || {
        let w = req.w.clamp(16, 8192);
        let h = req.h.clamp(16, 8192);
        let movie = req
            .movie
            .as_deref()
            .filter(|m| !m.is_empty())
            .map(PathBuf::from);
        if let Some(m) = &movie
            && !m.exists()
        {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        // ซับวาดแยกด้วยตัววาดแบบ PGS แล้ววางบนภาพเอง (BUGS ข้อ 124) · เดิมให้ ffmpeg วาดลงภาพ สีหม่นและความทึบเพี้ยน
        let sub_doc = match (&doc, req.mode != "raw") {
            (Some(d), true) => Some(d),
            (None, true) => return Err("ไม่มีซับให้วาด".into()),
            _ => None,
        };
        let near = doc.as_ref().and_then(SubDoc::home);
        let fonts = paint_fonts(&tools, &work, movie.as_deref(), near)?;
        let paint = |doc| SubPaint {
            tools: &tools,
            work: &work,
            doc,
            fonts: fonts.as_deref(),
            t_ms: req.t,
            size: Canvas {
                w,
                h,
                ow: req.ow,
                oh: req.oh,
            },
        };
        let png = if req.mode == "only" {
            overlay_png(&paint(sub_doc.ok_or("ไม่มีซับให้วาด")?))?
        } else {
            let base = match &movie {
                Some(m) => {
                    let mut a = crate::video::vidframes::seek_args(&tools, m, req.ss, 1);
                    a.push("-vf".into());
                    a.push(frame_filter(w, h).into());
                    a.extend(PNG_OUT.iter().map(OsString::from));
                    a.push("-".into());
                    ffmpeg_png(&tools, &a)?
                }
                // วิดีโอจำลอง ภาพพื้นที่หน้าจอวาดขนาดเต็มส่งมา
                None => {
                    let data = bg
                        .as_deref()
                        .and_then(|s| s.split_once(',').map(|x| x.1))
                        .ok_or("ไม่มีภาพของวิดีโอจำลอง")?;
                    crate::audio::audiograph::unb64(data)?
                }
            };
            match sub_doc {
                Some(d) => subs_on_png(&paint(d), &base)?,
                None => base,
            }
        };
        bytes_out(&png, &req, hwnd, &movie)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "subshot_tests.rs"]
mod tests;

/// ฟอนต์ที่แนบในหนัง (แยกไฟล์ BUGS ข้อ 977.6)
#[path = "subshot_fonts.rs"]
mod fonts;
pub(crate) use fonts::*;

/// ภาพหนังกับซับเป็น PNG (แยกไฟล์ BUGS ข้อ 977.6)
#[path = "subshot_png.rs"]
mod png;
pub(crate) use png::*;
