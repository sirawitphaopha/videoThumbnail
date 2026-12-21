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

use super::{FrameImg, SavedFrame, calc};
use crate::app::library::LibraryStore;
use crate::app::store::SettingsStore;
use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};
use crate::subtitle::subdoc::SubDoc;

/// ตำแหน่งของภาพซับรูปบนผืนของซับ (ขนาดผืน cw × ch)
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct OvGeo {
    pub x: i32,
    pub y: i32,
    pub cw: u32,
    pub ch: u32,
}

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
    /// ซับที่วางบนภาพ (ไม่มี = ภาพไม่มีซับ) ใช้ตั้งส่วนต่อท้ายชื่อไฟล์ (BUGS ข้อ 170.5 ②)
    #[serde(default)]
    pub sub: Option<SubMark>,
    /// ชนิดไฟล์ของรอบนี้แทนค่าตั้ง (หนัง HDR ที่ตอบให้เปลี่ยนเป็น HEIC เฉพาะเรื่องนั้น) · ไม่มี = ตามหน้าตั้งค่า
    #[serde(default)]
    pub format: Option<String>,
    /// บันทึกแบบ HDR หรือ 10 บิต เป็น HEIC 10 bit พร้อมข้อมูลสีของหนัง (BUGS ข้อ 170.5 ④) · false = ภาพธรรมดา 8 bit
    #[serde(default)]
    pub hdr: bool,
}

/// ซับที่วางบนภาพ · key แทร็ก (f:<เลข> หรือ p:<ที่อยู่>) · lang รหัสภาษาสามตัวของแทร็กในหนัง ว่าง = ไม่รู้ · path ไฟล์ซับที่จับคู่ (หาภาษาจากชื่อไฟล์)
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct SubMark {
    pub key: String,
    pub lang: String,
    pub path: String,
}

