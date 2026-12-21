//! แยกไฟล์ออกจากไฟล์หนัง (แผนขั้น 5 · สเปกข้อ 6 แถบแยกไฟล์)
//! MKV ใช้ MKVToolNix (ภาพ → mkvmerge เป็น .mkv · เสียง ซับ → mkvextract tracks · บท → chapters · ไฟล์แนบ → attachments)
//! ไฟล์อื่นใช้ ffmpeg -c copy ไม่แปลงใหม่
//! ชื่อแบบ ดาวเหนือ (2023).Audio1.th.ac3 · ลงโฟลเดอร์ <ชื่อหนัง> แยกไฟล์ ข้างไฟล์หนัง (ตัวอ่านโฟลเดอร์ข้ามโฟลเดอร์นี้)
//! 🔴 ไม่เขียนทับ · เขียนเป็น .partial ก่อนแล้วย้ายด้วย move_no_replace · ชื่อชนให้ผู้ใช้เลือกข้ามหรือต่อท้ายเลข
//! 🔴 ไฟล์หนังเดิมไม่ถูกแตะ อ่านอย่างเดียว · กดหยุดแล้วลบไฟล์ที่ทำค้าง ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ

use std::ffi::{OsStr, OsString};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app::tools::{ToolFail, run_tool_timeout, tool_command, tool_succeeded};

#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    /// video audio text menu attachment
    pub kind: String,
    /// ลำดับในชนิดเดียวกัน เริ่ม 1 (Audio #2 = 2)
    pub nth: usize,
    pub ext: String,
    pub lang: Option<String>,
    /// ไฟล์แนบใช้ชื่อเดิมของมัน
    pub name: Option<String>,
    /// ชิ้นเวลาของแต่ละเฟรม (timestamps) บอกว่าเป็นของแทร็กชนิดไหน video audio text (BUGS ข้อ 130)
    #[serde(default)]
    pub of: Option<String>,
}

/// ขนาดจริงของสิ่งที่จะแยก จาก mkvmerge -J · แทร็กดูสถิติ NUMBER_OF_BYTES ไฟล์แนบดูขนาดไฟล์ · ไม่รู้คืน None
pub fn known_bytes(j: &Value, it: &Item) -> Option<u64> {
    let num = |v: &Value| {
        v.as_u64()
            .or_else(|| v.as_str().and_then(|s| s.trim().parse().ok()))
    };
    match it.kind.as_str() {
        "attachment" => j["attachments"]
            .as_array()?
            .iter()
            .find(|a| it.name.as_deref().is_some_and(|n| a["file_name"] == n))
            .and_then(|a| num(&a["size"])),
        "video" | "audio" | "text" => {
            let p = &find_track(j, &it.kind, it.nth)?["properties"];
            num(&p["tag_number_of_bytes"]).or_else(|| num(&p["number_of_bytes"]))
        }
        _ => None,
    }
}

/// ที่ว่างที่ต้องมีก่อนแยก · รู้ขนาดจริง เผื่อ 5% กับ 16 MB · ไม่รู้ ภาพเท่าไฟล์หนัง บท ชิ้นเวลา ซับ ไม่เกิน 256 MB อื่น ๆ สูตรเดิม
/// เดิมแยกซับไม่กี่ KB จากไฟล์ 40 GB ต้องการที่ว่าง 10 GB ขึ้นว่าที่ว่างไม่พอทั้งที่พอ (AUDIT-2026-12-12 ข้อ 18 · BUGS ข้อ 443.5)
pub fn need_space(kind: &str, src_size: u64, known: Option<u64>) -> u64 {
    // ขนาดมาจากแท็กในไฟล์หนัง แท็กเพี้ยนได้เลขใหญ่สุด บวกแล้ววนกลับเป็นเลขน้อย จะผ่านด่านที่ว่างผิด ๆ
    if let Some(b) = known {
        return b.saturating_add(b / 20).saturating_add(16 << 20);
    }
    match kind {
        "video" => src_size,
        "text" | "menu" | "timestamps" => (256u64 << 20).min(src_size.saturating_add(64 << 20)),
        _ => (src_size / 4)
            .max(64 << 20)
            .min(src_size.saturating_add(64 << 20)),
    }
}

