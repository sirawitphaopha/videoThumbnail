//! เรียนวิธีครอปจากโฟลเดอร์รูปปกที่พี่กันมี เทียบตำแหน่งที่ระบบเดากับปกเล็ก (BUGS ข้อ 382)
//! แยกจาก covers.rs ตอนเพิ่มตัวเลือกปกจากทุกเว็บแล้วไฟล์เกิน 450 บรรทัด (BUGS ข้อ 476.1) ย้ายมาทั้งก้อน เนื้อเดิมไม่แก้
use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::autocrop::guess;
use super::covers::dir_of;
use super::covers_url::fetch_image;
use super::jacket::see;
use super::prefix;
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::open;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CropEval {
    pub file: String,
    pub code: String,
    /// คำตอบที่ถูกจากการเทียบปกเล็กของ FANZA (None เมื่อโหลดปกเล็กไม่ได้หรือเทียบไม่ผ่าน)
    pub truth_x: Option<f32>,
    pub truth_w: Option<f32>,
    /// ตัวครอปเดาเองโดยไม่มีปกเล็ก
    pub guess_x: f32,
    pub guess_method: String,
    pub guess_confident: bool,
}

/// วัดความแม่นของตัวครอปกับโฟลเดอร์รูปปก FANZA (ชื่อ pl) · โหลดปกเล็ก (ps) ของแต่ละกล่องมาเทียบหาตำแหน่งที่ถูก
/// แล้วคืนผลคู่กับที่ตัวครอปเดาเองโดยไม่มีปกเล็ก · ไม่จดลงที่จำตามค่าย (คอมเมนต์เดิมไม่ตรงพฤติกรรม · Gemini ชี้ BUGS ข้อ 545)
/// ชื่อไฟล์ปกเต็มกล่องของ FANZA · .jpg หรือ .jpeg และคำแรกของชื่อ (ก่อนวรรคหรือวงเล็บ) ลงท้ายด้วย pl
/// เดิมเช็กแค่มีตัว pl ตรงไหนก็ได้ sample.jpg display.jpg หลุดเข้ามาแล้วโดนถาม DMM ฟรี (Gemini ชี้ BUGS ข้อ 545)
pub(crate) fn is_pl_cover(name: &str) -> bool {
    let l = name.to_ascii_lowercase();
    let Some(stem) = l.strip_suffix(".jpg").or_else(|| l.strip_suffix(".jpeg")) else {
        return false;
    };
    stem.split([' ', '('])
        .next()
        .is_some_and(|tok| tok.len() > 2 && tok.ends_with("pl"))
}

#[tauri::command]
pub async fn jav_crop_learn_folder(
    app: AppHandle,
    folder: String,
) -> Result<Vec<CropEval>, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    tauri::async_runtime::spawn_blocking(move || {
        let tmp = dir_of(&app)?.join("eval");
        fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
        let mut names: Vec<String> = fs::read_dir(&folder)
            .map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้ {e}"))?
            .flatten()
            .filter(|e| e.path().is_file())
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| is_pl_cover(n))
            .collect();
        names.sort();
        let mut out = vec![];
        for name in names {
            // รหัสต้องเป็นตัวอักษร ตัวเลข ขีดล่าง ก่อนต่อเข้าลิงก์และชื่อไฟล์
            let Some(cid) = prefix::cid_of_cover_name(&name).filter(|c| {
                !c.is_empty() && c.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
            }) else {
                continue;
            };
            let code = crate::media::javcode::parse_code(&name).code;
            let Ok(full) = open(&Path::new(&folder).join(&name).to_string_lossy()) else {
                continue;
            };
            let g = guess(&see(&full, None), &[], None);
            let mut truth = None;
            if online {
                let p = tmp.join(format!("{cid}ps.jpg"));
                let url = format!("https://pics.dmm.co.jp/mono/movie/adult/{cid}/{cid}ps.jpg");
                // แคชต้องไม่ว่างและเปิดได้ ไม่งั้นลบแล้วโหลดใหม่ (Gemini ชี้ BUGS ข้อ 545) · fetch_image เว้นระยะผ่านคิว pics ข้างในอยู่แล้ว ไม่ครอบซ้ำ
                let cached =
                    p.metadata().is_ok_and(|m| m.len() > 0) && open(&p.to_string_lossy()).is_ok();
                if !cached {
                    let _ = fs::remove_file(&p);
                }
                if (cached
                    || fetch_image(&url, &p, &proxy, false)
                        .ok()
                        .flatten()
                        .is_some())
                    && let Ok(ps) = open(&p.to_string_lossy())
                {
                    // ตำแหน่งที่ปกเล็กชี้ เก็บไว้เทียบ ไม่จดเป็นที่จำของค่าย (ปกเล็กเลยเข้าไปในสัน BUGS ข้อ 382)
                    if let Some((x, w, err)) = crate::media::imghash::find_horizontal(&full, &ps)
                        && err < 22.0
                    {
                        truth = Some((x, w));
                    }
                }
            }
            out.push(CropEval {
                file: name,
                code,
                truth_x: truth.map(|t| t.0),
                truth_w: truth.map(|t| t.1),
                guess_x: g.x,
                guess_method: g.method,
                guess_confident: g.confident,
            });
        }
        let n_truth = out.iter().filter(|r| r.truth_x.is_some()).count();
        actlog::note(
            "เรียนวิธีครอปจากโฟลเดอร์",
            &format!("{folder} · รูป {} · เทียบปกเล็กได้ {n_truth}", out.len()),
        );
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::is_pl_cover;

    /// ข้อ 545 ชื่อปกเต็มกล่องต้องลงท้าย pl จริง
    #[test]
    fn pl_cover_names() {
        assert!(is_pl_cover("1start00608pl.jpg"));
        assert!(is_pl_cover("mida882pl (1).jpg"));
        assert!(is_pl_cover("ABF387PL.JPEG"));
        assert!(!is_pl_cover("sample.jpg"));
        assert!(!is_pl_cover("display.jpg"));
        assert!(!is_pl_cover("1start00608ps.jpg"));
        assert!(!is_pl_cover("1start00608pl.png"));
    }
}
