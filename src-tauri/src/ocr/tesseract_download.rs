//! โหลดชุดภาษาเพิ่มจาก tessdata กับคำสั่งที่หน้าจอเรียก รายชื่อภาษา โหลด ยกเลิก
//! แยกจาก tesseract.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- โหลดชุดภาษาเพิ่ม

/// โหลดชุดภาษาจาก tessdata ของ Tesseract ลงโฟลเดอร์ของโปรแกรม · โหลดลงชื่อชั่วคราวแล้วย้ายเข้าชื่อจริง
/// ความคืบหน้าจากขนาดไฟล์ที่โหลดได้เทียบขนาดที่เว็บบอก · stop = กดหยุด
pub fn download(
    user: &Path,
    code: &str,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<PathBuf, String> {
    if !LANGS.iter().any(|(c, _)| *c == code) {
        return Err(format!("ไม่รู้จักชุดภาษา {code}"));
    }
    std::fs::create_dir_all(user).map_err(|e| format!("สร้างโฟลเดอร์ชุดภาษาไม่ได้ {e}"))?;
    let url = DOWNLOAD_URL.replace("{}", code);
    let sys = PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into()))
        .join("System32");
    // ขนาดไฟล์จากหัวของคำตอบ ไว้คิดเปอร์เซ็นต์
    let head = run_tool_timeout(
        &sys,
        "curl",
        ["-sIL", "--max-time", "20", url.as_str()],
        Duration::from_secs(25),
    )
    .ok();
    let total: f64 = head.map_or(0.0, |o| {
        String::from_utf8_lossy(&o.stdout)
            .lines()
            .filter_map(|l| {
                l.to_ascii_lowercase()
                    .strip_prefix("content-length:")
                    .and_then(|v| v.trim().parse::<f64>().ok())
            })
            .next_back()
            .unwrap_or(0.0)
    });
    let part = user.join(format!("{code}.traineddata.partial"));
    let _ = std::fs::remove_file(&part);
    let mut child = tool_command(
        &sys,
        "curl",
        [
            OsString::from("-sSLf"),
            "--max-time".into(),
            "900".into(),
            "-o".into(),
            part.clone().into(),
            url.clone().into(),
        ],
    )
    .stdin(std::process::Stdio::null())
    .stdout(std::process::Stdio::null())
    .stderr(std::process::Stdio::piped())
    .spawn()
    .map_err(|e| format!("เรียก curl ไม่ได้ {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let st = loop {
        if stop() {
            let _ = child.kill();
            let _ = child.wait();
            let _ = std::fs::remove_file(&part);
            return Err("หยุดโหลดแล้ว".into());
        }
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            break st;
        }
        if total > 0.0 {
            on(
                (std::fs::metadata(&part).map_or(0.0, |m| m.len() as f64) / total * 100.0)
                    .min(99.0),
            );
        }
        std::thread::sleep(Duration::from_millis(250));
    };
    let mut err = String::new();
    if let Some(mut e) = child.stderr.take() {
        let _ = std::io::Read::read_to_string(&mut e, &mut err);
    }
    if !st.success() || !part.is_file() {
        let _ = std::fs::remove_file(&part);
        return Err(match st.code() {
            Some(6) | Some(7) | Some(28) => "ต่อเน็ตไม่ได้ หรือเว็บไม่ตอบ ลองใหม่อีกครั้ง".into(),
            Some(22) => format!("เว็บไม่มีชุดภาษา {code} ({})", err.trim()),
            Some(23) => "เขียนไฟล์ชุดภาษาไม่ได้ ไดรฟ์อาจเต็ม".into(),
            _ => format!("โหลดชุดภาษาไม่สำเร็จ ({})", err.trim()),
        });
    }
    let dest = user.join(format!("{code}.traineddata"));
    crate::app::outfile::replace_with(&part, &dest)?;
    on(100.0);
    Ok(dest)
}

// ---------------------------------------------------------------- คำสั่งให้หน้าจอ

/// โฟลเดอร์ชุดภาษาที่โหลดเอง ในโฟลเดอร์ของโปรแกรม
pub fn user_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("ocr")
        .join("tessdata"))
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TessLang {
    code: String,
    name: String,
    have: String,
}

/// ทุกภาษาที่โหลดได้ กับสถานะ bundled (แนบมา) downloaded (โหลดแล้ว) หรือว่าง (ยังไม่มี)
#[tauri::command]
pub fn ocr_tess_langs(app: tauri::AppHandle) -> Result<Vec<TessLang>, String> {
    let ocr = crate::app::tools::tools_dir(&app)?.join("ocr");
    let have = installed(&ocr, &user_dir(&app)?);
    Ok(LANGS
        .iter()
        .filter(|(c, _)| *c != "osd")
        .map(|(c, n)| TessLang {
            code: c.to_string(),
            name: n.to_string(),
            have: have
                .iter()
                .find(|(h, _)| h == c)
                .map(|(_, f)| f.to_string())
                .unwrap_or_default(),
        })
        .collect())
}

static STOP_DL: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// โหลดชุดภาษาเพิ่ม · ความคืบหน้าทางเหตุการณ์ ocr-tess-progress { code percent }
#[tauri::command]
pub async fn ocr_tess_download(app: tauri::AppHandle, code: String) -> Result<(), String> {
    let user = user_dir(&app)?;
    STOP_DL.store(false, std::sync::atomic::Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let c2 = code.clone();
        download(
            &user,
            &code,
            &|p| {
                let _ = tauri::Emitter::emit(
                    &app,
                    "ocr-tess-progress",
                    serde_json::json!({ "code": c2, "percent": p }),
                );
            },
            &|| STOP_DL.load(std::sync::atomic::Ordering::SeqCst),
        )
        .map(|_| ())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn ocr_tess_cancel() {
    STOP_DL.store(true, std::sync::atomic::Ordering::SeqCst);
}
