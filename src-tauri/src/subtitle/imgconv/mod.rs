//! แปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125) · VobSub (.idx .sub) PGS (.sup) และ BDN XML กับ PNG แปลงไปมาได้
//! ย่อขยายขนาดภาพ เปลี่ยนอัตราเฟรม เลื่อนเวลา ตั้งจานสี กรองซับบังคับ · ใช้ BDSup2Sub++ เป็นหลัก ส่วน SeConv ของ Subtitle Edit เป็นทางสำรอง
//! พี่กันสั่ง 15 พ.ย. 2569 "เอามาก็ดีนะ ตอนระบบแปลงจากซับภาพเป็นซับภาพ" แล้วอนุญาตโหลด BDSup2Sub++ 1.0.5
//!
//! 🔴 กันหน้าต่างเด้ง (พี่กันสั่ง "ห้ามเด้งหน้าจออะไรนะ")
//! - BDSup2Sub++ ชุดนี้เป็นโปรแกรมคอนโซล (ชนิด 3 ในหัวไฟล์ PE) ตัวรับคำสั่งเรียก AllocConsole ทุกครั้ง · เปิดด้วย CREATE_NO_WINDOW (tool_command)
//!   จึงมีคอนโซลที่มองไม่เห็นอยู่แล้ว AllocConsole ไม่สร้างหน้าต่างใหม่
//! - ถ้าไม่ส่ง -o โปรแกรมเปิดหน้าต่างแบบ GUI แทน (main.cpp execCLI คืน false) · คำสั่งจากที่นี่ส่งไฟล์ต้นทางกับ -o ทุกครั้ง
//! - โปรแกรมพังกับไฟล์บางไฟล์ (เช่น VobSub ตัวอย่างของ ffmpeg ที่ MPlayer ทำ ล้มด้วย 0xC0000005 ที่แพ็กเก็ตที่ 5) · ตั้ง SetErrorMode ก่อนเปิด
//!   Windows จะไม่ขึ้นกล่องโปรแกรมหยุดทำงาน แล้วบอกให้ลอง Subtitle Edit แทน
//! - ค่าตั้งของ BDSup2Sub++ อยู่ที่ %APPDATA%\bdsup2sub++ · ตั้ง APPDATA เป็นโฟลเดอร์ของโปรแกรมเอง ไม่ปนกับค่าตั้งของคนที่ใช้ตัวหน้าต่าง
//!
//! ไฟล์ต้นทางถูกอ่านอย่างเดียว · ซับในหนังดึงออกมาเป็นไฟล์ชั่วคราวก่อน (MKV ใช้ mkvextract ไฟล์อื่นใช้ ffmpeg เฉพาะ PGS)
//! ผลทำในโฟลเดอร์ชั่วคราวข้างปลายทาง ตรวจแล้วย้ายแบบไม่เขียนทับ (rename::move_no_replace) · ปลายทางมีอยู่แล้วตอบ exists
#![allow(
    unsafe_code,
    reason = "เรียก Win32 หรือ DLL ภายนอกตรง ไฟล์นี้อยู่ในรายการ unsafe ของราวกั้น BUGS ข้อ 195.4"
)]
use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::app::tools::{run_tool_timeout, tool_command, tool_succeeded, tools_dir};

static STOP: AtomicBool = AtomicBool::new(false);

pub fn bdsup_exe(tools: &Path) -> PathBuf {
    tools.join("bdsup2sub").join("bdsup2sub++.exe")
}

/// ปิดกล่อง โปรแกรมหยุดทำงาน ของ Windows ชั่วคราวระหว่างเปิดโปรแกรมลูก (ลูกได้โหมดนี้ติดไปตอนเกิด) แล้วคืนค่าเดิม
fn spawn_quiet(mut cmd: std::process::Command) -> std::io::Result<std::process::Child> {
    use windows_sys::Win32::System::Diagnostics::Debug::{
        SEM_FAILCRITICALERRORS, SEM_NOGPFAULTERRORBOX, SEM_NOOPENFILEERRORBOX, SetErrorMode,
    };
    let old = unsafe {
        SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX)
    };
    let r = cmd.spawn();
    unsafe { SetErrorMode(old) };
    r
}

