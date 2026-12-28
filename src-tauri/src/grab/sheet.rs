//! ภาพสรุปทั้งเรื่องในภาพเดียว (contact sheet) แบบ MPC-HC File > Save Thumbnails (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10)
//! พี่กันสั่ง "เอาๆๆ คลิกขวาทำได้ เเละมีตัวตั้งค่าด้วยว่าจะเอากี่ภาพ มีหน้าให้ปรับแต่งก่อนส่งออกด้วย"
//! ฝั่งนี้ทำแค่สองอย่าง ① ถอดภาพเล็กกระจายเท่ากันทั้งเรื่อง ส่งเป็น data URL ไม่เขียนไฟล์ (ผืนวาดของหน้าจอเอาภาพจาก asset protocol ไปส่งออกไม่ได้ ภาพข้ามต้นทางทำให้ผืนวาดถูกล็อก)
//! ② เขียนภาพที่หน้าจอประกอบเสร็จลงโฟลเดอร์ภาพเฟรมของเรื่องนั้น ไม่ทับไฟล์เดิม
//! การจัดตาราง หัวภาพบอกชื่อไฟล์ ขนาด ความยาว codec กับเวลาบนแต่ละภาพ วาดในหน้าต่างปรับแต่ง (ContactSheetDialog.tsx) ด้วยฟอนต์ของโปรแกรม ภาษาไทยขึ้นถูก ปรับแล้วเห็นทันที
//! หนัง HDR แปลงแสงเป็นภาพธรรมดาด้วยตัวกรองเดียวกับภาพเล็กของหน้าเฟรม (hdr::sdr_pre)
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::app::store::SettingsStore;
use crate::app::tools::{run_tool_timeout, tool_succeeded, tools_dir};

/// จำนวนภาพมากสุดต่อแผ่น (10 คอลัมน์ 10 แถว)
pub const MAX_SHOTS: u32 = 100;

