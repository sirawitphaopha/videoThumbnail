//! คำสั่งของหน้าติดแท็ก (BUGS ข้อ 1229 · สัญญากับหน้าจอ src/lib/api/filmTag.ts) · ทุกคำสั่งทำในเธรดของงาน ไม่แตะไฟล์หนัง
use std::path::Path;
use std::sync::Arc;

use serde::Serialize;
use tauri::AppHandle;

use super::body::Body;
use super::book::{Book, Place, Shown};
use super::desk::{All, Desk, Real, tell};
use super::map;
use super::poses::{PoseBook, PoseEdit};
use crate::app::actlog;
use crate::app::library::id_of;
use crate::scene::{self, Film};

#[derive(Serialize)]
pub struct Open {
    tags: Shown,
    broken: Option<String>,
    /// ใช้ฉบับสำรองที่เก่ากว่าอยู่
    aged: Option<String>,
}

async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Arc<Desk>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app, &Desk::of(&app)?))
        .await
        .map_err(|e| e.to_string())?
}

/// ไฟล์หนังที่เปลี่ยนชื่อ ย้าย หรือห่อใหม่จากในโปรแกรม แท็กตามไป
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    let id_of = |path: &str| id_of(Path::new(path));
    match Desk::of(app).and_then(|desk| desk.keep.moved(pairs, id_of)) {
        Ok(true) => tell(app),
        Ok(false) => {}
        Err(why) => actlog::note("จดที่อยู่ใหม่ของแท็กไม่ได้", &why),
    }
}

fn shown(book: &Book, film: &Film) -> Shown {
    book.shown(&Place {
        movie: film.id.clone(),
        path: film.path.clone(),
        size: film.size,
        duration: film.duration,
        ..Place::default()
    })
}

#[tauri::command]
pub async fn filmtag_open(
    app: AppHandle,
    path: String,
    movie: Option<String>,
) -> Result<Open, String> {
    blocking(app, move |app, desk| {
        let film = scene::Desk::of(app)?.film(&path, movie.as_deref())?;
        let opened = desk.keep.open(&film)?;
        Ok(Open {
            tags: shown(&opened.book, &film),
            broken: opened.broken,
            aged: opened.aged,
        })
    })
    .await
}

#[tauri::command]
pub async fn filmtag_save(
    app: AppHandle,
    path: String,
    movie: Option<String>,
    rev: u64,
    body: Body,
) -> Result<Shown, String> {
    blocking(app, move |app, desk| {
        let film = scene::Desk::of(app)?.film(&path, movie.as_deref())?;
        let (book, changed) = desk.keep.save(&film, rev, body)?;
        if changed {
            tell(app);
        }
        Ok(shown(&book, &film))
    })
    .await
}

#[tauri::command]
pub async fn filmtag_all(app: AppHandle) -> Result<All, String> {
    blocking(app, move |app, desk| desk.all(app)).await
}

#[tauri::command]
pub async fn filmtag_map(app: AppHandle, path: String) -> Result<map::Shown, String> {
    blocking(app, move |app, desk| {
        let film = Path::new(&path);
        if !film.is_file() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
        }
        desk.maps.ask(film, Real::of(app)?)
    })
    .await
}

#[tauri::command]
pub async fn filmtag_map_stop(app: AppHandle, path: String) -> Result<(), String> {
    blocking(app, move |_, desk| {
        desk.maps.stop(Path::new(&path));
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn pose_book(app: AppHandle) -> Result<PoseBook, String> {
    blocking(app, move |_, desk| desk.poses.read()).await
}

/// builtin ชื่อท่าที่มีในโปรแกรม ชื่อซ้ำเพิ่มไม่ได้
#[tauri::command]
pub async fn pose_edit(
    app: AppHandle,
    edit: PoseEdit,
    builtin: Vec<String>,
) -> Result<PoseBook, String> {
    blocking(app, move |_, desk| desk.poses.edit(edit, &builtin)).await
}