/// แปลง · แยกจากคำสั่งของหน้าจอ เทสเรียกตรงได้ · progress (ภาพที่ทำแล้ว, ทั้งหมด)
pub fn convert(
    tools: &Path,
    work: &Path,
    req: &ImgReq,
    progress: &dyn Fn(usize, usize),
    cancel: &dyn Fn() -> bool,
) -> Result<ImgOut, String> {
    let target = PathBuf::from(&req.target);
    let kind = out_kind(&target)?;
    let parent = target
        .parent()
        .filter(|p| p.is_dir())
        .ok_or("หาโฟลเดอร์ปลายทางไม่เจอ")?
        .to_path_buf();
    let stem = target
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.trim().is_empty())
        .ok_or("ชื่อไฟล์ปลายทางว่าง")?;
    // ปลายทางที่จะได้ · VobSub สองไฟล์ · BDN XML เป็นโฟลเดอร์ชื่อเดียวกับไฟล์ xml ข้างในมี xml กับภาพ PNG
    let finals: Vec<PathBuf> = match kind {
        "idx" => vec![
            parent.join(format!("{stem}.idx")),
            parent.join(format!("{stem}.sub")),
        ],
        "xml" => vec![parent.join(&stem)],
        _ => vec![target.clone()],
    };
    if finals.iter().any(|f| f.exists()) {
        return Err("exists".into());
    }
    let (input, _in_dir) = input_file(tools, work, req)?;
    let cfg = work.join("bdsup2sub-cfg");
    let _ = std::fs::create_dir_all(&cfg);
    // ทำในโฟลเดอร์ชั่วคราวข้างปลายทาง ไดรฟ์เดียวกัน ย้ายชื่อได้ทันที
    let stage = TmpDir(parent.join(format!(".imgconv-{}", crate::cover::poster_image::unique())));
    std::fs::create_dir_all(&stage.0).map_err(|e| format!("เขียนในโฟลเดอร์ปลายทางไม่ได้ {e}"))?;
    let out_dir = if kind == "xml" {
        stage.0.join(&stem)
    } else {
        stage.0.clone()
    };
    std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
    // BDSup2Sub++ เขียนชื่อภาพที่ไม่ใช่อักษรอังกฤษลงใน xml เป็น ??? โปรแกรมอื่นหาภาพไม่เจอ
    // ให้ทำด้วยชื่ออังกฤษ แล้วเปลี่ยนเฉพาะชื่อไฟล์ xml กลับตอนท้าย (BUGS ข้อ 983.2)
    let plain = kind == "xml" && !stem.is_ascii();
    let made_as = if plain { "sub" } else { &stem };
    let mut out = out_dir.join(format!("{made_as}.{kind}"));
    let args = if req.engine == "seconv" {
        seconv_args(req, &input, &out, kind)
    } else {
        bdsup_args(req, &input, &out, kind)?
    };
    let log = run(tools, &cfg, &req.engine, &args, progress, cancel)?;
    if req.engine == "seconv" {
        seconv_settle(kind, &out)?;
    }
    if req.align_base {
        baseline::align(kind, &out)?;
    }
    if plain {
        let named = out_dir.join(format!("{stem}.xml"));
        std::fs::rename(&out, &named).map_err(|e| format!("ตั้งชื่อไฟล์ xml ไม่ได้ {e}"))?;
        out = named;
    }
    // ตรวจผล
    let made: Vec<PathBuf> = match kind {
        "idx" => vec![out.with_extension("idx"), out.with_extension("sub")],
        "xml" => vec![out_dir.clone()],
        _ => vec![out.clone()],
    };
    if made.iter().any(|f| !f.exists()) {
        return Err("ตัวแปลงจบแล้วแต่ไม่มีไฟล์ผล".into());
    }
    let (images, w, h) = match kind {
        "sup" => {
            let (c, w, h) = probe(tools, &out).ok_or("ไฟล์ PGS ที่ได้อ่านไม่ได้")?;
            if c != "hdmv_pgs_subtitle" {
                return Err(format!("ไฟล์ที่ได้ไม่ใช่ PGS ({c})"));
            }
            (
                crate::subtitle::pgs::shown_sets(&std::fs::read(&out).map_err(|e| e.to_string())?),
                w,
                h,
            )
        }
        "idx" => {
            let (c, w, h) =
                probe(tools, &out.with_extension("idx")).ok_or("ไฟล์ VobSub ที่ได้อ่านไม่ได้")?;
            if c != "dvd_subtitle" {
                return Err(format!("ไฟล์ที่ได้ไม่ใช่ VobSub ({c})"));
            }
            let idx = std::fs::read_to_string(out.with_extension("idx")).unwrap_or_default();
            (
                idx.lines()
                    .filter(|l| l.trim_start().starts_with("timestamp:"))
                    .count(),
                w,
                h,
            )
        }
        _ => {
            let xml = std::fs::read_dir(&out_dir)
                .ok()
                .into_iter()
                .flatten()
                .flatten()
                .find(|e| {
                    e.path()
                        .extension()
                        .is_some_and(|x| x.eq_ignore_ascii_case("xml"))
                })
                .map(|e| e.path())
                .ok_or("ไม่มีไฟล์ xml ในผล")?;
            let s = std::fs::read_to_string(&xml).map_err(|e| e.to_string())?;
            let fmt = |k: &str| {
                s.split(&format!("{k}=\""))
                    .nth(1)
                    .and_then(|r| r.split('"').next())
                    .unwrap_or("")
                    .to_string()
            };
            let vf = fmt("VideoFormat");
            let h: u32 = vf.trim_end_matches(['p', 'i']).parse().unwrap_or(0);
            (
                s.matches("<Event").count(),
                if h > 0 { h * 16 / 9 } else { 0 },
                h,
            )
        }
    };
    if images == 0 {
        return Err("ไฟล์ที่ได้ไม่มีภาพซับเลย".into());
    }
    // ย้ายเข้าที่ · VobSub ย้ายไฟล์ .sub ก่อนแล้ว .idx ถ้าตัวที่สองไม่ได้ ย้ายตัวแรกกลับ
    let mut moved: Vec<(PathBuf, PathBuf)> = vec![];
    let pairs: Vec<(PathBuf, PathBuf)> = match kind {
        "idx" => vec![
            (out.with_extension("sub"), finals[1].clone()),
            (out.with_extension("idx"), finals[0].clone()),
        ],
        _ => vec![(made[0].clone(), finals[0].clone())],
    };
    for (a, b) in pairs {
        if let Err(p) = crate::cover::rename::move_no_replace(&a, &b) {
            for (x, y) in moved.iter().rev() {
                let _ = crate::cover::rename::move_no_replace(y, x);
            }
            return Err(if p.kind == "duplicate" {
                "exists".into()
            } else {
                p.title
            });
        }
        moved.push((a, b));
    }
    let bytes = finals
        .iter()
        .map(|f| {
            if f.is_dir() {
                std::fs::read_dir(f)
                    .ok()
                    .into_iter()
                    .flatten()
                    .flatten()
                    .filter_map(|e| e.metadata().ok())
                    .map(|m| m.len())
                    .sum()
            } else {
                std::fs::metadata(f).map_or(0, |m| m.len())
            }
        })
        .sum();
    let warnings = log
        .iter()
        .map(|l| l.trim())
        .filter(|l| l.starts_with("WARNING"))
        .map(|l| l.trim_start_matches("WARNING:").trim().to_string())
        .collect();
    Ok(ImgOut {
        files: finals.iter().map(|f| f.display().to_string()).collect(),
        images,
        w,
        h,
        bytes,
        warnings,
    })
}

