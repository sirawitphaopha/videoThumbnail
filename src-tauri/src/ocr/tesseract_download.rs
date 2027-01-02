//! โหลดชุดภาษาเพิ่มตามรุ่นที่เลือก (tesseract_editions.rs) กับคำสั่งที่หน้าจอเรียก รายชื่อภาษา โหลด ยกเลิก
//! แยกจาก tesseract.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::editions::{Edition, Packed, edition_of, packs};
use super::*;

// ---------------------------------------------------------------- โหลดชุดภาษาเพิ่ม

/// โหลดชุดภาษาจาก tessdata ของ Tesseract ลงโฟลเดอร์ของโปรแกรม · โหลดลงชื่อชั่วคราวแล้วย้ายเข้าชื่อจริง
/// ความคืบหน้าจากขนาดไฟล์ที่โหลดได้เทียบขนาดในตาราง · ไฟล์ไม่ตรงกับต้นทางไม่เอาไปทับของเดิม · stop = กดหยุด
pub fn download(
    user: &Path,
    code: &str,
    edition: Edition,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<PathBuf, String> {
    if !LANGS.iter().any(|(c, _)| *c == code) {
        return Err(format!("ไม่รู้จักชุดภาษา {code}"));
    }
    let Some(pack) = packs(code).into_iter().find(|p| p.edition == edition) else {
        return Err(format!("ชุดภาษา {code} ไม่มีรุ่นที่เลือก ลองเลือกรุ่นอื่น"));
    };
    std::fs::create_dir_all(user).map_err(|e| format!("สร้างโฟลเดอร์ชุดภาษาไม่ได้ {e}"))?;
    let url = pack.url(code);
    let sys = PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into()))
        .join("System32");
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
        let got = std::fs::metadata(&part).map_or(0.0, |m| m.len() as f64);
        on((got / pack.size as f64 * 100.0).min(99.0));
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
    if !pack.matches(&part).unwrap_or(false) {
        let _ = std::fs::remove_file(&part);
        return Err("ไฟล์ที่โหลดมาไม่ตรงกับต้นทาง อาจโหลดไม่ครบ ลองใหม่อีกครั้ง".into());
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
    /// รุ่นของไฟล์ที่มีในเครื่อง · ไม่มีไฟล์หรือไม่ตรงรุ่นไหนเป็นค่าว่าง
    edition: Option<Edition>,
    /// รุ่นที่โหลดได้พร้อมขนาด
    packs: Vec<Packed>,
}

/// ทุกภาษาที่โหลดได้ กับสถานะ bundled (แนบมา) downloaded (โหลดแล้ว) หรือว่าง (ยังไม่มี)
#[tauri::command]
pub fn ocr_tess_langs(app: tauri::AppHandle) -> Result<Vec<TessLang>, String> {
    let ocr = crate::app::tools::tools_dir(&app)?.join("ocr");
    let user = user_dir(&app)?;
    let have = installed(&ocr, &user);
    Ok(LANGS
        .iter()
        .filter(|(c, _)| *c != "osd")
        .map(|(c, n)| TessLang {
            code: c.to_string(),
            name: n.to_string(),
            edition: data_dir_for(&ocr, &user, c)
                .and_then(|d| edition_of(&d.join(format!("{c}.traineddata")), c)),
            packs: packs(c),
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
pub async fn ocr_tess_download(
    app: tauri::AppHandle,
    code: String,
    edition: Edition,
) -> Result<(), String> {
    let user = user_dir(&app)?;
    STOP_DL.store(false, std::sync::atomic::Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let c2 = code.clone();
        download(
            &user,
            &code,
            edition,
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
