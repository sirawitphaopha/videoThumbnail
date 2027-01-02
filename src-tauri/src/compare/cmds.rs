//! คำสั่งของหน้าเทียบเฟรม (แผน encode ชั้น 4.1 · สัญญากับหน้าจอ src/lib/api/compare.ts)
//! ทุกคำสั่งทำในเธรดของงาน · ข้อผิดพลาดเป็นข้อความไทย ยกเว้นคำขอที่ถูกคำขอใหม่แทนได้ก้อน kind cancelled หน้าจอไม่ขึ้นว่าผิดพลาด
//! 🔴 ไม่มีคำสั่งไหนเขียนไฟล์หนัง
use crate::app::finish::Trouble;
use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::desk::Desk;
use super::film::Film;
use super::known::Origins;
use super::link::Match;
use super::open::{Around, Opened, open};
use super::pick::{Pick, Want};
use super::score::cmds::{Ask, score};
use super::score::{ScoreKind, ScoreRun};
use super::shots::ROOM;
use super::store::Store;
use super::tool::Miss;
use super::{CompareSet, CompareShot, key};
use crate::app::actlog;
use crate::app::finish::{ApplyProblem, fail};
use crate::app::jobs::Jobs;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::tools::tools_dir;
use crate::vencode::slots::Ticket;
use crate::video::vidframes::vid_table;

/// ชื่อช่องของคำสั่งที่คำสั่งใหม่แทนตัวเก่า
const LINK: &str = "#cmp-link";
const PICK: &str = "#cmp-pick";

#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum Fault {
    Replaced(ApplyProblem),
    Why(String),
}

impl From<Miss> for Fault {
    fn from(miss: Miss) -> Self {
        match miss {
            Miss::Stopped => Self::Replaced(fail(Trouble::Cancelled, "หยุดแล้ว", vec![])),
            Miss::Broken(why) => Self::Why(why),
        }
    }
}

impl From<String> for Fault {
    fn from(why: String) -> Self {
        Self::Why(why)
    }
}

/// ตัวเลขที่หน้าจอส่งมา · JSON ไม่มีค่าที่ไม่ใช่ตัวเลข มาถึงเป็น null
type Num = Option<f64>;

fn desk(app: &AppHandle) -> Result<Arc<Desk>, String> {
    if let Some(desk) = app.try_state::<Arc<Desk>>() {
        return Ok(desk.inner().clone());
    }
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    // previews เปิดผ่านหน้าจอได้ และถูกกวาดตอนเปิดโปรแกรมทุกครั้ง (app/boot.rs)
    let pictures = local.join("previews").join("compare");
    let book = data.join("compares.json");
    // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
    app.manage(Arc::new(Desk::new(tools_dir(app)?, pictures, book, ROOM)));
    Ok(app.state::<Arc<Desk>>().inner().clone())
}

/// ไฟล์เปลี่ยนชื่อ ย้าย หรือถูกแก้จากในโปรแกรม (app/moved.rs)
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    // ยังไม่เคยเปิดหน้าเทียบ ไม่ต้องตั้งโต๊ะทั้งชุด แก้แค่สมุด
    let done = match app.try_state::<Arc<Desk>>() {
        Some(desk) => desk.followed(pairs),
        None => app
            .path()
            .app_data_dir()
            .map_err(|e| e.to_string())
            .and_then(|data| Store::new(data.join("compares.json")).followed(pairs)),
    };
    if let Err(why) = done {
        actlog::note("จดที่อยู่ใหม่ของชุดเทียบไม่ได้", &why);
    }
}

async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Arc<Desk>) -> Result<T, Fault> + Send + 'static,
) -> Result<T, Fault> {
    tauri::async_runtime::spawn_blocking(move || work(&app, &desk(&app)?))
        .await
        .map_err(|e| Fault::Why(e.to_string()))?
}

fn closing(app: &AppHandle) -> bool {
    app.state::<Arc<Jobs>>().cancelled()
}

