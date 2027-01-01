//! ของที่คำสั่งของแท็กใช้ร่วมกันตลอดที่เปิดโปรแกรม (BUGS ข้อ 1229) · หาว่าไฟล์ไหนเป็นเรื่องไหนใช้ทางเดียวกับระบบฉาก
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::book::{Book, Place, Shown};
use super::hint::Hints;
use super::keep::{Everything, Keep};
use super::map::{Maps, Site};
use super::poses::Poses;
use crate::app::actlog;
use crate::app::jobs::Jobs;
use crate::app::library::{LibraryStore, Movie};
use crate::app::lock::LockExt;
use crate::app::tools::tools_dir;
use crate::scene::{self, Sought};

pub struct Desk {
    pub keep: Keep,
    pub maps: Arc<Maps>,
    pub poses: Poses,
    pub hints: Hints,
}

/// เรื่องหนึ่งในรายการรวม
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Tagged {
    #[serde(flatten)]
    pub shown: Shown,
    pub here: bool,
}

#[derive(Serialize)]
pub struct All {
    films: Vec<Tagged>,
    lost: Option<String>,
}

impl Desk {
    /// ตัวเดียวทั้งโปรแกรม สร้างครั้งแรกที่ใช้
    pub fn of(app: &AppHandle) -> Result<Arc<Self>, String> {
        if let Some(desk) = app.try_state::<Arc<Self>>() {
            return Ok(desk.inner().clone());
        }
        let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        let tags = data.join("scene-tags");
        let desk = Arc::new(Self {
            hints: Hints::new(app, &tags, &local)?,
            keep: Keep::new(tags),
            maps: Arc::new(Maps::new(local.join("film-map"))),
            poses: Poses::new(&data),
        });
        // ที่เปลี่ยนชื่อไว้ก่อนเปิดหน้าแท็กครั้งแรก
        let library = app.state::<Arc<LibraryStore>>().inner().clone();
        desk.settle(&library.movies.lock_peek());
        // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
        app.manage(desk);
        Ok(app.state::<Arc<Self>>().inner().clone())
    }

    /// คืนว่ามีที่อยู่ของเรื่องไหนเปลี่ยนไหม
    pub fn settle(&self, movies: &[Movie]) -> bool {
        self.keep.settled(movies).unwrap_or_else(|why| {
            actlog::note("จดที่อยู่ใหม่ของแท็กไม่ได้", &why);
            false
        })
    }

    /// ทุกเรื่องที่ติดไว้ กับที่อยู่ตอนนี้
    pub fn all(&self, app: &AppHandle) -> Result<All, String> {
        let Everything { books, lost } = self.keep.all()?;
        let places: Vec<(usize, &Place)> = books
            .iter()
            .enumerate()
            .flat_map(|(n, book)| book.files.iter().map(move |place| (n, place)))
            .collect();
        let sought: Vec<Sought> = places.iter().map(|(_, place)| sought(place)).collect();
        let spots = scene::Desk::of(app)?.whereabouts(&sought);
        let mut found: Vec<Option<Tagged>> = books.iter().map(|_| None).collect();
        for ((n, place), (film, path, here)) in places.iter().zip(spots) {
            let Some(slot) = found.get_mut(*n) else {
                continue;
            };
            // หลายไฟล์ของเรื่องเดียวกัน ใช้ไฟล์แรกที่หาเจอ
            if slot.as_ref().is_some_and(|got| got.here || !here) {
                continue;
            }
            let place = Place {
                movie: film.as_ref().and_then(|film| film.id.clone()),
                path,
                ..(*place).clone()
            };
            *slot = books.get(*n).map(|book| tagged(book, &place, film, here));
        }
        Ok(All {
            films: found.into_iter().flatten().collect(),
            lost,
        })
    }
}

fn sought(place: &Place) -> Sought<'_> {
    Sought {
        movie: place.movie.as_deref(),
        path: &place.path,
        size: place.size,
        duration: place.duration,
    }
}

/// ชื่อกับคลังตามชั้นตอนนี้ ผู้ใช้เปลี่ยนชื่อไฟล์หรือย้ายคลังได้
fn tagged(book: &Book, place: &Place, film: Option<scene::Film>, here: bool) -> Tagged {
    let mut shown = book.shown(place);
    if let Some(film) = film {
        (shown.title, shown.adult) = (film.title, film.adult);
    }
    Tagged { shown, here }
}

pub fn tell(app: &AppHandle) {
    let _ = app.emit("filmtags", ());
}

/// โปรแกรมจริงของตัวทำแผนที่ภาพ
pub struct Real {
    pub app: AppHandle,
    pub tools: PathBuf,
}

impl Real {
    pub fn of(app: &AppHandle) -> Result<Arc<dyn Site>, String> {
        Ok(Arc::new(Self {
            app: app.clone(),
            tools: tools_dir(app)?,
        }))
    }
}

impl Site for Real {
    fn tools(&self) -> PathBuf {
        self.tools.clone()
    }

    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }

    fn drawn(&self, film: &Path) {
        let _ = self.app.emit("film-map", film.to_string_lossy());
    }
}