#[derive(Serialize, Clone, Debug)]
pub struct SheetFrame {
    /// วินาทีของภาพนี้
    pub t: f64,
    /// ภาพ JPEG เป็น data URL
    pub data: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct SheetFrames {
    pub duration: f64,
    pub frames: Vec<SheetFrame>,
}

/// เวลาของภาพ n ภาพ กระจายเท่ากันทั้งเรื่อง ภาพละกึ่งกลางช่วงของตัวเอง ไม่เอาเฟรมแรกที่มักดำกับเฟรมท้ายที่เป็นเครดิต (แบบ MPC-HC)
pub fn shot_times(duration: f64, n: u32) -> Vec<f64> {
    if !(duration.is_finite() && duration > 0.0) || n == 0 {
        return vec![];
    }
    let n = n.min(MAX_SHOTS);
    (0..n)
        .map(|i| duration * (i as f64 + 0.5) / n as f64)
        .collect()
}

/// ชื่อไฟล์ภาพสรุป · <ชื่อหนัง> ภาพสรุป <คอลัมน์>x<แถว>.<นามสกุล> · ชื่อซ้ำไล่ (2) (3)
pub fn sheet_name(stem: &str, cols: u32, rows: u32, ext: &str, k: u32) -> String {
    if k <= 1 {
        format!("{stem} ภาพสรุป {cols}x{rows}.{ext}")
    } else {
        format!("{stem} ภาพสรุป {cols}x{rows} ({k}).{ext}")
    }
}

/// ถอดภาพเล็ก n ภาพกว้าง w จุด กระจายทั้งเรื่อง · ไม่เขียนไฟล์ลงเครื่อง
#[tauri::command]
pub async fn grab_sheet_frames(
    app: AppHandle,
    movie: String,
    count: u32,
    width: u32,
) -> Result<SheetFrames, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let movie = PathBuf::from(&movie);
        if !movie.exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let duration = crate::media::probe::probe(&tools, &movie)
            .ok()
            .and_then(|p| p.duration)
            .ok_or("อ่านความยาวของหนังไม่ได้")?;
        let w = width.clamp(80, 1920) & !1;
        let pre = super::hdr::sdr_pre(&super::hdr::color_of(&tools, &movie));
        let mut frames = vec![];
        for (i, t) in shot_times(duration, count).into_iter().enumerate() {
            let mut a = crate::video::vidframes::seek_args(&tools, &movie, t, 1);
            a.extend([
                "-an".into(),
                "-sn".into(),
                "-vf".into(),
                format!("{pre}scale={w}:-2:flags=bicubic,setsar=1,format=rgb24").into(),
                "-f".into(),
                "image2pipe".into(),
                "-c:v".into(),
                "mjpeg".into(),
                "-q:v".into(),
                "3".into(),
                "-".into(),
            ]);
            let o = run_tool_timeout(&tools, "ffmpeg", &a as &[OsString], Duration::from_secs(60))?;
            if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 8 {
                return Err(format!("ถอดภาพที่ {} ไม่ได้", i + 1));
            }
            frames.push(SheetFrame {
                t,
                data: format!(
                    "data:image/jpeg;base64,{}",
                    crate::audio::audiograph::b64(&o.stdout)
                ),
            });
        }
        Ok(SheetFrames { duration, frames })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เขียนภาพสรุปที่หน้าจอประกอบเสร็จ (data URL ของ PNG หรือ JPG) ลงโฟลเดอร์ภาพเฟรมของเรื่องนั้น · ไม่ทับไฟล์เดิม คืนที่อยู่ไฟล์
#[tauri::command]
pub async fn grab_sheet_save(
    app: AppHandle,
    movie: String,
    data: String,
    cols: u32,
    rows: u32,
) -> Result<String, String> {
    let fi = app
        .state::<SettingsStore>()
        .current
        .lock()
        .map_err(|_| "อ่านค่าตั้งไม่ได้")?
        .frame_img
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let movie = PathBuf::from(&movie);
        let (head, b64) = data.split_once(',').ok_or("ข้อมูลภาพผิดรูป")?;
        let ext = if head.contains("image/jpeg") {
            "jpg"
        } else if head.contains("image/png") {
            "png"
        } else {
            return Err("รับเฉพาะภาพ PNG หรือ JPG".to_string());
        };
        let bytes = crate::audio::audiograph::unb64(b64)?;
        // ไฟล์ที่ได้ต้องเปิดเป็นภาพได้จริง ไม่เขียนของเสียลงเครื่อง
        image::load_from_memory(&bytes).map_err(|e| format!("ภาพที่ประกอบมาเปิดไม่ได้ {e}"))?;
        let dir = super::calc::save_dir(&movie, fi.folder().as_deref());
        std::fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์เก็บภาพไม่ได้ {e}"))?;
        let stem = movie
            .file_stem()
            .map_or_else(|| "video".into(), |s| s.to_string_lossy().to_string());
        // เผื่อ ` ภาพสรุป 12x12 (999).png`
        let stem = crate::cover::rename::fit_stem(&dir, &stem, 26);
        for k in 1..1000 {
            let p = dir.join(sheet_name(&stem, cols, rows, ext, k));
            match write_new(&p, &bytes) {
                Ok(true) => return Ok(p.to_string_lossy().to_string()),
                Ok(false) => continue,
                Err(e) => return Err(e),
            }
        }
        Err("ชื่อไฟล์ภาพสรุปซ้ำมากเกินไป".into())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เขียนไฟล์ใหม่ · มีไฟล์ชื่อนี้แล้วได้ false ไม่ทับ
fn write_new(p: &Path, data: &[u8]) -> Result<bool, String> {
    use std::io::Write;
    let mut f = match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(p)
    {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => return Ok(false),
        Err(e) => return Err(format!("เขียนไฟล์ภาพไม่ได้ {e}")),
    };
    if let Err(e) = f.write_all(data).and_then(|_| f.sync_all()) {
        drop(f);
        let _ = std::fs::remove_file(p);
        return Err(format!("เขียนไฟล์ภาพไม่ได้ {e}"));
    }
    Ok(true)
}