/// ทำทีละงานต่อช่อง คำสั่งใหม่แทนคำสั่งเก่า
fn alone<T>(
    app: &AppHandle,
    turn: &Ticket,
    work: impl FnOnce(super::tool::Stop) -> Result<T, Miss>,
) -> Result<T, Fault> {
    let slot = turn.take().ok_or(Miss::Stopped)?;
    Ok(work(&|| slot.stop.load(Ordering::SeqCst) || closing(app))?)
}

#[tauri::command]
pub async fn cmp_open(app: AppHandle, paths: Vec<String>) -> Result<Opened, Fault> {
    blocking(app, move |app, desk| {
        let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let library = app.state::<Arc<LibraryStore>>();
        let ids: HashMap<String, String> = {
            let movies = library.movies.lock_peek();
            let pairs = movies.iter().map(|m| (key(&m.path), m.id.clone()));
            pairs.collect()
        };
        let opened = open(
            &paths,
            &Around {
                tools: &desk.tools,
                read: &|path| desk.film(path),
                line: &|file, spec| crate::vencode::shelf::line_of(&desk.tools, file, spec),
                ids: &ids,
                origins: &Origins::read(&data.join("encodes.json"), &data.join("scenes.json")),
                links: &desk.store,
            },
        );
        let hdr = opened.files.iter().filter(|f| !f.facts.hdr.is_empty());
        let hdr: Vec<String> = hdr.map(|f| f.path.clone()).collect();
        let (app, desk) = (app.clone(), desk.clone());
        std::thread::spawn(move || desk.warm(&hdr, &|| closing(&app)));
        Ok(opened)
    })
    .await
}

/// likes วินาทีของเฟรมที่กดหัวใจ
#[tauri::command]
pub async fn cmp_pick(
    app: AppHandle,
    base: String,
    dark: usize,
    bright: usize,
    fast: usize,
    likes: Vec<Num>,
) -> Result<Vec<Pick>, Fault> {
    let turn = Ticket::new("", PICK);
    blocking(app, move |app, desk| {
        let likes: Vec<f64> = likes.into_iter().flatten().collect();
        let want = Want {
            dark,
            bright,
            fast,
            likes: &likes,
        };
        alone(app, &turn, |stop| desk.pick(&base, &want, stop))
    })
    .await
}

#[tauri::command]
pub async fn cmp_match(
    app: AppHandle,
    base: String,
    path: String,
    at: Num,
) -> Result<Match, Fault> {
    let turn = Ticket::new(&path, LINK);
    blocking(app, move |app, desk| {
        let at = at.unwrap_or(0.0);
        alone(app, &turn, |stop| desk.link(&base, &path, at, stop))
    })
    .await
}

/// เฟรมถัดไปของไฟล์นี้ทำรอไว้เบื้องหลังหลังตอบแล้ว
#[tauri::command]
pub async fn cmp_frame(
    app: AppHandle,
    set: CompareSet,
    at: Num,
    path: String,
) -> Result<CompareShot, Fault> {
    let turn = desk(&app)?.turn();
    blocking(app, move |app, desk| {
        let at = at.ok_or_else(|| "เวลาที่ขอไม่ถูกต้อง".to_string())?;
        let shot = desk.shot(&set, (at, &path, turn), &|| closing(app))?;
        let (app, desk) = (app.clone(), desk.clone());
        std::thread::spawn(move || {
            desk.ahead(&set, at, &path, &|| closing(&app));
        });
        Ok(shot)
    })
    .await
}

/// เลขเฟรมของภาพที่ cmp_frame ไม่ได้บอก ภาพขึ้นจอก่อนแล้วเลขตามมา · pts เวลาในไฟล์หนัง
/// หน้าแก้ซับเปลี่ยนหนังระหว่างนี้ การอ่านตารางถูกหยุดไปด้วย ตอบว่าหยุดแล้ว หน้าจอขอใหม่เอง (BUGS ข้อ 1534)
#[tauri::command]
pub async fn cmp_number(app: AppHandle, path: String, pts: Num) -> Result<u64, Fault> {
    /// ถามหลายเฟรมของไฟล์เดียวกันพร้อมกัน ให้คนแรกอ่านตาราง ที่เหลือใช้ตารางนั้น ไม่อ่านไฟล์ซ้อนกัน
    static READING: Mutex<()> = Mutex::new(());
    blocking(app, move |app, desk| {
        let at = pts.ok_or_else(|| "เวลาที่ขอไม่ถูกต้อง".to_string())?;
        let film = desk.film(&path)?;
        let _one = READING.lock_or_recover();
        counted(app, &film, at)
    })
    .await
}

