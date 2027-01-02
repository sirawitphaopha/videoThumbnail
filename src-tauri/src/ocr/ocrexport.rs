//! ส่งออกผล OCR (แผน OCR ขั้น 12) · ตาม ExportTextAsSubtitle SaveAllImagesWithHtmlIndex กับ Ok ของ OcrViewModel ใน Subtitle Edit
//! ① ซับตัวหนังสือ SubRip กับ Advanced SubStation เขียนผ่าน subdoc (รหัสอักษรที่เลือก ไม่ทับไฟล์เดิม) · ชนิดอื่นให้ SeConv ของ Subtitle Edit แปลงจากไฟล์ ASS ชั่วคราว
//! ② ซับที่อยู่บนจอ (BUGS ข้อ 143 ⑭) แยกเป็นแถวต่อกลุ่มตำแหน่งแล้วติดแท็ก {\anN} แบบ SplitTextByAlignmentGroups หรือรวมไว้ล่างจอ
//! ③ เอกสารให้หน้าแก้ซับ (ASS ขนาดภาพตามจอของซับรูป เก็บตำแหน่ง)
//! ④ ภาพทุกภาพพร้อมหน้า HTML ค้นคำได้ แปลจาก OcrHtmlExporter.cs
//! Subtitle Edit · Copyright (c) Nikolaj Olsson · MIT License (ข้อความเต็มใน tools/licenses)

use crate::app::inflight;
use crate::app::tools::tools_dir;
use crate::subtitle::subdoc::{self, Enc, Event, Item, SubDoc};
use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use tauri::AppHandle;

pub const SRT: &str = "SubRip";
pub const ASS: &str = "AdvancedSubStationAlpha";

/// ชนิดไฟล์ที่ SeConv เขียนได้
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct ExpFormat {
    pub id: String,
    pub name: String,
    pub ext: String,
}

/// ชนิดไฟล์ทั้งหมดที่ SeConv เขียนเป็นตัวหนังสือได้ (ถาม seconv formats --json ครั้งเดียวแล้วจำ) · SubRip กับ ASS อยู่บนสุด
pub fn formats(tools: &Path) -> Vec<ExpFormat> {
    // จำเฉพาะตอนอ่านรายชื่อได้ · ครั้งแรกล้ม (SeConv ช้าตอนเครื่องเพิ่งเปิด) ครั้งหน้าถามใหม่ ไม่จำรายการสั้นจนปิดโปรแกรม (ผู้ช่วยตรวจทาน R21)
    static CACHE: OnceLock<Vec<ExpFormat>> = OnceLock::new();
    let base = || {
        vec![
            ExpFormat {
                id: SRT.into(),
                name: "SubRip".into(),
                ext: ".srt".into(),
            },
            ExpFormat {
                id: ASS.into(),
                name: "Advanced Sub Station Alpha".into(),
                ext: ".ass".into(),
            },
        ]
    };
    if !crate::subtitle::pgs::seconv_exe(tools).exists() {
        return base();
    }
    if let Some(v) = CACHE.get() {
        return v.clone();
    }
    let v = {
        let args: Vec<OsString> = vec!["formats".into(), "--json".into()];
        let out = crate::app::tools::run_tool_timeout(
            &tools.join("seconv"),
            "seconv",
            &args,
            std::time::Duration::from_secs(60),
        )
        .ok();
        let json = out.and_then(|o| serde_json::from_slice::<serde_json::Value>(&o.stdout).ok());
        let mut v = base();
        if let Some(list) = json.as_ref().and_then(|j| j["formats"].as_array()) {
            for f in list {
                if f["type"].as_str() != Some("text") || f["inputOnly"].as_bool() == Some(true) {
                    continue;
                }
                let id = f["id"].as_str().unwrap_or_default().to_string();
                if id.is_empty() || id == SRT || id == ASS {
                    continue;
                }
                v.push(ExpFormat {
                    id,
                    name: f["name"].as_str().unwrap_or_default().to_string(),
                    ext: f["extension"].as_str().unwrap_or_default().to_string(),
                });
            }
        }
        v
    };
    if v.len() > 2 {
        let _ = CACHE.set(v.clone());
    }
    v
}

