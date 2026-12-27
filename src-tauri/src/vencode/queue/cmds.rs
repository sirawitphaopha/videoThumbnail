//! คำสั่งที่หน้าจอเรียกของคิว encode กับชุดที่ผู้ใช้บันทึกเอง (BUGS ข้อ 1069)
//! คิวเปลี่ยนส่งเหตุการณ์ venc-queue ทั้งก้อน · ความคืบหน้าทาง venc-progress · ทำจนหมดคิวส่ง venc-finished
//! ทุกคำสั่งทำในเธรดของงาน ไม่มีตัวไหนรอล็อกของคิวบนเธรดหน้าจอ · ล้มแล้วได้ QueueProblem เหมือนกันทุกคำสั่ง
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Deserialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State};

use super::edit::Change;
use super::intake::{AddFile, Recipe};
use super::real::Real;
use super::space::{self, Drive};
use super::{EncodeQueue, Queue, QueueProblem};
use crate::app::jobs::Jobs;
use crate::vencode::mine::{self, MyPreset};
use crate::vencode::power::{self, After};
use crate::vencode::spec::EncodeSpec;

type Answer<T> = Result<T, QueueProblem>;

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

/// เรียกครั้งเดียวตอนเปิดโปรแกรม หลังค่าตั้งพร้อมแล้ว · เรื่องที่ค้างกลับเป็นรอ ไม่เริ่มเอง
pub fn init(app: &AppHandle) -> Result<(), String> {
    let queue = Queue::open(&data_dir(app)?, Box::new(Real(app.clone())));
    app.manage(queue);
    Ok(())
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Answer<T> + Send + 'static,
) -> Answer<T> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| QueueProblem::from(e.to_string()))?
}

/// คำสั่งของคิว ทำในเธรดของงาน
async fn with_queue<T: Send + 'static>(
    queue: State<'_, Arc<Queue>>,
    work: impl FnOnce(&Arc<Queue>) -> Answer<T> + Send + 'static,
) -> Answer<T> {
    let queue = queue.inner().clone();
    blocking(move || work(&queue)).await
}

#[tauri::command]
pub async fn venc_queue(queue: State<'_, Arc<Queue>>) -> Answer<EncodeQueue> {
    with_queue(queue, |q| Ok(q.view())).await
}

/// อ่านไฟล์คิวที่เสียอีกครั้ง · fresh ยังอ่านไม่ได้ก็เก็บไฟล์เดิมไว้ชื่ออื่นแล้วเริ่มคิวใหม่
#[tauri::command]
pub async fn venc_queue_reopen(queue: State<'_, Arc<Queue>>, fresh: bool) -> Answer<()> {
    with_queue(queue, move |q| q.reopen(fresh)).await
}

/// คืนเลขของเรื่องที่เพิ่มจริง
#[tauri::command]
pub async fn venc_queue_add(
    queue: State<'_, Arc<Queue>>,
    files: Vec<AddFile>,
    spec: EncodeSpec,
    preset: String,
    preset_name: String,
) -> Answer<Vec<String>> {
    let recipe = Recipe {
        spec,
        preset,
        preset_name,
        out: String::new(),
    };
    with_queue(queue, move |q| q.add(files, &recipe)).await
}

/// ช่องที่ไม่ส่งคงเดิม · รับทั้งก้อนเอง เพราะพารามิเตอร์ของ Tauri แยกไม่ออกว่าไม่ส่งหรือส่ง null ซึ่งแปลว่าเลิกตัดขอบ
#[tauri::command]
pub async fn venc_queue_set(queue: State<'_, Arc<Queue>>, request: Request<'_>) -> Answer<()> {
    let InvokeBody::Json(body) = request.body() else {
        return Err(QueueProblem::from("คำสั่งแก้คิวไม่ถูกรูปแบบ".to_string()));
    };
    let read = |e: serde_json::Error| QueueProblem::from(format!("คำสั่งแก้คิวไม่ถูกรูปแบบ {e}"));
    let ids: Vec<String> = Vec::deserialize(&body["ids"]).map_err(read)?;
    let change = Change::deserialize(body).map_err(read)?;
    with_queue(queue, move |q| q.set(&ids, &change)).await
}

/// กฎภาษา รายการว่างคือเก็บหมด · คืนชื่อเรื่องที่ไม่มีเสียงภาษาที่เลือกเลย จึงเก็บเสียงแทร็กแรกไว้
#[tauri::command]
pub async fn venc_queue_langs(
    queue: State<'_, Arc<Queue>>,
    ids: Vec<String>,
    audio: Vec<String>,
    subs: Vec<String>,
) -> Answer<Vec<String>> {
    with_queue(queue, move |q| q.langs(&ids, &audio, &subs)).await
}

#[tauri::command]
pub async fn venc_queue_remove(queue: State<'_, Arc<Queue>>, ids: Vec<String>) -> Answer<()> {
    with_queue(queue, move |q| q.remove(&ids)).await
}

/// to คือตำแหน่งหลังย้าย นับจาก 0
#[tauri::command]
pub async fn venc_queue_move(queue: State<'_, Arc<Queue>>, id: String, to: usize) -> Answer<()> {
    with_queue(queue, move |q| q.move_to(&id, to)).await
}

#[tauri::command]
pub async fn venc_queue_retry(queue: State<'_, Arc<Queue>>, ids: Vec<String>) -> Answer<()> {
    with_queue(queue, move |q| q.retry(&ids)).await
}

