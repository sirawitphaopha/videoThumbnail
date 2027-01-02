//! คำสั่งของ AI ในหน้าติดแท็ก (BUGS ข้อ 1231 · สัญญากับหน้าจอ src/lib/api/filmHint.ts) · ทุกคำสั่งทำในเธรดของงาน
use std::sync::Arc;

use serde::Deserialize;
use tauri::AppHandle;

use super::desk::{busy, fetch_models, film_of, key_of, net, tell, tell_models};
use super::kinds::{HintQueue, HintSet, HintsOpen};
use super::models::{HintModels, ModelId};
use super::queue::Wanted;
use crate::filmtag::desk::Desk;
use crate::scene;

/// หนังที่หน้าจอส่งมา
#[derive(Deserialize)]
pub struct Pick {
    path: String,
    movie: Option<String>,
}

async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Arc<Desk>) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app, &Desk::of(&app)?))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn filmhint_open(
    app: AppHandle,
    path: String,
    movie: Option<String>,
) -> Result<HintsOpen, String> {
    blocking(app, move |app, desk| {
        let (film, _) = film_of(app, desk, &path, movie.as_deref())?;
        Ok(desk.hints.notes.open(&film.key, &film.place))
    })
    .await
}

#[tauri::command]
pub async fn filmhint_settle(
    app: AppHandle,
    path: String,
    movie: Option<String>,
    ids: Vec<String>,
    back: bool,
) -> Result<(), String> {
    blocking(app, move |app, desk| {
        let key = key_of(app, desk, &path, movie.as_deref())?;
        desk.hints.notes.settle(&key, &ids, back)?;
        tell(app, &path);
        Ok(())
    })
    .await
}

/// เรื่องที่หาไฟล์ไม่เจอไม่นับ
#[tauri::command]
pub async fn filmhint_guess(
    app: AppHandle,
    paths: Vec<String>,
    set: HintSet,
) -> Result<f64, String> {
    blocking(app, move |app, desk| {
        let films = scene::Desk::of(app)?;
        let rates = desk.hints.pace.rates();
        let found = films.films_at(paths.iter().map(|path| (path.as_str(), None)));
        let long = found.into_iter().flatten();
        Ok(long.map(|film| rates.guess(&set, film.duration)).sum())
    })
    .await
}

#[tauri::command]
pub async fn filmhint_queue(app: AppHandle) -> Result<HintQueue, String> {
    blocking(app, |_, desk| Ok(desk.hints.queue.view())).await
}

#[tauri::command]
pub async fn filmhint_add(
    app: AppHandle,
    films: Vec<Pick>,
    set: HintSet,
) -> Result<HintQueue, String> {
    blocking(app, move |app, desk| {
        let known = scene::Desk::of(app)?;
        let asked = films.iter().map(|p| (p.path.as_str(), p.movie.as_deref()));
        let found = known.films_at(asked);
        let wanted = films.into_iter().zip(found);
        let wanted = wanted.map(|(Pick { path, movie }, found)| Wanted {
            title: found.map(|film| film.title),
            path,
            movie,
        });
        desk.hints.queue.add(wanted.collect(), set)
    })
    .await
}

#[tauri::command]
pub async fn filmhint_drop(app: AppHandle, ids: Vec<String>) -> Result<HintQueue, String> {
    blocking(app, move |_, desk| desk.hints.queue.remove(&ids)).await
}

#[tauri::command]
pub async fn filmhint_run(app: AppHandle, on: bool) -> Result<HintQueue, String> {
    blocking(app, move |_, desk| desk.hints.queue.run(on)).await
}

#[tauri::command]
pub async fn filmhint_models(app: AppHandle) -> Result<HintModels, String> {
    blocking(app, |_, desk| Ok(desk.hints.models.shown())).await
}

/// กลับมาเมื่อเริ่มแล้ว โหลดไม่สำเร็จทีหลังส่งเหตุการณ์ film-hint-failed พร้อมเหตุผล
#[tauri::command]
pub async fn filmhint_get(app: AppHandle, ids: Vec<ModelId>) -> Result<(), String> {
    blocking(app, move |app, desk| {
        let net = net(app)?;
        if desk.hints.models.line_up(&ids)? {
            fetch_models(app.clone(), desk.clone(), net);
        }
        tell_models(app, &desk.hints.models);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn filmhint_get_stop(app: AppHandle) -> Result<(), String> {
    blocking(app, |_, desk| {
        desk.hints.models.stop();
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn filmhint_forget(app: AppHandle, id: ModelId) -> Result<(), String> {
    blocking(app, move |app, desk| {
        if busy(app) {
            return Err("AI กำลังดูหนังอยู่ พักคิวก่อนแล้วค่อยลบโมเดล".into());
        }
        desk.hints.models.forget(id)?;
        tell_models(app, &desk.hints.models);
        Ok(())
    })
    .await
}