#[tauri::command]
pub async fn imgsub_preview(
    app: AppHandle,
    req: ImgReq,
    index: usize,
) -> Result<ImgPreview, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    let my = PREVIEW_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    tauri::async_runtime::spawn_blocking(move || {
        preview(&tools, &work, &req, index, &|| {
            PREVIEW_GEN.load(Ordering::SeqCst) != my
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
}

#[tauri::command]
pub async fn imgsub_convert(app: AppHandle, req: ImgReq) -> Result<ImgOut, String> {
    STOP.store(false, Ordering::SeqCst);
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subshot::work_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let r = convert(
            &tools,
            &work,
            &req,
            &|done, total| {
                let _ = app.emit("imgsub-progress", Progress { done, total });
            },
            &|| STOP.load(Ordering::SeqCst),
        )?;
        crate::app::actlog::note(
            "แปลงซับภาพ",
            &format!("{} ({} ภาพ)", r.files.join(" "), r.images),
        );
        Ok(r)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn imgsub_cancel() {
    STOP.store(true, Ordering::SeqCst);
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImgTools {
    pub bdsup_ok: bool,
    pub seconv_ok: bool,
}

/// ตัวแปลงที่ใช้ได้ในเครื่องนี้
#[tauri::command]
pub fn imgsub_tools(app: AppHandle) -> Result<ImgTools, String> {
    let tools = tools_dir(&app)?;
    Ok(ImgTools {
        bdsup_ok: bdsup_exe(&tools).exists(),
        seconv_ok: crate::subtitle::pgs::seconv_exe(&tools).exists(),
    })
}

mod preview;
pub use preview::*;
/// ภาพตัวอย่างจากไฟล์ .sup (แยกไฟล์ BUGS ข้อ 977.6)
mod preview_sup;
pub(crate) use preview_sup::*;

mod args;
pub use args::*;

/// จัดเส้นฐานของซับชิดล่าง (BUGS ข้อ 983.1)
mod baseline;

mod input;
pub use input::*;

mod opts;
pub use opts::*;

mod run;
use run::*;

#[cfg(test)]
mod tests;
