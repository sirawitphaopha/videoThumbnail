//! หน้าข้อมูลไฟล์ (แผนขั้น 5 · สเปกข้อ 6) · ข้อความ MediaInfo แยกเป็นหัวข้อ · ค่า hash
//! ข้อความเป็นภาษาอังกฤษแบบหน้า Text ของ MediaInfo (สเปก) · แต่ละหัวข้อบอกนามสกุลที่จะได้ถ้าแยกออกมา
//! ไฟล์แนบใน MKV MediaInfo ไม่แยกหัวข้อให้ อ่านจาก mkvmerge -J เพิ่มเอง
//! 🔴 อ่านอย่างเดียว ไฟล์หนังเดิมไม่ถูกแตะ

use crate::app::lock::LockExt;
use std::ffi::OsStr;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager};

use crate::app::hashes::{self, Hashes, Outcome};
use crate::app::tools::{run_tool_timeout, tool_succeeded};

use super::codec_name::codec_detail;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Section {
    /// หัวข้อแบบ MediaInfo เช่น General · Video · Audio #1 · Text #2 · Menu · Attachment #1
    pub title: String,
    /// general video audio text menu attachment
    pub kind: String,
    pub rows: Vec<(String, String)>,
    /// นามสกุลที่จะได้ถ้าแยกหัวข้อนี้ออกมา · General ไม่มี (แยกไม่ได้)
    pub ext: Option<String>,
    /// ภาษาแบบสั้น เช่น th en ใช้ตั้งชื่อไฟล์ที่แยก
    pub lang: Option<String>,
}

/// นามสกุลของแทร็กเสียงตามชนิด (Format กับ Format profile ของ MediaInfo)
/// MP2 เป็น .mp2 ไม่ใช่ .mp3 · WavPack TTA เป็นนามสกุลของตัวเอง · ALAC เป็น .m4a (AUDIT 2026-12-12 ข้อ 45 · เดิมได้ .mp3 กับ .mka)
/// ไฟล์ MKV ตอนแยกจริงใช้ ext_of_codec จาก codec id ของ mkvmerge แทน (extract/mod.rs)
pub(crate) fn audio_ext(format: &str, profile: &str) -> &'static str {
    let f = format.to_lowercase();
    if f.starts_with("mpeg audio") && profile.to_lowercase().contains("layer 2") {
        return "mp2";
    }
    if f.starts_with("wavpack") {
        return "wv";
    }
    if f.starts_with("tta") {
        return "tta";
    }
    if f.starts_with("alac") {
        return "m4a";
    }
    if f.starts_with("e-ac-3") {
        "eac3"
    } else if f.starts_with("ac-3") {
        "ac3"
    } else if f.starts_with("aac") {
        "aac"
    } else if f.starts_with("dts") {
        "dts"
    } else if f.starts_with("mlp fba") || f.contains("truehd") {
        "thd"
    } else if f.starts_with("flac") {
        "flac"
    } else if f.starts_with("opus") {
        "opus"
    } else if f.starts_with("vorbis") {
        "ogg"
    } else if f.starts_with("pcm") {
        "wav"
    } else if f.starts_with("mpeg audio") {
        "mp3"
    } else if f.starts_with("wma") {
        "wma"
    } else {
        "mka"
    }
}

fn text_ext(format: &str, codec: &str) -> &'static str {
    let f = format.to_lowercase();
    let c = codec.to_uppercase();
    if f == "ass" || c.contains("S_TEXT/ASS") {
        "ass"
    } else if f == "ssa" {
        "ssa"
    } else if f == "pgs" {
        "sup"
    } else if f == "vobsub" {
        "sub"
    } else if f.contains("webvtt") {
        "vtt"
    }
    // ซับภาพแบบ DVB ไม่ใช่ตัวหนังสือ เก็บเป็น Matroska (AUDIT 2026-12-12 ข้อ 45 · เดิมได้ .srt ทั้งที่ข้างในเป็นภาพ)
    else if f.contains("dvb") || c.contains("S_DVBSUB") {
        "mks"
    } else {
        "srt"
    }
}