/// บันทึกหรือคัดลอกเฟรม · doc ซับข้อความ (ถ้าเปิดซับ) · bg ภาพซับรูปของแต่ละเฟรมเป็น data URL ลำดับเดียวกับ items
/// doc กับ bg อยู่นอก req บันทึกการใช้งานตัดสองค่านี้ออกก่อนจด (actlog json_detail)
#[tauri::command]
pub async fn grab_save(
    app: AppHandle,
    req: SaveReq,
    doc: Option<SubDoc>,
    bg: Option<Vec<Option<String>>>,
) -> Result<Vec<SaveOut>, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    let cache_root = super::full::cache_root(&app)?;
    let fi: FrameImg = app
        .state::<SettingsStore>()
        .current
        .lock()
        .map_err(|_| "อ่านค่าตั้งไม่ได้")?
        .frame_img
        .clone();
    let hwnd = app
        .get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    let lib = app.state::<Arc<LibraryStore>>().inner().clone();
    let paths: Vec<String> = lib
        .movies
        .lock()
        .map(|m| m.iter().map(|x| x.path.clone()).collect())
        .unwrap_or_default();
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let movie = PathBuf::from(&req.movie);
        if !movie.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let copy = req.dest == "copy";
        if copy && req.items.len() != 1 {
            return Err("คัดลอกได้ทีละภาพ".into());
        }
        if req.items.is_empty() {
            return Err("ยังไม่ได้เลือกเฟรม".into());
        }
        // ชื่อชนกับเรื่องอื่นบนชั้นวาง ภาพจะปนกัน บันทึกและคัดลอกไม่ได้จนกว่าจะเปลี่ยนชื่อหนัง (BUGS ข้อ 170.5 ①)
        let clash = super::names::clashes(
            &movie,
            paths.iter().map(String::as_str),
            fi.folder().as_deref(),
        );
        if !clash.is_empty() {
            return Err(format!("{CLASH}{}", clash.join("\n")));
        }
        let dir = calc::save_dir(&movie, fi.folder().as_deref());
        let stem = movie
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "video".into());
        let lang = req.sub.as_ref().map(sub_lang);
        let key = req.sub.as_ref().map(|s| s.key.clone()).unwrap_or_default();
        let recorded: Vec<SavedFrame> = req
            .id
            .as_deref()
            .and_then(|id| {
                lib.movies
                    .lock()
                    .ok()?
                    .iter()
                    .find(|m| m.id == id)
                    .map(|m| m.frames_saved.clone())
            })
            .unwrap_or_default();
        let mut found = super::found_in(&dir, &stem);
        let fonts = doc
            .as_ref()
            .and_then(|_| crate::subtitle::subshot::movie_fonts(&tools, &work, &movie));
        let color = super::hdr::color_of(&tools, &movie);
        let pre = &super::hdr::sdr_pre(&color);
        let fmt = req
            .format
            .clone()
            .filter(|f| ["png", "jpg", "webp", "heic", "tiff"].contains(&f.as_str()))
            .unwrap_or_else(|| fi.format.clone());
        let rich = req.hdr && !copy && color.rich();
        let enc = FrameImg {
            format: fmt.clone(),
            ..fi.clone()
        };
        let mut outs = vec![];
        let mut saved: Vec<(u32, String, String)> = vec![];
        for (i, it) in req.items.iter().enumerate() {
            let fail = |e: String| SaveOut {
                n: it.n,
                status: "failed".into(),
                path: None,
                w: 0,
                h: 0,
                error: Some(e),
            };
            let mut tag = String::new();
            if !copy {
                // นับว่ามีแล้วเฉพาะไฟล์นามสกุลเดียวกัน บันทึกซ้ำเป็นชนิดอื่นได้ (AUDIT-2026-12-12 ข้อ 20 · BUGS ข้อ 443.4)
                match pick_tag(
                    it.n,
                    lang.as_deref(),
                    &key,
                    &same_ext(&found, out_ext(&fmt, rich, fi.png16)),
                    &recorded,
                ) {
                    Ok(t) => tag = t,
                    Err(p) => {
                        outs.push(SaveOut {
                            n: it.n,
                            status: "exists".into(),
                            path: Some(p),
                            w: 0,
                            h: 0,
                            error: None,
                        });
                        continue;
                    }
                }
            }
            let ov_png = bg
                .as_ref()
                .and_then(|v| v.get(i).cloned().flatten())
                .and_then(|s| {
                    crate::audio::audiograph::unb64(s.split(',').next_back().unwrap_or("")).ok()
                });
            // HDR หรือ 10 บิต ถอดใหม่จากไฟล์หนังเป็น 16 bit (แคชเป็นภาพธรรมดาที่แปลงแสงแล้ว) วางซับแบบแปลงสี แล้วเป็น HEIC 10 bit (BUGS ข้อ 170.5 ④)
            if rich {
                let rext = out_ext(&fmt, true, fi.png16);
                match save_rich(
                    &tools,
                    &work,
                    &movie,
                    it,
                    doc.as_ref(),
                    ov_png.as_deref(),
                    fonts.as_deref(),
                    req.ow,
                    req.oh,
                    fi.quality,
                    &color,
                    rext,
                ) {
                    Ok((data, w, h)) => {
                        if let Err(e) = std::fs::create_dir_all(&dir) {
                            outs.push(fail(format!("สร้างโฟลเดอร์เก็บภาพไม่ได้ {e}")));
                            continue;
                        }
                        let p = dir.join(calc::frame_name(&stem, it.ms, it.n, &tag, rext));
                        match write_new(&p, &data) {
                            Ok(()) => {
                                found.push((it.n, tag.clone(), p.to_string_lossy().to_string()));
                                saved.push((it.n, tag, p.to_string_lossy().to_string()));
                                outs.push(SaveOut {
                                    n: it.n,
                                    status: "saved".into(),
                                    path: Some(p.to_string_lossy().to_string()),
                                    w,
                                    h,
                                    error: None,
                                });
                            }
                            Err(e) => outs.push(fail(e)),
                        }
                    }
                    Err(e) => outs.push(fail(e)),
                }
                continue;
            }
            // แคชต้องอยู่ในโฟลเดอร์แคชของโปรแกรมเท่านั้น
            let cached = it
                .cache
                .as_deref()
                .map(PathBuf::from)
                .filter(|p| cache_ok(&cache_root, p))
                .and_then(|p| std::fs::read(p).ok());
            let base = match cached {
                Some(b) => b,
                None => match frame_png(&tools, &movie, it.ss, pre) {
                    Ok(b) => b,
                    Err(e) => {
                        outs.push(fail(e));
                        continue;
                    }
                },
            };
            let png = match (&doc, ov_png, it.ov) {
                (_, Some(sub), Some(g)) => overlay_sub(&base, &sub, g),
                (Some(d), _, _) => image::load_from_memory(&base)
                    .map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))
                    .and_then(|im| {
                        crate::subtitle::subshot::subs_on_png(
                            &tools,
                            &work,
                            d,
                            &base,
                            fonts.as_deref(),
                            it.t_sub,
                            im.width(),
                            im.height(),
                            req.ow,
                            req.oh,
                        )
                    }),
                _ => Ok(base),
            };
            let png = match png {
                Ok(p) => p,
                Err(e) => {
                    outs.push(fail(e));
                    continue;
                }
            };
            let img = match image::load_from_memory_with_format(&png, image::ImageFormat::Png) {
                Ok(i) => i,
                Err(e) => {
                    outs.push(fail(format!("อ่านภาพที่วาดไม่ได้ {e}")));
                    continue;
                }
            };
            let (w, h) = (img.width(), img.height());
            if copy {
                if !req.dry {
                    crate::app::winutil::clipboard_image(hwnd, &png, &img.to_rgba8())?;
                }
                outs.push(SaveOut {
                    n: it.n,
                    status: "copied".into(),
                    path: None,
                    w,
                    h,
                    error: None,
                });
                continue;
            }
            // HEIC ใช้ตัวเข้ารหัส libheif (เดิมส่งเข้า encode_image ที่ไม่รู้จัก HEIC ได้ข้อมูล PNG ในไฟล์ชื่อ .heic BUGS ข้อ 170.5)
            let (data, ext) = match fmt.as_str() {
                // บีบ PNG ตามค่าตั้ง บีบไม่สำเร็จใช้ไฟล์เดิม ไม่ทำให้บันทึกล้ม (BUGS ข้อ 309)
                "png" => (
                    if fi.png_optimize {
                        super::pngopt::optimize(&png)
                    } else {
                        png
                    },
                    "png",
                ),
                "heic" => match crate::audio::graphimg::encode_heic(&tools, &png, &enc.graph_img())
                {
                    Ok((b, _, _)) => (b, "heic"),
                    Err(e) => {
                        outs.push(fail(e));
                        continue;
                    }
                },
                f => match crate::audio::graphimg::encode_image(&png, &enc.graph_img()) {
                    Ok((b, _, _)) => (
                        b,
                        if f == "jpg" {
                            "jpg"
                        } else if f == "tiff" {
                            "tif"
                        } else {
                            f
                        },
                    ),
                    Err(e) => {
                        outs.push(fail(e));
                        continue;
                    }
                },
            };
            if let Err(e) = std::fs::create_dir_all(&dir) {
                outs.push(fail(format!("สร้างโฟลเดอร์เก็บภาพไม่ได้ {e}")));
                continue;
            }
            let p = dir.join(calc::frame_name(&stem, it.ms, it.n, &tag, ext));
            match write_new(&p, &data) {
                Ok(()) => {
                    found.push((it.n, tag.clone(), p.to_string_lossy().to_string()));
                    saved.push((it.n, tag, p.to_string_lossy().to_string()));
                    outs.push(SaveOut {
                        n: it.n,
                        status: "saved".into(),
                        path: Some(p.to_string_lossy().to_string()),
                        w,
                        h,
                        error: None,
                    });
                }
                Err(e) => outs.push(fail(e)),
            }
        }
        // จดไว้ในคลังด้วย (28.28.2 "มี 26.1 บันทึกไว้ด้วยแหละ")
        if let (Some(id), false) = (req.id.as_deref(), saved.is_empty()) {
            // เวลาที่บันทึก หน้าคลังภาพแบบตามวันที่เก็บใช้แบ่งกลุ่ม (BUGS ข้อ 202.5)
            let now = super::now_ms();
            if let Some(m) = lib.update_movie(id, |m| {
                for (n, t, p) in &saved {
                    super::record_saved(
                        &mut m.frames_saved,
                        *n,
                        t,
                        if t.is_empty() { "" } else { &key },
                        p,
                        now,
                    );
                }
            }) {
                let _ = lib.save();
                let _ = app2.emit("movie-updated", &m);
            }
        }
        Ok(outs)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ชื่อไฟล์ภาพ (แยกไฟล์ BUGS ข้อ 977.4)
#[path = "save_name.rs"]
mod name;
pub use name::*;

/// ทำภาพที่บันทึก (แยกไฟล์ BUGS ข้อ 977.4)
#[path = "save_img.rs"]
mod img;
pub use img::*;
