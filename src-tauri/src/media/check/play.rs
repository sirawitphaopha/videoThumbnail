//! เปิดเล่นหนังที่นาทีที่เสีย หาโปรแกรมเล่นที่ตั้งไว้หรือที่มีในเครื่อง แล้วส่งข้อโต้แย้งให้กระโดดไปเวลานั้น
//! แยกจาก media/check/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R5 (BUGS ข้อ 977.5) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------- เปิดเล่นที่นาที ----------

/// ข้อโต้แย้งให้โปรแกรมเล่นเปิดตรงเวลา · None = โปรแกรมนี้เปิดตรงนาทีจากคำสั่งไม่ได้ (หรือไม่รู้จัก)
/// VLC `--start-time=วินาที` · MPC-HC MPC-BE `/start มิลลิวินาที` · PotPlayer `/seek=ชม:นาที:วินาที` · mpv `--start=วินาที`
pub fn seek_args(player: &Path, file: &Path, secs: f64) -> Option<Vec<OsString>> {
    let name = player
        .file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let s = if secs.is_finite() && secs > 0.0 {
        secs.floor() as u64
    } else {
        0
    };
    let f: OsString = file.into();
    if name.contains("vlc") {
        Some(vec![format!("--start-time={s}").into(), f])
    } else if name.contains("mpc-hc") || name.contains("mpc-be") {
        Some(vec![
            f,
            "/start".into(),
            s.saturating_mul(1000).to_string().into(),
        ])
    } else if name.contains("potplayer") {
        Some(vec![
            f,
            format!("/seek={:02}:{:02}:{:02}", s / 3600, (s % 3600) / 60, s % 60).into(),
        ])
    } else if name.contains("mpv") {
        Some(vec![format!("--start={s}").into(), f])
    } else {
        None
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayResult {
    /// ชื่อโปรแกรมที่เปิด · ว่าง = โปรแกรมหลักของ Windows
    player: String,
    /// เปิดตรงนาทีได้ไหม
    seeked: bool,
}

/// โปรแกรมเล่นตอนไม่ได้ตั้งไว้ในหน้าตั้งค่า (พี่กันสั่ง 9 พ.ย. 2569 ค่าตั้งต้นคือ MPC-HC)
/// ① MPC-HC ② โปรแกรมหลักที่เครื่องใช้เปิดไฟล์ชนิดนี้ ถ้าสั่งกระโดดนาทีได้ (ลงไว้ที่ไหนก็เจอ รวมแบบพกพา · TECH-REVIEW ข้อ 14) ③ ตัวอื่นที่หาเจอและกระโดดนาทีได้
/// None = เครื่องนี้ไม่มี ใช้โปรแกรมหลักของ Windows
pub fn auto_player(found: &[PathBuf], file: &Path) -> Option<PathBuf> {
    let ext = file
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    crate::media::players::mpc_hc(found)
        .or_else(|| {
            crate::app::winutil::default_app_for(&ext).filter(|p| seek_args(p, file, 0.0).is_some())
        })
        .or_else(|| {
            found
                .iter()
                .find(|p| seek_args(p, file, 0.0).is_some())
                .cloned()
        })
}

/// โปรแกรมเล่นที่จะใช้เปิดไฟล์ · ตั้งไว้ในหน้าตั้งค่าใช้ตัวนั้น ไม่ได้ตั้งเลือกเอง (auto_player) · None = ใช้โปรแกรมหลักของ Windows
/// ใช้ร่วมกับปุ่มเปิดเล่นบนชั้นวาง (library.rs) และปุ่มลองฟัง 20 วินาทีของตัวช่วยหาดีเลย์ (delay.rs)
/// โปรแกรมเล่นที่เลือกเองแล้วจำไว้ต่อนามสกุลไฟล์ (BUGS ข้อ 601.9.2 ⑤ พี่กันเคาะ "เอาไปไว้ด้วยละกัน มีไวว้ดีกว่าไม่มี")
/// ใช้ซ้ำเฉพาะเมื่อไฟล์โปรแกรมยังอยู่ ไม่อยู่หาใหม่ · ล้างทุกครั้งที่บันทึกค่าตั้ง (forget_auto_player ใน app/store.rs)
pub(super) static AUTO_PLAYER: Mutex<Vec<(String, PathBuf)>> = Mutex::new(Vec::new());

/// ล้างโปรแกรมเล่นที่จำไว้ เรียกตอนบันทึกค่าตั้ง (เปลี่ยนโปรแกรมเล่นหรือรายการโปรแกรมแล้วต้องเลือกใหม่)
pub fn forget_auto_player() {
    AUTO_PLAYER.lock_or_recover().clear();
}

/// เลือกโปรแกรมเล่นเอง ใช้ตัวที่จำไว้ถ้าไฟล์โปรแกรมยังอยู่ · ไม่เจอเลยไม่จำ ครั้งหน้าหาใหม่ (อาจเพิ่งลงโปรแกรม)
pub(super) fn auto_player_cached(file: &Path) -> Option<PathBuf> {
    let ext = file
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if let Some(p) = AUTO_PLAYER
        .lock_or_recover()
        .iter()
        .find(|x| x.0 == ext)
        .map(|x| x.1.clone())
        .filter(|p| p.is_file())
    {
        return Some(p);
    }
    let found = auto_player(&crate::media::players::scan(), file);
    let mut c = AUTO_PLAYER.lock_or_recover();
    c.retain(|x| x.0 != ext);
    if let Some(p) = &found {
        c.push((ext, p.clone()));
    }
    found
}

pub fn player_for(app: &AppHandle, file: &Path) -> Result<Option<PathBuf>, String> {
    let set = app
        .state::<SettingsStore>()
        .current
        .lock_or_recover()
        .player_path
        .clone();
    if set.trim() == crate::media::players::SYSTEM {
        Ok(None)
    } else if set.trim().is_empty() {
        Ok(auto_player_cached(file))
    } else if Path::new(&set).exists() {
        Ok(Some(PathBuf::from(&set)))
    } else {
        Err(format!("หาโปรแกรมเล่นหนัง {set} ไม่เจอ  ตั้งใหม่ได้ที่หน้าตั้งค่า"))
    }
}

/// ไฟล์ที่ปุ่มเปิดเล่นยอมเปิด · นามสกุลหนังกับเสียงชุดเดียวกับ MOVIE_EXT AUDIO_EXT ใน src/lib/api/files.ts
/// (AUDIT ข้อ 133 · เดิมรับที่อยู่อะไรก็ได้ ไม่มีโปรแกรมเล่นแล้วส่งให้ Windows เปิดตรง ไฟล์ .exe .bat ก็รัน)
pub(super) const PLAYABLE: &[&str] = &[
    "mkv", "mp4", "m4v", "mov", "avi", "webm", "ts", "m2ts", "mpg", "mpeg", "vob", "flv", "wmv",
    "mp3", "flac", "wav", "m4a", "aac", "ac3", "eac3", "dts", "ogg", "opus", "mka", "wma", "wv",
    "ape", "tak",
];
pub(crate) fn playable(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| PLAYABLE.iter().any(|x| x.eq_ignore_ascii_case(e)))
}

/// เปิดเล่นที่นาทีที่เสีย · ใช้โปรแกรมที่ตั้งไว้ ไม่ได้ตั้งเลือกเอง (auto_player) ไม่เจอเปิดด้วยโปรแกรมหลักของ Windows (เปิดตรงนาทีไม่ได้)
/// ทำนอกเธรดหน้าจอ (async) เดินโฟลเดอร์หาโปรแกรมเล่นบนไดรฟ์ที่หลับอยู่ หน้าต่างไม่ค้าง (BUGS ข้อ 601.8 · แบบปุ่มเปิดเล่นบนชั้นวาง play_movie)
#[tauri::command(async)]
pub fn play_at(app: AppHandle, path: String, secs: f64) -> Result<PlayResult, String> {
    let file = Path::new(&path);
    if !playable(file) {
        return Err("เปิดเล่นได้เฉพาะไฟล์หนังกับไฟล์เสียง".into());
    }
    if !file.exists() {
        return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
    }
    let player = player_for(&app, file)?;
    let Some(exe) = player else {
        use tauri_plugin_opener::OpenerExt;
        app.opener()
            .open_path(path, None::<&str>)
            .map_err(|e| format!("เปิดเล่นไม่ได้: {e}"))?;
        return Ok(PlayResult {
            player: String::new(),
            seeked: false,
        });
    };
    let name = exe
        .file_stem()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let (args, seeked) = match seek_args(&exe, file, secs) {
        Some(a) => (a, true),
        None => (vec![file.into()], false),
    };
    std::process::Command::new(&exe)
        .args(args)
        .spawn()
        .map_err(|e| format!("เปิดโปรแกรมเล่นหนังไม่ได้: {e}"))?;
    Ok(PlayResult {
        player: name,
        seeked,
    })
}
