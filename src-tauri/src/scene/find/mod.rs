//! หาฉากจากบทพูดในซับ (BUGS ข้อ 1112 · ROADMAP ข้อ 14 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 2.6)
//! อ่านซับข้อความในไฟล์หนังกับไฟล์ซับข้างหนังเก็บเป็นดัชนี ค้นจากดัชนี · 🔴 สองคลังแยกกันทั้งบนดิสก์และในผล · ไฟล์หนังอ่านอย่างเดียว
//! สัญญากับหน้าจอ src/lib/api/scene.ts คำสั่ง scene_lines_find scene_lines_state เหตุการณ์ scene-lines
//!
//! index.rs ดัชนีทั้งหมดกับเธรดที่อ่าน shelf.rs รายการของคลังหนึ่ง search.rs ตอบคำค้น fold.rs เทียบคำ
//! read.rs อ่านบทพูดของหนึ่งเรื่อง source.rs ซับอยู่ที่ไหนและเปลี่ยนหรือยัง mkv.rs ซับใน MKV โดยไม่อ่านทั้งไฟล์ page.rs ไฟล์ดัชนีของหนึ่งเรื่อง
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Listener, Manager};

#[cfg(test)]
#[path = "fake_tests.rs"]
mod fake;
mod fold;
mod index;
mod mkv;
mod page;
mod read;
mod search;
mod shelf;
mod source;

use index::{Index, News, World};
use read::{Reader, Told};
use search::{Ask, Both, Found};
use source::Print;

use super::films::{Film, Films};
use crate::app::actlog;
use crate::app::javmeta::home_cmd::moving;
use crate::app::jobs::Jobs;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::subtitle::subs::work_dir;

/// โปรแกรมที่เปิดอยู่
struct Live {
    app: AppHandle,
    tools: PathBuf,
    work: PathBuf,
}

impl World for Live {
    fn films(&self) -> Vec<Film> {
        let library = self.app.state::<Arc<LibraryStore>>();
        let movies = library.movies.lock_peek().clone();
        let settings = self.app.state::<SettingsStore>();
        let films = Films::of(&movies, &[], &settings.current.lock_or_recover());
        let film = |m: &crate::app::library::Movie| films.of_file(Some(&m.id), &m.path).cloned();
        movies.iter().filter_map(film).collect()
    }

    fn read(&self, film: &Path, print: &Print) -> Result<Told, String> {
        let reader = Reader {
            tools: &self.tools,
            work: &self.work,
        };
        reader.read(film, print)
    }

    fn tell(&self, news: News) {
        let _ = self.app.emit("scene-lines", news);
    }

    fn paused(&self) -> bool {
        moving()
    }

    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }
}

/// ตัวเดียวทั้งโปรแกรม สร้างครั้งแรกที่ใช้
fn index_of(app: &AppHandle) -> Result<Arc<Index>, String> {
    if let Some(index) = app.try_state::<Arc<Index>>() {
        return Ok(index.inner().clone());
    }
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let live = Live {
        app: app.clone(),
        tools: tools_dir(app)?,
        work: work_dir(app)?,
    };
    let index = Arc::new(Index::new(&local.join("scene-lines"), Box::new(live)));
    // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
    if app.manage(index.clone()) {
        listen(app, &index);
        index.begin();
    }
    Ok(app.state::<Arc<Index>>().inner().clone())
}

fn listen(app: &AppHandle, index: &Arc<Index>) {
    #[derive(Deserialize)]
    struct Changed {
        path: PathBuf,
    }
    let all = index.clone();
    app.listen("scan-finished", move |_| all.library_changed());
    let (one, library) = (
        index.clone(),
        app.state::<Arc<LibraryStore>>().inner().clone(),
    );
    // ระหว่างอ่านโฟลเดอร์มาทีละเรื่องเป็นพันครั้ง รอตอนจบทีเดียว
    app.listen("movie-updated", move |event| {
        if !library.is_scanning()
            && let Ok(movie) = serde_json::from_str::<Changed>(event.payload())
        {
            one.touched(&movie.path);
        }
    });
}

/// เรียกครั้งเดียวตอนเปิดโปรแกรม หลังคลังหนังพร้อม · อ่านต่อจากที่ค้าง
pub fn start(app: &AppHandle) {
    if let Err(why) = index_of(app) {
        actlog::note("เริ่มดัชนีบทพูดไม่ได้", &why);
    }
}

/// ตัวเฝ้าโฟลเดอร์เห็นไฟล์เปลี่ยน · ยังไม่ได้เริ่มดัชนีไม่ต้องทำอะไร ตอนเริ่มดูครบทุกเรื่องอยู่แล้ว
pub fn touched(app: &AppHandle, file: &Path) {
    if source::matters(file)
        && let Some(index) = app.try_state::<Arc<Index>>()
    {
        index.touched(file);
    }
}

async fn asking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Index) -> T + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || Ok(work(&*index_of(&app)?)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn scene_lines_find(
    app: AppHandle,
    q: String,
    scope: Option<String>,
    adult: bool,
    limit: usize,
) -> Result<Found, String> {
    let ask = Ask {
        q,
        scope,
        adult,
        limit,
    };
    asking(app, move |index| index.find(&ask)).await
}

#[tauri::command]
pub async fn scene_lines_state(app: AppHandle) -> Result<Both, String> {
    asking(app, Index::sums).await
}
