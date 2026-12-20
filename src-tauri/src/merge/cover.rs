//! ช่องปกของหน้ารวมไฟล์ ดึงปกเดิมในหนังมาให้ดู และเอารูปใหม่ที่ครอปไว้ออก · แยกจาก mod.rs
use super::*;
use crate::app::lock::LockExt;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CoverPreview {
    preview: String,
    width: u32,
    height: u32,
    bytes: u64,
}

/** ภาพของปกเดิมในหนัง (ไฟล์แนบเลข id) ให้หน้าจอดูในช่องปก · ดึงลงโฟลเดอร์ภาพตัวอย่างของโปรแกรม (หน้าจอเปิดรูปได้เฉพาะโฟลเดอร์นี้) */
#[tauri::command]
pub async fn merge_cover_preview(
    app: AppHandle,
    path: String,
    id: u64,
    slot: String,
) -> Result<CoverPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // slot เป็นส่วนของชื่อไฟล์ รับเฉพาะสองช่องนี้ (ผู้ช่วยตรวจขั้น 10 ข้อ 22 · แบบ poster_render)
        if slot != "cover" && slot != "cover_land" {
            return Err("ช่องปกไม่ถูกต้อง".into());
        }
        let (tools, _) = tools_of(&app)?;
        let dir = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("previews");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let out = dir.join(format!(
            "merge-old-{slot}-{}",
            crate::cover::poster_image::unique()
        ));
        let src = Path::new(&path);
        let ok = if is_matroska(src) {
            let mut target = OsString::from(format!("{id}:"));
            target.push(out.as_os_str());
            let r = run_tool_timeout(
                &tools,
                "mkvextract",
                [OsStr::new(&path), OsStr::new("attachments"), &target],
                Duration::from_secs(120),
            )?;
            tool_succeeded("mkvextract", &r.status)
        } else {
            // ปกที่ฝังใน MP4 MOV mkvextract เปิดไม่ได้ ดึงสตรีมรูปปกด้วย ffmpeg ไม่แปลง
            match attached_pic_index(&tools, src) {
                Some(ix) => {
                    let map = format!("0:{ix}");
                    let r = run_tool_timeout(
                        &tools,
                        "ffmpeg",
                        [
                            OsStr::new("-v"),
                            OsStr::new("error"),
                            OsStr::new("-nostdin"),
                            OsStr::new("-n"),
                            OsStr::new("-i"),
                            src.as_os_str(),
                            OsStr::new("-map"),
                            OsStr::new(&map),
                            OsStr::new("-c"),
                            OsStr::new("copy"),
                            OsStr::new("-frames:v"),
                            OsStr::new("1"),
                            OsStr::new("-f"),
                            OsStr::new("image2"),
                            out.as_os_str(),
                        ],
                        Duration::from_secs(120),
                    )?;
                    tool_succeeded("ffmpeg", &r.status)
                }
                None => false,
            }
        };
        if !ok || !out.exists() {
            let _ = std::fs::remove_file(&out);
            return Err("ดึงรูปปกเดิมออกมาไม่ได้".into());
        }
        let bytes = std::fs::metadata(&out).map(|m| m.len()).unwrap_or(0);
        let (width, height) = image::ImageReader::open(&out)
            .ok()
            .and_then(|r| r.with_guessed_format().ok())
            .and_then(|r| r.into_dimensions().ok())
            .unwrap_or((0, 0));
        if let Some(old) = app
            .state::<MergeState>()
            .previews
            .lock_or_recover()
            .insert(slot, out.clone())
        {
            let _ = std::fs::remove_file(old);
        }
        Ok(CoverPreview {
            preview: out.to_string_lossy().to_string(),
            width,
            height,
            bytes,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เอารูปปกใหม่ที่ครอปไว้ในช่องนั้นออก (ปุ่มเอาออกของรูปใหม่ · ล้างทั้งหมด)
#[tauri::command]
pub fn merge_cover_drop(st: State<'_, MergeState>, slot: Option<String>) {
    let mut c = st.covers.lock_or_recover();
    match slot {
        Some(s) => {
            c.remove(&s);
        }
        None => c.clear(),
    }
}
