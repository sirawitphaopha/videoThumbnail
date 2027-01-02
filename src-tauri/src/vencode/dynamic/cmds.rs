//! คำสั่งที่หน้าจอเรียก (BUGS ข้อ 1169)
use crate::app::finish::Trouble;
use std::path::Path;

use tauri::AppHandle;

use super::light::{self, Light};
use super::plan::{self, Row};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::args::VideoJob;
use crate::vencode::cmds::{blocking, start};
use crate::vencode::source;
use crate::vencode::spec::EncodeJob;

/// ข้อมูลความสว่างรายฉากของต้นฉบับจะเป็นยังไงในไฟล์ใหม่ แบบละแถว · ไม่มีเลยได้รายการว่าง
#[tauri::command]
pub async fn venc_dynamic(app: AppHandle, job: EncodeJob) -> Result<Vec<Row>, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || {
        let src = source::read(&tools, Path::new(&job.src))?;
        Ok(plan::rows(&VideoJob::new(&job, &src)?))
    })
    .await
}

/// กราฟความสว่างของหนังที่จดไว้ในไฟล์ อ่านทั้งเรื่อง · id เลขงานของความคืบหน้ากับ venc_stop
#[tauri::command]
pub async fn venc_light(app: AppHandle, id: String, path: String) -> Result<Light, ApplyProblem> {
    let job = EncodeJob {
        src: path,
        ..EncodeJob::default()
    };
    start(app, id, job, |job, cx| {
        let src = source::read(cx.tools, Path::new(&job.src))
            .map_err(|e| fail(Trouble::BadSource, "อ่านไฟล์นี้ไม่ได้", vec![e]))?;
        light::read(&src, cx)
    })
    .await
}
