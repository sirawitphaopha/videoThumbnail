//! คำสั่งของห้องลองค่า (แผน encode ชั้น 4.2 · สัญญากับหน้าจอ src/lib/api/lab.ts) · ผลทีละช่องส่งทาง lab-cell ความคืบหน้าทาง venc-progress
//! ห้องเปิดได้ทีละห้อง ลองงานใหม่แล้วงานก่อนถูกหยุดและไฟล์ของมันถูกลบ · เลขงานเดียวกับที่วัดทั้งไฟล์ lab_stop หยุดได้ทั้งคู่
use crate::app::finish::Trouble;
use std::sync::atomic::Ordering;

use serde::Serialize;
use tauri::ipc::{CommandArg, CommandItem, InvokeError};
use tauri::{AppHandle, Emitter, Manager, Wry};

use super::super::Ctx;
use super::super::cmds::{aside, light, reporter, settings};
use super::super::slots::{Slot, Ticket};
use super::super::source;
use super::super::spec::{EncodeJob, EncodeSpec};
use super::home::Street;
use super::{LabAsk, LabCell, LabScene, LabVary, run, scenes, stumbled};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::compare::score::{Film, ScoreKind, Tool};
use crate::vencode::text::UNTOUCHED;

/// ช่องของงานที่มีได้ทีละงานทั้งโปรแกรม
const ROOM: &str = "#lab";
const SCENES: &str = "#lab-scenes";

fn other(why: impl Into<String>) -> ApplyProblem {
    fail(Trouble::Other, "ลองค่าไม่ได้", vec![why.into()])
}

/// เลขงานที่หน้าจอส่งมา พร้อมตัวโปรแกรม · lab_run รับเจ็ดช่องแล้ว แยกตัวโปรแกรมเป็นอีกช่องจะเกินที่ clippy ยอม
pub struct Caller {
    app: AppHandle,
    id: String,
}

impl<'de> CommandArg<'de, Wry> for Caller {
    fn from_command(command: CommandItem<'de, Wry>) -> Result<Self, InvokeError> {
        let app = command.message.webview_ref().app_handle().clone();
        let id = String::from_command(command)?;
        Ok(Self { app, id })
    }
}

/// ทำงานเลขนี้ บอกความคืบหน้าและหยุดได้ด้วย lab_stop
pub(crate) fn with_ctx<T>(
    app: &AppHandle,
    id: &str,
    work: impl FnOnce(&Ctx) -> Result<T, ApplyProblem>,
) -> Result<T, ApplyProblem> {
    let slot = Slot::take(id).ok_or_else(|| other("งานนี้กำลังทำอยู่ รอให้เสร็จหรือกดหยุดก่อน"))?;
    let emit = reporter(app, id);
    let stop = || slot.stop.load(Ordering::SeqCst);
    aside(app, &settings(app).priority, &stop, &emit, work)
}

fn street(app: &AppHandle) -> Result<Street, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(Street {
        films: local.join("tmp").join("lab"),
        pictures: local.join("previews").join("lab"),
    })
}

/// ลบของค้างจากครั้งก่อน เรียกครั้งเดียวตอนเปิดโปรแกรม
pub fn sweep(app: &AppHandle) {
    if let Ok(street) = street(app) {
        street.sweep();
    }
}

/// ฉากมืด เร็ว ไล่สี ของเรื่องนี้ · cut ช่วงที่ตัดไว้ วินาที
#[tauri::command]
pub async fn lab_scenes(
    app: AppHandle,
    path: String,
    cut: Option<[f64; 2]>,
) -> Result<Vec<LabScene>, ApplyProblem> {
    let turn = Ticket::new("", SCENES);
    light(move || {
        let slot = turn.take().ok_or_else(|| cancelled(UNTOUCHED, None))?;
        let stop = || slot.stop.load(Ordering::SeqCst);
        aside(&app, "normal", &stop, &|_| {}, |cx| {
            let bad = |why| fail(Trouble::BadSource, "อ่านไฟล์นี้ไม่ได้", vec![why]);
            let info = source::read(cx.tools, path.as_ref()).map_err(bad)?;
            let tool = Tool {
                dir: cx.tools,
                stop: cx.stop,
                hurry: true,
            };
            scenes::pick(&tool, &Film::new(info.into()), cut).map_err(stumbled)
        })
    })
    .await
}

#[derive(Clone, Serialize)]
struct Told<'a> {
    id: &'a str,
    cell: &'a LabCell,
}

/// ลองทุกระดับ · คืนเมื่อเสร็จครบ ระหว่างทำส่งทีละช่อง
#[tauri::command]
pub async fn lab_run(
    id: Caller,
    path: String,
    spec: EncodeSpec,
    vary: LabVary,
    scenes: Vec<LabScene>,
    scores: Vec<ScoreKind>,
    job: Option<EncodeJob>,
) -> Result<Vec<LabCell>, ApplyProblem> {
    let Caller { app, id } = id;
    let turn = Ticket::new("", ROOM);
    let ask = LabAsk {
        id,
        path,
        spec,
        vary,
        scenes,
        scores,
        job,
    };
    light(move || {
        with_ctx(&app, &ask.id, |cx| {
            // งานก่อนถูกสั่งหยุดและรอจนเลิก ไฟล์ของมันจึงลบได้
            let room = turn.take().ok_or_else(|| cancelled(UNTOUCHED, None))?;
            let home = street(&app).and_then(|s| s.open(&ask.id)).map_err(other)?;
            let stop = || (cx.stop)() || room.stop.load(Ordering::SeqCst);
            let tell = |cell: &LabCell| {
                let _ = app.emit("lab-cell", Told { id: &ask.id, cell });
            };
            run::run(&ask, &home, &Ctx { stop: &stop, ..*cx }, &tell)
        })
    })
    .await
}

/// หยุดงานเลขนี้ ไฟล์ลองที่เสร็จแล้วยังอยู่ · clear คือปิดห้อง รอจนหยุดแล้วลบไฟล์ลองกับภาพ · ไม่มีงานเลขนั้นไม่ใช่ข้อผิดพลาด
#[tauri::command]
pub async fn lab_stop(app: AppHandle, id: String, clear: Option<bool>) -> Result<(), String> {
    super::super::slots::stop(&id);
    if clear != Some(true) {
        return Ok(());
    }
    super::super::cmds::blocking(move || {
        // ถือเลขงานไว้ระหว่างลบ งานใหม่เลขเดียวกันจะได้ไม่เริ่มเขียนตอนกำลังลบ
        let _held = Slot::take_over(&id);
        street(&app)?.clear(&id);
        Ok(())
    })
    .await
}
