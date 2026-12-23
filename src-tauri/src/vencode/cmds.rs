//! คำสั่งที่หน้าจอเรียกของระบบ encode (BUGS ข้อ 1068) · ความคืบหน้าส่งทางเหตุการณ์ venc-progress พร้อมเลขงาน
//! ทุกคำสั่งที่อ่านหรือเขียนไฟล์ทำในเธรดของงาน หน้าจอไม่ค้าง · รันพร้อมกันได้หลายงาน แต่ละงานหยุดแยกกันได้
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::args::VideoJob;
use super::codecs::{self, CodecTable};
use super::presets::{self, Preset};
use super::size::Estimate;
use super::source::{self, SourceInfo};
use super::spec::{EncodeJob, EncodeResult, Problem};
use super::{Ctx, Step, command_text, problems, size};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::lock::LockExt;

/// งานที่กำลังทำ เลขงานกับธงหยุด
static RUNNING: LazyLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = LazyLock::new(Mutex::default);

/// จองเลขงานไว้ตลอดงาน คืนเองแม้งานล้มกลางทาง
struct Slot {
    id: String,
    stop: Arc<AtomicBool>,
}

impl Slot {
    fn take(id: &str) -> Option<Self> {
        let mut all = RUNNING.lock_or_recover();
        if all.contains_key(id) {
            return None;
        }
        let stop = Arc::new(AtomicBool::new(false));
        all.insert(id.into(), stop.clone());
        Some(Self {
            id: id.into(),
            stop,
        })
    }
}

impl Drop for Slot {
    fn drop(&mut self) {
        RUNNING.lock_or_recover().remove(&self.id);
    }
}

#[derive(Serialize, Clone)]
struct Progress<'a> {
    id: &'a str,
    step: Step,
}

/// ที่อยู่ที่ทุกงานใช้
struct Places {
    tools: PathBuf,
    work: PathBuf,
    user_encoders: PathBuf,
}

impl Places {
    fn of(app: &AppHandle) -> Result<Self, String> {
        let work = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("tmp");
        std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
        Ok(Self {
            tools: crate::app::tools::tools_dir(app)?,
            work,
            user_encoders: crate::audio::encode::user_dir(app).unwrap_or_default(),
        })
    }
}

fn settings(app: &AppHandle) -> super::EncodeSet {
    app.state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .encode
        .clone()
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}

/// อ่านไฟล์ต้นทาง
#[tauri::command]
pub async fn venc_source(app: AppHandle, path: String) -> Result<SourceInfo, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || source::read(&tools, Path::new(&path))).await
}

/// ตารางตัวเข้ารหัสกับกล่องไฟล์
#[tauri::command]
pub fn venc_codecs() -> CodecTable {
    codecs::table()
}

#[tauri::command]
pub fn venc_presets() -> Result<Vec<Preset>, String> {
    presets::all()
}

/// ค่าที่ใช้ด้วยกันไม่ได้ กับเรื่องที่ควรรู้ก่อนเริ่ม
#[tauri::command]
pub async fn venc_check(app: AppHandle, job: EncodeJob) -> Result<Vec<Problem>, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || {
        let src = source::read(&tools, Path::new(&job.src))?;
        Ok(problems::problems(&job, &src))
    })
    .await
}

/// คำสั่งเข้ารหัสภาพแบบคัดลอกไปรันเองได้ บรรทัดละรอบ
#[tauri::command]
pub async fn venc_command(app: AppHandle, job: EncodeJob) -> Result<String, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    blocking(move || {
        let src = source::read(&tools, Path::new(&job.src))?;
        preview(&job, &src)
    })
    .await
}

/// บิตเรตของโหมดตั้งขนาดเป็นค่าที่คาด งานจริงคิดใหม่จากขนาดเสียงที่แปลงแล้ว
pub(super) fn preview(job: &EncodeJob, src: &SourceInfo) -> Result<String, String> {
    let v = VideoJob::new(job, src)?;
    let t = super::tracks::resolve(job, src, v.container);
    let kbps = size::planned_kbps(job, src, &t)?;
    let out = format!("partial-video.{}", v.stage_box().0);
    Ok(v.plan()
        .into_iter()
        .map(|p| command_text("ffmpeg", &v.args(p, kbps, &out)))
        .collect::<Vec<_>>()
        .join("\n"))
}

/// ลองเข้ารหัสสี่ช่วงแล้วคาดขนาดกับเวลา · หยุดได้ด้วย venc_stop เลขงานเดียวกัน
#[tauri::command]
pub async fn venc_estimate(
    app: AppHandle,
    id: String,
    job: EncodeJob,
) -> Result<Estimate, ApplyProblem> {
    start(app, id, job, size::estimate).await
}

/// แปลงหนึ่งเรื่องจนเสร็จและตรวจผ่าน · ไม่ได้บอกโฟลเดอร์ใช้โฟลเดอร์ในค่าตั้ง
#[tauri::command]
pub async fn venc_run(
    app: AppHandle,
    id: String,
    job: EncodeJob,
) -> Result<EncodeResult, ApplyProblem> {
    start(app, id, job, super::run::encode).await
}

#[tauri::command]
pub fn venc_stop(id: &str) {
    if let Some(stop) = RUNNING.lock_or_recover().get(id) {
        stop.store(true, Ordering::SeqCst);
    }
}

async fn start<T: Send + 'static>(
    app: AppHandle,
    id: String,
    mut job: EncodeJob,
    work: fn(&EncodeJob, &Ctx) -> Result<T, ApplyProblem>,
) -> Result<T, ApplyProblem> {
    let failed = |e: String| fail("other", "เข้ารหัสไม่สำเร็จ", vec![e]);
    tauri::async_runtime::spawn_blocking(move || {
        let Some(slot) = Slot::take(&id) else {
            return Err(failed("งานนี้กำลังทำอยู่".into()));
        };
        let jobs = app.state::<Arc<crate::app::jobs::Jobs>>().inner().clone();
        let _open = jobs.start();
        let set = settings(&app);
        if job.out_dir.trim().is_empty() {
            job.out_dir.clone_from(&set.dir);
        }
        let at = Places::of(&app).map_err(failed)?;
        let stop = || slot.stop.load(Ordering::SeqCst) || jobs.cancelled();
        let emit = |step: Step| {
            let _ = app.emit("venc-progress", Progress { id: &slot.id, step });
        };
        work(
            &job,
            &Ctx {
                tools: &at.tools,
                work: &at.work,
                user_encoders: &at.user_encoders,
                priority: &set.priority,
                stop: &stop,
                emit: &emit,
            },
        )
    })
    .await
    .map_err(|e| failed(e.to_string()))?
}
