//! คำสั่งของหน้าจอเรื่องแบ่งท่อน (BUGS ข้อ 1164) · เริ่มกับทำต่อใช้คำสั่งของคิวตัวเดิม
use std::sync::Arc;

use tauri::{AppHandle, State};

use super::able::{self, Known, SegmentAnswer};
use crate::app::tools::tools_dir;
use crate::vencode::cmds::{blocking, seen, settings};
use crate::vencode::queue::{Queue, QueueProblem};
use crate::vencode::spec::EncodeJob;

/// งานนี้แบ่งท่อนได้ไหม และกดเริ่มตอนนี้จะแบ่งไหม
#[tauri::command]
pub async fn venc_segments(
    app: AppHandle,
    queue: State<'_, Arc<Queue>>,
    job: EncodeJob,
) -> Result<SegmentAnswer, String> {
    let (tools, jobs) = (tools_dir(&app)?, settings(&app).jobs);
    let queue = queue.inner().clone();
    blocking(move || {
        let src = seen(&tools, &job.src)?;
        let known: Known = queue.known_of(&job);
        Ok(able::answer(&job, &src, known, jobs))
    })
    .await
}

/// ลบท่อนที่เก็บไว้ทำต่อของเรื่องนี้เพื่อเอาที่คืน
#[tauri::command]
pub async fn venc_segments_drop(
    queue: State<'_, Arc<Queue>>,
    id: String,
) -> Result<(), QueueProblem> {
    let queue = queue.inner().clone();
    tauri::async_runtime::spawn_blocking(move || queue.forget_segments(&id))
        .await
        .map_err(|e| QueueProblem::from(e.to_string()))?
}
