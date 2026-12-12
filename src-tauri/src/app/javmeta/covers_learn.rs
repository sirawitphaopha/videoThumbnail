//! เรียนวิธีครอปจากโฟลเดอร์รูปปกที่พี่กันมี เทียบตำแหน่งที่ระบบเดากับปกเล็ก (BUGS ข้อ 382)
//! แยกจาก covers.rs ตอนเพิ่มตัวเลือกปกจากทุกเว็บแล้วไฟล์เกิน 450 บรรทัด (BUGS ข้อ 476.1) ย้ายมาทั้งก้อน เนื้อเดิมไม่แก้
use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::autocrop::guess;
use super::covers::dir_of;
use super::covers_url::fetch_image;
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

/// เรียนวิธีครอปจากโฟลเดอร์รูปปก FANZA (ชื่อ pl) · โหลดปกเล็กของกล่องดีวีดีมาเทียบเป็นคำตอบที่ถูก จดลงที่จำตามค่าย
/// และคืนผลที่ตัวครอปเดาเองโดยไม่มีปกเล็ก ไว้วัดว่าเดาถูกแค่ไหน (BUGS ข้อ 370.10 370.13 377 · พี่กันจะโหลดรูปปกจากทุกค่ายมาให้เรียน)
#[tauri::command]
pub async fn jav_crop_learn_folder(app: AppHandle, folder: String) -> Result<Vec<CropEval>, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    tauri::async_runtime::spawn_blocking(move || {
        let tmp = dir_of(&app)?.join("eval");
        fs::create_dir_all(&tmp).map_err(|e| e.to_string())?;
        let mut names: Vec<String> = fs::read_dir(&folder).map_err(|e| format!("เปิดโฟลเดอร์ไม่ได้ {e}"))?
            .flatten().map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| { let l = n.to_ascii_lowercase(); l.ends_with(".jpg") && l.contains("pl") }).collect();
        names.sort();
        let mut out = vec![];
        for name in names {
            let Some(cid) = prefix::cid_of_cover_name(&name) else { continue };
            let code = crate::media::javcode::parse_code(&name).code;
            let Ok(full) = open(&Path::new(&folder).join(&name).to_string_lossy()) else { continue };
            let g = guess(&full, None, None, &|| if online { super::face::center_of(&app, &full, &proxy) } else { None });
            let mut truth = None;
            if online {
                let p = tmp.join(format!("{cid}ps.jpg"));
                let url = format!("https://pics.dmm.co.jp/mono/movie/adult/{cid}/{cid}ps.jpg");
                if (p.is_file() || fetch_image(&url, &p, &proxy, false).ok().flatten().is_some())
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
            out.push(CropEval { file: name, code, truth_x: truth.map(|t| t.0), truth_w: truth.map(|t| t.1), guess_x: g.x, guess_method: g.method, guess_confident: g.confident });
        }
        let n_truth = out.iter().filter(|r| r.truth_x.is_some()).count();
        actlog::note("เรียนวิธีครอปจากโฟลเดอร์", &format!("{folder} · รูป {} · เทียบปกเล็กได้ {n_truth}", out.len()));
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}
