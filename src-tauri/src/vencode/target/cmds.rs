//! คำสั่งหาเลขคุณภาพให้ได้คะแนนที่ตั้ง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3 · สัญญากับหน้าจอ src/lib/api/vencode.ts) · หยุดด้วย venc_stop เลขงานเดียวกัน
//! ผลทีละรอบส่งทาง crf-round ทั้งรายการทุกครั้ง ความคืบหน้าทาง venc-progress · เลขงานตรงกับเรื่องในคิว คิวจำผลไว้ให้ ไม่หาซ้ำตอนแปลง
use crate::app::finish::Trouble;
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::super::Ctx;
use super::super::cmds::start;
use super::super::queue::Queue;
use super::super::size::Estimate;
use super::super::spec::EncodeJob;
use super::{CrfFound, CrfRound, hunt};
use crate::app::finish::{ApplyProblem, fail};

#[derive(Clone, Serialize)]
struct Told<'a> {
    id: &'a str,
    rounds: &'a [CrfRound],
}

/// หาแล้วส่งผลทีละรอบให้หน้าจอ · ทั้งที่กดเองและในคิว
pub(crate) fn hunt_aloud(
    app: &AppHandle,
    id: &str,
    job: &EncodeJob,
    cx: &Ctx,
) -> Result<CrfFound, ApplyProblem> {
    hunt(job, cx, &|rounds| {
        let _ = app.emit("crf-round", Told { id, rounds });
    })
}

#[tauri::command]
pub async fn venc_find_crf(
    app: AppHandle,
    id: String,
    job: EncodeJob,
) -> Result<CrfFound, ApplyProblem> {
    if id.trim().is_empty() {
        return Err(fail(
            Trouble::Other,
            "หาค่าคุณภาพไม่ได้",
            vec!["ไม่มีเลขงาน จึงหยุดกลางทางไม่ได้".into()],
        ));
    }
    let (screen, own) = (app.clone(), id.clone());
    let work = move |job: &EncodeJob, cx: &Ctx| hunt_aloud(&screen, &own, job, cx);
    let found = start(app.clone(), id.clone(), job.clone(), work).await?;
    if let Some(queue) = app.try_state::<Arc<Queue>>() {
        queue.aimed(&id, &job, &found);
    }
    Ok(found)
}

/// ขนาดที่คาดของงานที่ตั้งคะแนน รู้ได้เมื่อรู้เลขแล้วเท่านั้น ยังไม่รู้หาให้ก่อน
pub(crate) async fn estimate(
    app: AppHandle,
    id: String,
    job: EncodeJob,
) -> Result<Estimate, ApplyProblem> {
    let queue = app.try_state::<Arc<Queue>>();
    let known = queue.and_then(|queue| queue.known_aim(&id, &job));
    let src = job.src.clone();
    let found = match known {
        Some(found) => found,
        None => venc_find_crf(app, id, job).await?,
    };
    found.estimate.clone().ok_or_else(|| found.cannot(&src))
}