/// MediaInfo บอกภาษาเป็นคำ (German) · ใช้ตารางกลาง media/lang.rs เดิมรู้จักแค่ 6 ภาษา เยอรมันได้ german (BUGS ข้อ 601.9.2 ①)
fn short_lang(l: &str) -> Option<String> {
    super::lang::short(l)
}

/// แยกข้อความ Text ของ MediaInfo เป็นหัวข้อ (บรรทัดว่างคั่น · บรรทัดแรกคือชื่อหัวข้อ · แถว ชื่อ : ค่า)
pub fn parse(text: &str) -> Vec<Section> {
    let mut out = vec![];
    for block in text.replace("\r\n", "\n").split("\n\n") {
        let mut lines = block.lines().filter(|l| !l.trim().is_empty());
        let Some(title) = lines.next().map(|t| t.trim().to_string()) else {
            continue;
        };
        let rows: Vec<(String, String)> = lines
            .filter_map(|l| {
                l.split_once(" : ")
                    .map(|(a, b)| (a.trim().to_string(), b.trim().to_string()))
            })
            .collect();
        let get = |k: &str| {
            rows.iter()
                .find(|r| r.0 == k)
                .map(|r| r.1.clone())
                .unwrap_or_default()
        };
        let kind = title.split(' ').next().unwrap_or("").to_lowercase();
        let ext = match kind.as_str() {
            "video" => Some("mkv".to_string()),
            "audio" => Some(audio_ext(&get("Format"), &get("Format profile")).to_string()),
            "text" => Some(text_ext(&get("Format"), &get("Codec ID")).to_string()),
            "menu" => Some("xml".to_string()),
            _ => None,
        };
        out.push(Section {
            lang: short_lang(&get("Language")),
            title,
            kind,
            rows,
            ext,
        });
    }
    super::programs::fold(out)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfoReply {
    /// ข้อความทั้งหมดสำหรับปุ่มคัดลอกข้อมูลเป็นข้อความ
    text: String,
    sections: Vec<Section>,
}

/// ข้อความ MediaInfo ของไฟล์ แยกหัวข้อ · ต่อหัวข้อไฟล์แนบจาก mkvmerge
#[tauri::command]
pub async fn media_info(app: AppHandle, path: String) -> Result<MediaInfoReply, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let tools = crate::app::tools::tools_dir(&app)?;
        let p = PathBuf::from(&path);
        let out = run_tool_timeout(
            &tools,
            "MediaInfo",
            [p.as_os_str()],
            Duration::from_secs(60),
        )?;
        if !out.status.success() {
            return Err(format!(
                "MediaInfo อ่านไฟล์ไม่ได้ {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        let mut text = String::from_utf8_lossy(&out.stdout)
            .replace("\r\n", "\n")
            .trim_end()
            .to_string();
        let mut sections = parse(&text);
        if p.extension().is_some_and(|e| e.eq_ignore_ascii_case("mkv")) {
            let work = app
                .path()
                .app_local_data_dir()
                .map_err(|e| e.to_string())?
                .join("tmp");
            for (i, a) in attachments(&tools, &p).into_iter().enumerate() {
                let title = format!("Attachment #{}", i + 1);
                let ext = Path::new(&a.0)
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase());
                let mut rows = vec![
                    ("File name".into(), a.0.clone()),
                    ("MIME type".into(), a.1.clone()),
                    ("Size".into(), human(a.2)),
                ];
                // ขนาดรูป · ดึงไฟล์แนบออกมาไว้ในโฟลเดอร์ชั่วคราวของโปรแกรม อ่านแค่หัวรูป แล้วลบทิ้ง (สเปก Dimensions)
                if a.1.starts_with("image/")
                    && let Some((w, h)) = attachment_size(&tools, &p, a.3, &work)
                {
                    rows.push(("Dimensions".into(), format!("{w} × {h} pixels")));
                }
                let _ = write!(
                    text,
                    "\n\n{title}\n{}",
                    rows.iter()
                        .map(|(k, v)| format!("{k:<41}: {v}"))
                        .collect::<Vec<_>>()
                        .join("\n")
                );
                sections.push(Section {
                    title,
                    kind: "attachment".into(),
                    rows,
                    ext,
                    lang: None,
                });
            }
        }
        Ok(MediaInfoReply { text, sections })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn human(b: u64) -> String {
    if b >= 1 << 20 {
        format!("{:.1} MiB", b as f64 / 1048576.0)
    } else {
        format!("{:.0} KiB", b as f64 / 1024.0)
    }
}

/// ไฟล์แนบใน MKV (ชื่อ ชนิด ขนาด เลขของ mkvmerge)
fn attachments(tools: &Path, file: &Path) -> Vec<(String, String, u64, u64)> {
    let Ok(out) = run_tool_timeout(
        tools,
        "mkvmerge",
        [OsStr::new("-J"), file.as_os_str()],
        Duration::from_secs(60),
    ) else {
        return vec![];
    };
    if !tool_succeeded("mkvmerge", &out.status) {
        return vec![];
    }
    let j: Value = serde_json::from_slice(&out.stdout).unwrap_or(Value::Null);
    j["attachments"]
        .as_array()
        .map(|a| {
            a.iter()
                .map(|x| {
                    (
                        x["file_name"].as_str().unwrap_or("").to_string(),
                        x["content_type"].as_str().unwrap_or("").to_string(),
                        x["size"].as_u64().unwrap_or(0),
                        x["id"].as_u64().unwrap_or(0),
                    )
                })
                .collect()
        })
        .unwrap_or_default()
}

/// กว้าง สูง ของรูปที่แนบ · ดึงออกมาไว้ในโฟลเดอร์ชั่วคราวของโปรแกรม อ่านหัวรูป แล้วลบ
fn attachment_size(tools: &Path, file: &Path, id: u64, work: &Path) -> Option<(u32, u32)> {
    std::fs::create_dir_all(work).ok()?;
    let out = work.join(format!("att-{}-{id}", crate::cover::poster_image::unique()));
    let mut t = std::ffi::OsString::from(format!("{id}:"));
    t.push(out.as_os_str());
    let r = run_tool_timeout(
        tools,
        "mkvextract",
        [file.as_os_str(), OsStr::new("attachments"), &t],
        Duration::from_secs(60),
    )
    .ok();
    // ไฟล์ที่ดึงออกมาไม่มีนามสกุล ต้องเดาชนิดจากเนื้อไฟล์ (image_dimensions เดาจากนามสกุล อ่านไม่ได้)
    let dims = r
        .filter(|r| tool_succeeded("mkvextract", &r.status))
        .and_then(|_| {
            image::ImageReader::open(&out)
                .ok()?
                .with_guessed_format()
                .ok()?
                .into_dimensions()
                .ok()
        });
    let _ = std::fs::remove_file(&out);
    dims
}

// ---------------------------------------------------------------- ค่า hash

static HASH_STOP: AtomicBool = AtomicBool::new(false);
static HASH_RUNNING: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn hash_running() -> bool {
    HASH_RUNNING.load(Ordering::SeqCst)
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct HashProgress {
    done: u64,
    total: u64,
}

/// คิดค่า hash ที่ติ๊ก · ความคืบหน้าทางเหตุการณ์ hash-progress · กดหยุดได้ (คืน None) · SHA-256 จดไว้ในคลังใช้ตอนตรวจแบบเร็ว
#[tauri::command]
pub async fn hash_file(
    app: AppHandle,
    path: String,
    algos: Vec<String>,
) -> Result<Option<Hashes>, String> {
    // คิดซ้อนสองงาน (เปลี่ยนหน้าแล้วกลับมากดใหม่) งานหลังล้างตัวหยุดของงานแรก กดหยุดแล้วหยุดทั้งคู่ไม่ได้ · ไม่ให้เริ่มซ้อน (ผู้ช่วยตรวจโค้ดเจอ)
    if HASH_RUNNING.swap(true, Ordering::SeqCst) {
        return Err("กำลังคิดค่า hash อีกไฟล์อยู่ รอให้เสร็จก่อน หรือกดหยุดงานนั้น".into());
    }
    struct Release;
    impl Drop for Release {
        fn drop(&mut self) {
            HASH_RUNNING.store(false, Ordering::SeqCst);
        }
    }
    let _release = Release;
    HASH_STOP.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _guard = jobs.start();
        let p = PathBuf::from(&path);
        let began = crate::media::check::file_mark(&p);
        let r = hashes::compute(
            &p,
            &algos,
            &|done, total| {
                let _ = app.emit("hash-progress", HashProgress { done, total });
            },
            &|| HASH_STOP.load(Ordering::SeqCst) || jobs.cancelled(),
        )?;
        let Outcome::Done(h) = r else { return Ok(None) };
        // ไฟล์ที่ยังเขียนอยู่ได้ค่าของครึ่งไฟล์ ไม่จดเป็นค่าอ้างอิง (BUGS ข้อ 1526)
        let still = crate::media::check::file_mark(&p) == began;
        if let Some(sha) = h.sha256.as_ref().filter(|_| still) {
            // จดเป็นค่าอ้างอิงเฉพาะตอนยังไม่มี · มีแล้วไม่ตรง = ไฟล์ถูกเปลี่ยนหรือเสีย ตั้งสถานะ changed คงค่าเดิมไว้เทียบ แบบตรวจแบบเร็ว (check.rs quick)
            // เดิมจดทับทุกครั้ง ไฟล์ที่เสียแล้วกลายเป็นค่าอ้างอิงใหม่ ตรวจแบบเร็วครั้งหน้าขึ้นสมบูรณ์ (ผู้ช่วยตรวจทั้งสองตัวเจอ)
            let lib = app.state::<Arc<crate::app::library::LibraryStore>>();
            let id = lib
                .movies
                .lock_peek()
                .iter()
                .find(|m| m.path.eq_ignore_ascii_case(&path))
                .map(|m| m.id.clone());
            // เรื่องที่ตรวจเจอว่าเสียหาย ไม่จดค่า hash ของไฟล์ที่เสียเป็นค่าอ้างอิง (AUDIT 12 พ.ย. 2569 ข้อ 3)
            let remember = |m: &mut crate::app::library::Movie| match m.sha256.as_deref() {
                None => {
                    if m.status != "bad" {
                        m.sha256 = Some(sha.clone());
                    }
                }
                Some(old) if old.eq_ignore_ascii_case(sha) => {}
                Some(_) => {
                    if m.status != "bad" {
                        m.status = "changed".into();
                    }
                }
            };
            if let Some(m) = id.and_then(|id| lib.update_movie(&id, remember)) {
                let _ = app.emit("movie-updated", &m);
                if let Err(e) = lib.save() {
                    let _ = app.emit("library-error", e);
                }
            }
        }
        Ok(Some(h))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn hash_cancel() {
    HASH_STOP.store(true, Ordering::SeqCst);
}

#[tauri::command]
pub fn hash_compare(pasted: &str, hashes: Hashes) -> hashes::Compare {
    hashes::compare(pasted, &hashes)
}

#[tauri::command]
pub fn hash_save(
    path: &str,
    sha256: &str,
    target: Option<&str>,
    new_name: Option<bool>,
) -> Result<hashes::HashSaved, String> {
    hashes::save_sha256(
        Path::new(&path),
        sha256,
        target.filter(|t| !t.is_empty()).map(Path::new),
        new_name.unwrap_or(false),
    )
}

/// รายละเอียด codec ของแทร็กเสียงทุกแทร็ก เรียงตามลำดับแทร็กเสียงในไฟล์ · อ่านไม่ได้คืนรายการว่าง หน้าจอใช้ชื่อสั้นจาก ffprobe แทน
#[tauri::command]
pub async fn audio_codec_detail(
    app: AppHandle,
    path: String,
) -> Result<Vec<Option<String>>, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&path);
        let out = run_tool_timeout(
            &tools,
            "MediaInfo",
            [OsStr::new("--Output=JSON"), p.as_os_str()],
            Duration::from_secs(60),
        )?;
        let j = crate::app::tools::tool_json("MediaInfo", &out)?;
        let tracks = j["media"]["track"].as_array().cloned().unwrap_or_default();
        Ok(super::programs::audio_tracks(&tracks)
            .into_iter()
            .map(codec_detail)
            .collect())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "fileinfo_tests.rs"]
mod tests;