/// ข้อมูลของไฟล์ MKV ที่หน้าเสียงและซับใช้บอกว่าแยกอะไรได้บ้าง (BUGS ข้อ 130)
#[derive(Serialize, Clone, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExtractInfo {
    pub mkv: bool,
    pub tags: bool,
    pub chapters: bool,
    /// ดีเลย์ของแทร็กเสียงลำดับที่ n (เริ่ม 1) เทียบกับภาพ มิลลิวินาที แบบ gMKVExtractGUI FindAndSetDelays
    pub delays: Vec<i64>,
}

fn mkv_json(tools: &Path, file: &Path) -> Result<Value, String> {
    let out = run_tool_timeout(
        tools,
        "mkvmerge",
        [OsStr::new("-J"), file.as_os_str()],
        Duration::from_secs(60),
    )?;
    tool_json("mkvmerge", &out)
}

/// ผล JSON ของ mkvmerge -J หรือ ffprobe · อ่านไฟล์ไม่ได้บอกสาเหตุเป็นประโยคไทย (BUGS ข้อ 150) เดิมขึ้นข้อความภาษาอังกฤษของตัวอ่าน JSON
/// mkvmerge บอกปัญหาในช่อง errors ของ JSON ส่วน ffprobe บอกทาง stderr
fn tool_json(tool: &str, out: &std::process::Output) -> Result<Value, String> {
    let j: Option<Value> = serde_json::from_slice(&out.stdout).ok();
    let mut lines: Vec<String> = j
        .as_ref()
        .and_then(|j| j["errors"].as_array())
        .map(|a| {
            a.iter()
                .filter_map(|e| e.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    match j {
        Some(j) if tool_succeeded(tool, &out.status) && lines.is_empty() => Ok(j),
        _ => {
            lines.extend(crate::app::tools::tool_lines(&String::from_utf8_lossy(
                &out.stderr,
            )));
            Err(crate::app::tools::explain_fail(tool, &lines, Some(&out.status)).line())
        }
    }
}

/// แท็ก chapter และดีเลย์จาก mkvmerge -J · ดีเลย์ = เวลาแรกของเสียงลบเวลาแรกของภาพ (minimum_timestamp หน่วยนาโนวินาที) · ไม่มีภาพนับจากศูนย์
pub fn info_of(j: &Value) -> ExtractInfo {
    let count = |k: &str| {
        j[k].as_array()
            .map(|a| {
                a.iter()
                    .map(|x| x["num_entries"].as_u64().unwrap_or(1))
                    .sum::<u64>()
            })
            .unwrap_or(0)
    };
    let tracks = j["tracks"].as_array().cloned().unwrap_or_default();
    let ms = |t: &Value| {
        t["properties"]["minimum_timestamp"]
            .as_i64()
            .map(|ns| ns / 1_000_000)
    };
    let video = tracks
        .iter()
        .find(|t| t["type"] == "video")
        .and_then(ms)
        .unwrap_or(0);
    let delays = tracks
        .iter()
        .filter(|t| t["type"] == "audio")
        .map(|t| ms(t).map(|a| a - video).unwrap_or(0))
        .collect();
    ExtractInfo {
        mkv: true,
        tags: count("global_tags") + count("track_tags") > 0,
        chapters: count("chapters") > 0,
        delays,
    }
}

mod one;
pub use one::*;
/// แยกหลายแทร็กในการอ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 482.7)
mod multi;
pub use multi::*;
#[cfg(test)]
#[path = "multi_tests.rs"]
mod multi_tests;

#[cfg(test)]
#[path = "ext_tests.rs"]
mod ext_tests;
#[cfg(test)]
#[path = "names_tests.rs"]
mod names_tests;
#[cfg(test)]
mod tests;

/// ชื่อไฟล์ (แยกไฟล์ BUGS ข้อ 977.5)
mod names;
pub use names::*;
/// เตรียมแทร็กกับวางไฟล์ (แยกไฟล์ BUGS ข้อ 977.5)
mod place;
pub use place::*;

// ---------------------------------------------------------------- คำสั่งให้หน้าจอเรียก

static STOP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// กำลังแยกอยู่ · กดแยกซ้อนอีกงาน (เปลี่ยนหน้าแล้วกลับมากดใหม่) ไม่ให้เริ่ม เพราะใช้ตัวหยุดตัวเดียวกันและ .partial ชื่อเดียวกัน (ผู้ช่วยตรวจโค้ดเจอ)
static RUNNING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[tauri::command]
pub fn extract_running() -> bool {
    RUNNING.load(std::sync::atomic::Ordering::SeqCst)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractReq {
    path: String,
    /// ว่าง = <ชื่อหนัง> แยกไฟล์ ข้างไฟล์หนัง
    folder: Option<String>,
    items: Vec<Item>,
    /// ต่อชิ้น ask = ชื่อชนให้ถาม · skip = ข้ามไฟล์นี้ · number = ตั้งชื่อใหม่ต่อท้ายเลข 2
    policy: Vec<String>,
    /// รูปแบบชื่อแทร็ก (ค่าตั้ง extractPattern) · ว่าง = แบบตั้งต้น
    #[serde(default)]
    pattern: Option<String>,
    /// แยกแบบเดียวกันจากไฟล์อื่น · หาเลขแทร็ก นามสกุล และภาษาของไฟล์นี้ใหม่ ชิ้นที่ไฟล์นี้ไม่มีขึ้นว่าไม่มี (BUGS ข้อ 130)
    #[serde(default)]
    batch: bool,
}

#[tauri::command]
pub async fn extract_info(app: tauri::AppHandle, path: String) -> Result<ExtractInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let tools = crate::app::tools::tools_dir(&app)?;
        let p = PathBuf::from(&path);
        if !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("mkv")) {
            return Ok(ExtractInfo::default());
        }
        Ok(info_of(&mkv_json(&tools, &p)?))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct ExtractResult {
    folder: String,
    /// ต่อชิ้น done skipped conflict failed cancelled queued
    states: Vec<String>,
    files: Vec<Option<String>>,
    /// ไฟล์ที่สองของชิ้นเดียวกัน · ซับ VobSub ได้ .idx ใน files กับ .sub ในช่องนี้ (BUGS ข้อ 150)
    pair: Vec<Option<String>>,
    error: Option<String>,
    /// บรรทัดสุดท้ายที่เครื่องมือพิมพ์ตอนไม่สำเร็จ หน้าจอใส่ในปุ่ม ⓘ (BUGS ข้อ 150)
    detail: Option<String>,
    /// เรื่องที่ควรรู้ เช่น ตัดชื่อให้สั้นลง
    notes: Vec<String>,
    /// แทร็กที่ชื่อชนกับแทร็กอื่นในรอบเดียวกัน ต่อท้ายเลขให้แล้ว (BUGS ข้อ 601.9.1)
    renamed: Vec<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ExtractProgress {
    index: usize,
    percent: f64,
}

#[tauri::command]
pub fn extract_default_folder(path: String) -> String {
    default_folder(Path::new(&path))
        .to_string_lossy()
        .to_string()
}

#[tauri::command]
pub fn extract_cancel() {
    STOP.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// แยกชิ้นที่ติ๊กทีละชิ้นตามลำดับ · ความคืบหน้าทางเหตุการณ์ extract-progress · ชื่อชนไม่ทำ บอกกลับให้ถาม
#[tauri::command]
pub async fn extract_start(
    app: tauri::AppHandle,
    req: ExtractReq,
) -> Result<ExtractResult, String> {
    use std::sync::atomic::Ordering;
    use tauri::{Emitter, Manager};
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err("กำลังแยกไฟล์อีกงานอยู่ รอให้เสร็จก่อน หรือกดหยุดงานนั้น".into());
    }
    STOP.store(false, Ordering::SeqCst);
    struct Release;
    impl Drop for Release {
        fn drop(&mut self) {
            RUNNING.store(false, std::sync::atomic::Ordering::SeqCst);
        }
    }
    let _release = Release;
    tauri::async_runtime::spawn_blocking(move || {
        let tools = crate::app::tools::tools_dir(&app)?;
        let jobs = app.state::<std::sync::Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        let src = PathBuf::from(&req.path);
        let stem = src.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let dir = req.folder.clone().filter(|f| !f.trim().is_empty()).map(PathBuf::from).unwrap_or_else(|| default_folder(&src));
        // สาเหตุเป็นประโยคไทย ไม่ใช่ข้อความภาษาอังกฤษของ Windows (BUGS ข้อ 150)
        std::fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์ที่เก็บไม่ได้ {}", e.raw_os_error().map(crate::app::tools::win_reason).unwrap_or_else(|| e.to_string())))?;
        let n = req.items.len();
        let mut r = ExtractResult { folder: dir.to_string_lossy().to_string(), states: vec!["queued".into(); n], files: vec![None; n], pair: vec![None; n], ..Default::default() };
        let src_size = std::fs::metadata(&src).map(|m| m.len()).unwrap_or(0);
        let src_mkv = src.extension().map(|e| e.eq_ignore_ascii_case("mkv")).unwrap_or(false);
        // ข้อมูลแทร็กของไฟล์นี้ ใช้ทำดีเลย์ในชื่อเสียง ชื่อแทร็ก และแยกหลายไฟล์ (BUGS ข้อ 130)
        let j = if src_mkv { mkv_json(&tools, &src).ok() } else { None };
        let info = j.as_ref().map(info_of).unwrap_or_default();
        if req.batch && !src_mkv { return Err("แยกหลายไฟล์ทำได้เฉพาะไฟล์ MKV".into()); }
        let pattern = req.pattern.clone().unwrap_or_default();
        // ทุกชิ้นของ MKV ที่ใช้ mkvextract รอรวมเป็นคำสั่งเดียว อ่านไฟล์รอบเดียว (AUDIT-2026-12-12 ข้อ 82 · BUGS ข้อ 601.9.2 ③ · multi.rs)
        let stop = || STOP.load(std::sync::atomic::Ordering::SeqCst) || jobs.cancelled();
        let emit = |i: usize, p: f64| { let _ = app.emit("extract-progress", ExtractProgress { index: i, percent: p }); };
        let mut pending: Vec<Pending> = vec![];
        let mut pending_need = 0u64;
        let mut taken = Taken::default();
        for (i, it0) in req.items.iter().enumerate() {
            let Some(it_fixed) = ready_item(j.as_ref(), &info, it0, req.batch, src_mkv) else { r.states[i] = "missing".into(); continue; };
            let it = &it_fixed;
            let delay = if it.kind == "audio" { info.delays.get(it.nth.saturating_sub(1)).copied() } else { None };
            let track_name = j.as_ref().and_then(|j| find_track(j, track_kind(it), it.nth)?["properties"]["track_name"].as_str().map(String::from));
            let vobsub = is_vobsub(src_mkv, it);
            let extra = partial_of(Path::new(""), vobsub).to_string_lossy().encode_utf16().count();
            let (name, cut) = fit_name_with(&dir, &stem, extra, &|st| out_name_with(st, it, &pattern, delay, track_name.as_deref()));
            if cut { r.notes.push(format!("{} ชื่อยาวเกินที่ Windows รับ จึงตัดท้ายชื่อหนังเป็น {name}", title_of(it))); }
            let target = dir.join(name);
            // ไฟล์ที่แยกต้องอยู่ในโฟลเดอร์ที่เลือกเท่านั้น · กันชื่อที่หลุดตัวกรอง
            if target.parent() != Some(dir.as_path()) {
                r.states[i] = "failed".into();
                r.error = Some(format!("แยก {} ไม่สำเร็จ ชื่อไฟล์ไม่ปลอดภัย  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", title_of(it)));
                break;
            }
            let (target, renamed) = match pick_name(target, vobsub, req.policy.get(i).map_or("ask", String::as_str), &taken) {
                Pick::Use { target, renamed } => (target, renamed),
                Pick::Skip => { r.states[i] = "skipped".into(); continue; }
                Pick::Conflict(hit) => { r.states[i] = "conflict".into(); r.files[i] = Some(hit.to_string_lossy().to_string()); continue; }
            };
            // ที่ว่างในไดรฟ์ · ใช้ขนาดจริงจาก mkvmerge ถ้ารู้ (AUDIT-2026-12-12 ข้อ 18 · BUGS ข้อ 443.5)
            let need = need_space(&it.kind, src_size, j.as_ref().and_then(|j| known_bytes(j, it)));
            let free = crate::app::outfile::free_space(&dir);
            let want = need.saturating_add(pending_need);
            if free < want {
                let title = title_of(it);
                let drive = dir.to_string_lossy().chars().next().unwrap_or('?').to_ascii_uppercase();
                let gb = |b: u64| if b >= 1 << 30 { format!("{:.1} GB", b as f64 / 1073741824.0) } else { format!("{:.0} MB", b as f64 / 1048576.0) };
                r.states[i] = "failed".into();
                r.error = Some(format!("แยก {title} ไม่สำเร็จ พื้นที่ในไดรฟ์ {drive} ไม่พอ  ต้องการ {} แต่เหลือ {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", gb(want), gb(free)));
                break;
            }
            let partial = partial_of(&target, vobsub);
            // ที่อยู่ยาวเกินที่ Windows รับ · บอกตรงสาเหตุก่อนเริ่ม (เดิมเครื่องมือหรือตัวย้ายล้มแล้วขึ้นว่าหาไฟล์ไม่เจอ ผู้ช่วยตรวจโค้ดเจอ · TECH-REVIEW ข้อ 16)
            if partial.to_string_lossy().encode_utf16().count() > crate::cover::rename::MAX_PATH_LEN {
                r.states[i] = "failed".into();
                r.error = Some(format!("แยก {} ไม่สำเร็จ โฟลเดอร์ที่เก็บยาวเกินไป  กดเปลี่ยนที่เก็บเป็นโฟลเดอร์ที่สั้นกว่า แล้วลองใหม่  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", title_of(it)));
                continue;
            }
            taken.reserve(&target, vobsub);
            if renamed { r.renamed.push(format!("{} ใช้ชื่อ {}", title_of(it), target.file_name().unwrap_or_default().to_string_lossy())); }
            if let Some(mode) = mode_of(src_mkv, it) {
                // บทหรือแท็กชิ้นที่สองของโหมดเดียวกัน รันกลุ่มเดิมก่อน คำสั่งหนึ่งเขียนได้ไฟล์เดียวต่อโหมด
                if single_mode(mode) && pending.iter().any(|p| mode_of(src_mkv, &p.it) == Some(mode)) {
                    if !flush(&tools, &src, j.as_ref(), &mut pending, &mut r, &emit, &stop) { break; }
                    pending_need = need;
                } else {
                    pending_need = want;
                }
                pending.push(Pending { i, it: it.clone(), target, vobsub });
                continue;
            }
            // ชิ้นที่ต้องแยกเดี่ยว รันกลุ่มที่รอก่อน ลำดับไฟล์ที่ได้ตามรายการเดิม
            if !flush(&tools, &src, j.as_ref(), &mut pending, &mut r, &emit, &stop) { break; }
            pending_need = 0;
            match place_item(&tools, &src, it, &target, vobsub, &|p| emit(i, p), &stop) {
                // VobSub ได้สองไฟล์ files เก็บ .idx ที่โปรแกรมอื่นเปิด pair เก็บ .sub (BUGS ข้อ 150)
                Ok(Placed::Done(fs)) => {
                    r.states[i] = "done".into();
                    r.files[i] = fs.first().map(|f| f.to_string_lossy().to_string());
                    r.pair[i] = fs.get(1).map(|f| f.to_string_lossy().to_string());
                }
                Ok(Placed::Cancelled) => {
                    r.states[i] = "cancelled".into();
                    break;
                }
                // ข้อความบนการ์ดเป็นสาเหตุภาษาไทย ข้อความของเครื่องมือไปอยู่ในปุ่ม ⓘ
                Err(e) => { r.states[i] = "failed".into(); r.error = Some(format!("แยก {} ไม่สำเร็จ  {}  ไฟล์ที่แยกเสร็จแล้วยังอยู่ครบ", title_of(it), e.why)); r.detail = e.detail; break; }
            }
        }
        // กลุ่มที่ค้างท้ายรายการ หรือค้างตอนเจอชิ้นที่ทำไม่ได้ (ชิ้นก่อนหน้าที่พร้อมแล้วยังแยกให้)
        let cancelled = r.states.iter().any(|s| s == "cancelled");
        if !cancelled { flush(&tools, &src, j.as_ref(), &mut pending, &mut r, &emit, &stop); }
        else { for p in pending { r.states[p.i] = "cancelled".into(); } }
        Ok(r)
    }).await.map_err(|e| e.to_string())?
}