/// เลขเฟรมจากตารางเฟรมของทั้งไฟล์ อ่านครั้งแรกครั้งเดียวแล้วเก็บไว้ใช้ร่วมกับหน้าแก้ซับ (video/vidframes)
fn counted(app: &AppHandle, film: &Film, at: f64) -> Result<u64, Fault> {
    let table = vid_table(app.clone(), film.info.path.clone());
    let table = tauri::async_runtime::block_on(table).map_err(table_lost)?;
    let ms = ((at + table.start) * 1000.0).round() as i64 - table.base;
    let shown = table.times.partition_point(|t| i64::from(*t) <= ms + 1);
    Ok(shown.saturating_sub(1) as u64)
}

/// vid_table บอกว่าถูกหยุดด้วยคำนี้
fn table_lost(why: String) -> Fault {
    if why == "stopped" {
        Miss::Stopped.into()
    } else {
        Fault::Why(why)
    }
}

/// a กับ b คือช่อง file ของสองภาพจาก cmp_frame
#[tauri::command]
pub async fn cmp_diff(app: AppHandle, a: String, b: String, gain: Num) -> Result<String, Fault> {
    blocking(app, move |_, desk| {
        Ok(desk.diff(&a, &b, gain.unwrap_or(0.0))?)
    })
    .await
}

/// วัดทั้งไฟล์ b เทียบกับต้นฉบับ a · id เลขงานของความคืบหน้ากับ lab_stop · offset ไม่ส่งคือใช้ที่โปรแกรมรู้เอง
#[tauri::command]
pub async fn cmp_score(
    app: AppHandle,
    a: String,
    b: String,
    kind: ScoreKind,
    id: Option<String>,
    offset: Num,
) -> Result<ScoreRun, Fault> {
    let ask = Ask {
        a,
        b,
        kind,
        id,
        offset,
    };
    score(app, ask).await
}

/// จำระยะที่ผู้ใช้เลื่อนเอง เปิดคู่เดิมครั้งหน้าไม่ต้องหาใหม่
#[tauri::command]
pub async fn cmp_keep(
    app: AppHandle,
    base: String,
    path: String,
    offset: Num,
) -> Result<(), Fault> {
    blocking(app, move |_, desk| {
        let offset = offset.ok_or_else(|| "ระยะที่จะจำไม่ถูกต้อง".to_string())?;
        Ok(desk.keep(&base, &path, offset)?)
    })
    .await
}

#[derive(Serialize)]
pub struct Sets {
    items: Vec<CompareSet>,
    /// อ่าน compares.json ไม่ได้เพราะอะไร
    broken: Option<String>,
}

#[tauri::command]
pub async fn cmp_sets(app: AppHandle) -> Result<Sets, Fault> {
    blocking(app, move |_, desk| {
        Ok(match desk.store.sets() {
            Ok(items) => Sets {
                items,
                broken: None,
            },
            Err(why) => Sets {
                items: vec![],
                broken: Some(why),
            },
        })
    })
    .await
}

#[tauri::command]
pub async fn cmp_set_save(app: AppHandle, set: CompareSet) -> Result<CompareSet, Fault> {
    blocking(app, move |_, desk| {
        Ok(desk.store.save(set, crate::grab::now_ms())?)
    })
    .await
}

#[tauri::command]
pub async fn cmp_set_remove(app: AppHandle, id: String) -> Result<Option<CompareSet>, Fault> {
    blocking(app, move |_, desk| Ok(desk.store.remove(&id)?)).await
}

#[cfg(test)]
#[path = "cmds_tests.rs"]
mod tests;