#[tauri::command]
pub async fn venc_queue_clear_done(queue: State<'_, Arc<Queue>>) -> Answer<()> {
    with_queue(queue, |q| q.clear_done()).await
}

/// ไม่ส่ง ids คือทุกเรื่องที่รอ
#[tauri::command]
pub async fn venc_queue_start(
    queue: State<'_, Arc<Queue>>,
    ids: Option<Vec<String>>,
) -> Answer<()> {
    with_queue(queue, move |q| q.start(ids.as_deref())).await
}

#[tauri::command]
pub async fn venc_queue_pause(queue: State<'_, Arc<Queue>>, on: bool) -> Answer<()> {
    with_queue(queue, move |q| q.pause(on)).await
}

/// ไม่ส่ง id คือทั้งคิว
#[tauri::command]
pub async fn venc_queue_stop(queue: State<'_, Arc<Queue>>, id: Option<String>) -> Answer<()> {
    with_queue(queue, move |q| q.stop(id.as_deref())).await
}

/// ตั้งเวลาเริ่ม มิลลิวินาทีนับจาก 1970 ไม่ส่งคือยกเลิก
#[tauri::command]
pub async fn venc_queue_at(queue: State<'_, Arc<Queue>>, at: Option<i64>) -> Answer<()> {
    with_queue(queue, move |q| q.start_at(at)).await
}

/// จุดพักหลังเรื่องนี้
#[tauri::command]
pub async fn venc_queue_halt(queue: State<'_, Arc<Queue>>, id: String, on: bool) -> Answer<()> {
    with_queue(queue, move |q| q.set_halt(&id, on)).await
}

/// จดผลที่ค้างอยู่ลงไฟล์คิวอีกครั้ง
#[tauri::command]
pub async fn venc_queue_write(queue: State<'_, Arc<Queue>>) -> Answer<()> {
    with_queue(queue, |q| q.write_again()).await
}

/// อ่านเหตุที่เริ่มเองไม่ได้แล้ว
#[tauri::command]
pub async fn venc_queue_missed_seen(queue: State<'_, Arc<Queue>>) -> Answer<()> {
    with_queue(queue, |q| q.forget_missed()).await
}

#[tauri::command]
pub async fn venc_queue_after(queue: State<'_, Arc<Queue>>, kind: After) -> Answer<()> {
    with_queue(queue, move |q| q.set_after(kind)).await
}

/// ให้เครื่องหลับหรือปิดจริง หน้าจอนับถอยหลังให้ยกเลิกได้ก่อนเรียก · โปรแกรมยังมีงานอื่นทำอยู่ ไม่ทำ
#[tauri::command]
pub async fn venc_power(jobs: State<'_, Arc<Jobs>>, kind: After) -> Answer<()> {
    if kind != After::Nothing && jobs.count() > 0 {
        return Err(QueueProblem::new(
            "busy",
            "โปรแกรมยังทำงานอื่นอยู่ จึงยังไม่ปิดเครื่อง",
            vec!["รอให้งานที่ทำอยู่เสร็จก่อน".into()],
        ));
    }
    blocking(move || Ok(power::run(kind)?)).await
}

/// ส่งต้นฉบับลงถังขยะ ทำได้เฉพาะเรื่องที่แปลงเสร็จและไฟล์ใหม่ยังอยู่ครบ (trash.rs)
#[tauri::command]
pub async fn venc_trash_source(queue: State<'_, Arc<Queue>>, id: String) -> Answer<()> {
    with_queue(queue, move |q| q.trash_source(&id)).await
}

/// ไดรฟ์ที่วางไฟล์ใหม่ได้ ไว้ถามโฟลเดอร์ครั้งแรก
#[tauri::command]
pub async fn venc_drives(app: AppHandle) -> Answer<Vec<Drive>> {
    blocking(move || Ok(space::drives(&app))).await
}

/// ไฟล์ชุดที่ผู้ใช้บันทึก
pub fn presets_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("encode-presets.json"))
}

/// คำสั่งของชุดที่ผู้ใช้บันทึก
async fn with_mine<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Path) -> Result<T, String> + Send + 'static,
) -> Answer<T> {
    blocking(move || {
        let file = presets_file(&app)?;
        work(&file).map_err(|why| QueueProblem::new("preset", why, vec![]))
    })
    .await
}

#[tauri::command]
pub async fn venc_my_presets(app: AppHandle) -> Answer<Vec<MyPreset>> {
    with_mine(app, mine::all).await
}

/// ไม่ส่ง id คือชุดใหม่
#[tauri::command]
pub async fn venc_my_preset_save(
    app: AppHandle,
    id: Option<String>,
    name: String,
    spec: EncodeSpec,
) -> Answer<MyPreset> {
    with_mine(app, move |file| {
        mine::save(file, id.as_deref(), &name, spec)
    })
    .await
}

#[tauri::command]
pub async fn venc_my_preset_delete(app: AppHandle, id: String) -> Answer<()> {
    with_mine(app, move |file| mine::delete(file, &id)).await
}

#[tauri::command]
pub async fn venc_my_preset_export(app: AppHandle, id: String, path: PathBuf) -> Answer<()> {
    with_mine(app, move |file| mine::export(file, &id, &path)).await
}

#[tauri::command]
pub async fn venc_my_preset_import(app: AppHandle, path: PathBuf) -> Answer<MyPreset> {
    with_mine(app, move |file| mine::import(file, &path)).await
}
