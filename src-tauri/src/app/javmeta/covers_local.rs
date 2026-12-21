//! เตรียมปกจากรูปที่โหลดไว้ในเครื่อง ไม่ออกเน็ต (BUGS ข้อ 953.1 พี่กัน "รูปเราโหลดมาหมดเเล้วนี่" · "แล้วไปครอปภาพมา สั่งเเล้ว")
//! ใช้กับคลังที่ดึงข้อมูลกับรูปปกเก็บไว้แล้ว เช่นคลังทดสอบ (scripts/import-test-library.mjs) · ขั้นเลือกใบ เทียบแบบ และครอป
//! เหมือนคำสั่ง jav_cover_prepare ทุกอย่าง ต่างแค่ได้รูปด้วยการคัดลอกไฟล์แทนการโหลด ลิงก์ที่ไม่มีไฟล์ในเครื่องข้ามไป
use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;

use tauri::AppHandle;

use super::CoverSrc;
use super::covers::CoverRec;
use super::covers_prepare::{Got, prepare};

/// ลิงก์ปกไปไฟล์ในเครื่อง · ไม่มีรูปสักใบตอบข้อผิดพลาด ไม่บันทึกรายการว่าง
#[tauri::command]
pub async fn jav_cover_prepare_local(
    app: AppHandle,
    movie_id: String,
    code: String,
    cover_url: String,
    covers: Option<Vec<CoverSrc>>,
    local: BTreeMap<String, String>,
) -> Result<CoverRec, String> {
    let local: HashMap<String, PathBuf> = local
        .into_iter()
        .map(|(url, path)| (url, PathBuf::from(path)))
        .collect();
    if local.is_empty() {
        return Err(format!("ไม่มีรูปในเครื่องของ {code}"));
    }
    let got = Got {
        cover_url,
        covers: covers.unwrap_or_default(),
        asked: vec![],
        web_ms: 0,
        local: Some(local),
    };
    tauri::async_runtime::spawn_blocking(move || prepare(&app, &movie_id, &code, got, ""))
        .await
        .map_err(|e| e.to_string())?
}