/// ให้ SeConv แปลงไฟล์ ASS เป็นชนิด id ลงโฟลเดอร์ชั่วคราว คืนที่อยู่ไฟล์ผล
fn seconv_to(
    tools: &Path,
    input: &Path,
    dir: &Path,
    name: &str,
    id: &str,
    enc: &str,
) -> Result<PathBuf, String> {
    if !crate::subtitle::pgs::seconv_exe(tools).exists() {
        return Err(
            "ยังไม่มี SeConv ในโฟลเดอร์เครื่องมือ ส่งออกได้เฉพาะ SubRip กับ Advanced SubStation".into(),
        );
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let encoding = match enc {
        "utf16" => "utf-16",
        "tis" => "windows-874",
        _ => "utf-8",
    };
    let args: Vec<OsString> = vec![
        input.as_os_str().to_owned(),
        id.into(),
        format!("--output-folder:{}", dir.display()).into(),
        format!("--output-filename:{name}").into(),
        format!("--encoding:{encoding}").into(),
        "--overwrite".into(),
        "--quiet".into(),
    ];
    // อ่านสองท่อพร้อมกันและมีเวลาหมด · เดิมอ่านท่อผลจนจบก่อน SeConv เขียนข้อผิดพลาดยาวแล้วค้างทั้งคู่ (ผู้ช่วยตรวจทาน R6)
    let o = crate::app::tools::run_tool_timeout(
        &tools.join("seconv"),
        "seconv",
        &args,
        std::time::Duration::from_secs(120),
    )?;
    let msg = format!(
        "{}{}",
        String::from_utf8_lossy(&o.stdout),
        String::from_utf8_lossy(&o.stderr)
    );
    let st = o.status;
    let out = dir.join(name);
    let made = if out.is_file() {
        Some(out)
    } else {
        // บางชนิด SeConv ต่อนามสกุลของชนิดเอง ใช้ไฟล์เดียวที่ได้ในโฟลเดอร์
        std::fs::read_dir(dir).ok().and_then(|r| {
            r.flatten()
                .map(|e| e.path())
                .find(|p| p.is_file() && p != input)
        })
    };
    match made {
        Some(p) if st.success() => {
            // SeConv เขียน UTF-8 มี BOM เสมอ · เลือกไม่มี BOM ตัดออกเอง
            if enc == "utf8"
                && let Ok(b) = std::fs::read(&p)
                && let Some(r) = b.strip_prefix(&[0xEF, 0xBB, 0xBF])
            {
                std::fs::write(&p, r).map_err(|e| e.to_string())?;
            }
            Ok(p)
        }
        _ => {
            let why = msg
                .lines()
                .map(str::trim)
                .rfind(|l| !l.is_empty() && !l.starts_with(['│', '┌', '└', '─', '╭', '╰']))
                .unwrap_or("")
                .to_string();
            Err(format!("SeConv แปลงไฟล์ไม่สำเร็จ {why}"))
        }
    }
}

/// ข้อความทั้งไฟล์ที่จะได้ (ช่องดูตัวอย่างของหน้าต่างส่งออก) · ชนิดของ SeConv แปลงจริงลงโฟลเดอร์ชั่วคราวแล้วอ่านกลับ
pub fn preview(tools: &Path, work: &Path, req: &ExpReq) -> Result<String, String> {
    let doc = doc_of(req);
    if req.fmt == SRT || req.fmt == ASS {
        return Ok(subdoc::render(&doc));
    }
    let dir = work.join(format!("ocrexp-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let input = dir.join("ocr.ass");
    let r = std::fs::write(
        &input,
        subdoc::to_bytes(&SubDoc {
            enc: enc_of("utf8bom"),
            ..doc
        })
        .0,
    )
    .map_err(|e| e.to_string())
    .and_then(|_| seconv_to(tools, &input, &dir.join("out"), "ocr", &req.fmt, "utf8"))
    .and_then(|p| std::fs::read(&p).map_err(|e| e.to_string()));
    let _ = std::fs::remove_dir_all(&dir);
    let b = r?;
    Ok(subdoc::decode(&b).0)
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct ExpOut {
    pub path: String,
    pub lines: usize,
    pub bytes: u64,
    /// ตัวอักษรที่รหัสที่เลือกเก็บไม่ได้ จึงเขียนเป็น UTF-8 แทน
    pub bad_char: Option<String>,
}

/// เขียนไฟล์ส่งออก · ไฟล์ชื่อนี้มีอยู่แล้วคืน Err("exists") ไม่เขียนทับ
pub fn export(tools: &Path, work: &Path, req: &ExpReq, target: &Path) -> Result<ExpOut, String> {
    if target.exists() {
        return Err("exists".into());
    }
    let doc = doc_of(req);
    let lines = doc.events.len();
    if lines == 0 {
        return Err("ยังไม่มีบรรทัดที่มีข้อความให้ส่งออก".into());
    }
    if req.fmt == SRT || req.fmt == ASS {
        let saved = subdoc::save(&doc, target, "new", false)?;
        return Ok(ExpOut {
            path: saved.path,
            lines,
            bytes: std::fs::metadata(target).map_or(0, |m| m.len()),
            bad_char: saved.bad_char,
        });
    }
    // SeConv แทนตัวที่รหัสเก็บไม่ได้ด้วยเครื่องหมายคำถาม ตรวจก่อนแล้วใช้ UTF-8 แบบเดียวกับ SRT (BUGS ข้อ 1526)
    let bad_char = subdoc::to_bytes(&SubDoc {
        enc: enc_of(&req.enc),
        ..doc.clone()
    })
    .2;
    let enc = if bad_char.is_some() {
        "utf8bom"
    } else {
        &req.enc
    };
    let dir = work.join(format!("ocrexp-{}", crate::cover::poster_image::unique()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let input = dir.join("ocr.ass");
    let name = target
        .file_name()
        .map_or_else(|| "ocr".into(), |n| n.to_string_lossy().to_string());
    // ผลของ SeConv อยู่ในโฟลเดอร์ทำงานของโปรแกรม (ไดรฟ์ C) ที่เก็บอาจอยู่คนละไดรฟ์ ย้ายข้ามไดรฟ์ไม่ได้
    // จึงลอกเป็นไฟล์ชั่วคราวข้างที่เก็บก่อน แล้วเปลี่ยนชื่อในไดรฟ์เดียวกันแบบไม่ทับ (เจอตอนตรวจขั้น 12 ส่งออก WebVTT ไปไดรฟ์ D)
    let partial = subdoc::partial_of(target);
    let noted = inflight::track(&partial, Some(target), inflight::Kind::Temp)?;
    let r = std::fs::write(
        &input,
        subdoc::to_bytes(&SubDoc {
            enc: enc_of("utf8bom"),
            ..doc
        })
        .0,
    )
    .map_err(|e| e.to_string())
    .and_then(|_| seconv_to(tools, &input, &dir.join("out"), &name, &req.fmt, enc))
    .and_then(|p| {
        std::fs::copy(&p, &partial)
            .map(|_| ())
            .map_err(|e| format!("เขียนไฟล์ไม่ได้ {e}"))
    })
    .and_then(|_| noted.ready())
    .and_then(|_| {
        crate::cover::rename::move_no_replace(&partial, target).map_err(|e| {
            if e.kind == "duplicate" {
                "exists".to_string()
            } else {
                e.title
            }
        })
    });
    let _ = std::fs::remove_dir_all(&dir);
    if r.is_err() {
        let _ = std::fs::remove_file(&partial);
    }
    r?;
    crate::app::actlog::note(
        "ส่งออกซับจาก OCR",
        &format!("{} ({})", target.display(), req.fmt),
    );
    Ok(ExpOut {
        path: target.display().to_string(),
        lines,
        bytes: std::fs::metadata(target).map_or(0, |m| m.len()),
        bad_char: bad_char.map(|c| c.to_string()),
    })
}

// ---------------------------------------------------------------- คำสั่ง

#[tauri::command]
pub async fn ocr_export_formats(app: AppHandle) -> Result<Vec<ExpFormat>, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || Ok(formats(&tools)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_export_preview(app: AppHandle, req: ExpReq) -> Result<String, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subs::work_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || preview(&tools, &work, &req))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_export(app: AppHandle, req: ExpReq, target: String) -> Result<ExpOut, String> {
    let tools = tools_dir(&app)?;
    let work = crate::subtitle::subs::work_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || export(&tools, &work, &req, Path::new(&target)))
        .await
        .map_err(|e| e.to_string())?
}

/// เอกสารให้หน้าแก้ซับ (ASS เก็บตำแหน่ง ไม่มีไฟล์ของตัวเอง กดบันทึกแล้วถามที่เก็บ)
#[tauri::command]
pub fn ocr_export_doc(req: ExpReq) -> SubDoc {
    doc_of(&ExpReq {
        fmt: ASS.into(),
        ..req
    })
}

/// บันทึกภาพทุกภาพพร้อมหน้า HTML · texts ข้อความของทุกบรรทัดตามลำดับภาพของงาน OCR · ความคืบหน้าทางเหตุการณ์ ocr-html-progress
#[tauri::command]
pub async fn ocr_save_html(
    app: AppHandle,
    texts: Vec<String>,
    folder: String,
    source: String,
) -> Result<HtmlOut, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // อ่านรายการภาพในเธรดงาน ไม่รอล็อกของงานอ่านบนเธรดของ async runtime (ผู้ช่วยตรวจทาน R19)
        let files: Vec<(PathBuf, f64, Option<f64>, u32, u32)> = crate::ocr::ocrjob::session()
            .as_ref()
            .map(|s| {
                s.items()
                    .iter()
                    .map(|i| (i.img.file.clone(), i.img.start, i.img.end, i.img.w, i.img.h))
                    .collect()
            })
            .ok_or("ยังไม่ได้เปิดซับรูปในหน้า OCR")?;
        let last = std::sync::atomic::AtomicI64::new(-1);
        save_html(&files, &texts, Path::new(&folder), &source, &|f| {
            let v = (f * 100.0).floor() as i64;
            if last.swap(v, std::sync::atomic::Ordering::Relaxed) != v {
                let _ = tauri::Emitter::emit(&app, "ocr-html-progress", v);
            }
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

mod html;
pub use html::*;

mod doc;
pub use doc::*;

#[cfg(test)]
#[path = "ocrexport_tests.rs"]
mod tests;
