//! รูปปกที่พี่กันโหลดไว้เองในโฟลเดอร์ (BUGS ข้อ 411 พี่กันเคาะ "ด้วย")
//!
//! อ่านชื่อไฟล์รูปในโฟลเดอร์ที่ตั้งไว้ (ค่าตั้ง jav_cover_folders เช่นโฟลเดอร์ดาวน์โหลด) ด้วยตัวแกะรหัสเดิม
//! ชื่อแบบ FANZA อย่าง 13dsvr02036pl.jpg ก็แกะได้ · รหัสตรงกับปกที่ดึงมาเรื่องไหน ขึ้นเป็นตัวเลือก รูปที่โหลดไว้ ในการ์ดเรื่องนั้น
//! อ่านแค่ชื่อไฟล์ ลึกหนึ่งชั้น ไม่เปิดรูปทุกไฟล์ · เทียบลายนิ้วมือภาพเฉพาะรูปที่รหัสตรง

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::covers::read_all;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::{compare, open, Compare};
use crate::media::javcode::parse_code;

const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalCover {
    pub path: String,
    /// เทียบกับปกที่ระบบเลือกใช้อยู่ · ว่างถ้าเปิดรูปไม่ได้
    pub vs_chosen: Option<Compare>,
}

fn images_in(dir: &Path, depth: u8, out: &mut Vec<std::path::PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            if depth > 0 { images_in(&p, depth - 1, out); }
        } else if p.extension().and_then(|x| x.to_str()).is_some_and(|x| IMAGE_EXTS.iter().any(|i| i.eq_ignore_ascii_case(x))) {
            out.push(p);
        }
    }
}

/// รหัสเรื่องไปหารูปที่โหลดไว้ เฉพาะเรื่องที่มีปกในหน้าตรวจทาน
#[tauri::command]
pub async fn jav_local_covers(app: AppHandle) -> Result<BTreeMap<String, Vec<LocalCover>>, String> {
    let folders = app.state::<SettingsStore>().current.lock_or_recover().jav_cover_folders.clone();
    let recs = read_all(&app);
    tauri::async_runtime::spawn_blocking(move || {
        let mut files = Vec::new();
        for f in &folders { images_in(Path::new(f), 1, &mut files); }
        let mut out: BTreeMap<String, Vec<LocalCover>> = BTreeMap::new();
        for p in files {
            let Some(name) = p.file_name().and_then(|n| n.to_str()) else { continue };
            let code = parse_code(name).code;
            let Some(rec) = recs.get(&code) else { continue };
            let path = p.to_string_lossy().to_string();
            // รูปที่ระบบโหลดเองอยู่ในโฟลเดอร์ของโปรแกรม ไม่นับซ้ำ
            if rec.digital.as_deref() == Some(path.as_str()) || rec.dvd.as_deref() == Some(path.as_str()) { continue; }
            let chosen = if rec.chosen == "dvd" { rec.dvd.clone() } else { rec.digital.clone() };
            let vs_chosen = chosen.and_then(|c| Some(compare(&open(&c).ok()?, &open(&path).ok()?)));
            out.entry(code).or_default().push(LocalCover { path, vs_chosen });
        }
        Ok::<_, String>(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

