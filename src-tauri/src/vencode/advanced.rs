//! คำสั่งของหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1075) · คำสั่งเข้ารหัสเป็นชิ้น อ่านคำสั่งของคนอื่น ดึงค่าจากไฟล์ และลองการ์ดจอ
use std::path::Path;

use serde::Serialize;
use tauri::AppHandle;

use super::cmds::{blocking, planned_lines};
use super::gpu::{self, GpuState};
use super::parse::embedded::{self, Embedded};
use super::parse::{self, Parsed};
use super::pieces::Piece;
use super::source::{self, SourceInfo};
use super::spec::{EncodeJob, EncodeSpec};

/// แถวละหนึ่งรอบ ชิ้นในแถวต่อกันตรง ๆ ได้บรรทัดเดียวกับ venc_command
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct CommandParts {
    pub runs: Vec<Vec<Piece>>,
}

pub(super) fn parts(job: &EncodeJob, src: &SourceInfo) -> Result<CommandParts, String> {
    let lines = planned_lines(job, src)?;
    Ok(CommandParts {
        runs: lines.iter().map(|l| l.pieces("ffmpeg")).collect(),
    })
}

/// คำสั่งเดียวกับ venc_command ตัดเป็นชิ้นตามช่องบนจอ
#[tauri::command]
pub async fn venc_command_parts(app: AppHandle, job: EncodeJob) -> Result<CommandParts, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || {
        let src = source::read(&tools, Path::new(&job.src))?;
        parts(&job, &src)
    })
    .await
}

/// อ่านคำสั่งหรือค่าที่วาง เติมลงชุดที่เปิดอยู่
#[tauri::command]
pub async fn venc_parse(text: String, spec: EncodeSpec) -> Result<Parsed, String> {
    blocking(move || Ok(parse::parse(&text, spec))).await
}

/// ค่าที่ x264 กับ x265 ฝังไว้ในไฟล์
#[tauri::command]
pub async fn venc_embedded(app: AppHandle, path: String) -> Result<Embedded, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || embedded::of_file(&tools, Path::new(&path))).await
}

/// ตัวเข้ารหัสของการ์ดจอตัวไหนใช้กับเครื่องนี้ได้ · again ลองใหม่ ไม่ใช้ผลที่จำไว้
#[tauri::command]
pub async fn venc_gpu(app: AppHandle, again: bool) -> Result<Vec<GpuState>, String> {
    blocking(move || gpu::states(&app, again)).await
}
