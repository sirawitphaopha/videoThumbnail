//! คำสั่งของชั้นไฟล์ที่แปลง (BUGS ข้อ 1105) · รายการเปลี่ยนส่งเหตุการณ์ venc-shelf หน้าจอเรียก venc_shelf ใหม่เอง
//! ทุกคำสั่งทำในเธรดของงาน ล้มแล้วได้ QueueProblem แบบเดียวกับคำสั่งของคิว · เรื่องที่ทำไม่ได้เรื่องเดียวไม่ทำให้ทั้งคำสั่งล้ม
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use super::super::history::{self, Encoded};
use super::super::queue::{EncodeState, Queue, QueueProblem};
use super::act::{self, Bin, Done, Refused};
use super::covers::{self, Album, Alive, Covers, Stock, Wanted, World};
use super::films::Films;
use super::list::{self, Around};
use super::presence::{Away, Presence, RealDisk};
use super::{EncodedItem, EncodedMore, changes, key};
use crate::app::actlog;
use crate::app::javmeta::home_cmd::moving;
use crate::app::jobs::Jobs;
use crate::app::library::{LibraryStore, scan_library};
use crate::app::lock::LockExt;
use crate::app::outfile::free_space;
use crate::app::tools::tools_dir;
use crate::app::trash::to_trash;

/// หน้าจอรอรายการได้แค่นี้ ไดรฟ์ที่ตอบช้ากว่านี้บอกทีหลัง
const GLANCE: Duration = Duration::from_millis(500);
/// คนกดปุ่มแล้วรอได้นานกว่า ฮาร์ดดิสก์ที่หลับหมุนทัน
const PATIENT: Duration = Duration::from_secs(10);

/// ของที่ใช้ร่วมกันทุกคำสั่งตลอดที่เปิดโปรแกรม
struct Shelf {
    covers: Covers,
    presence: Arc<Presence>,
}

impl Shelf {
    fn of(app: &AppHandle) -> Result<Arc<Self>, String> {
        if let Some(shelf) = app.try_state::<Arc<Self>>() {
            return Ok(shelf.inner().clone());
        }
        let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        let late = app.clone();
        // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
        app.manage(Arc::new(Self {
            covers: Covers::new(local.join("covers-full")),
            presence: Presence::new(Box::new(RealDisk), Box::new(move || changed(&late))),
        }));
        Ok(app.state::<Arc<Self>>().inner().clone())
    }
}

/// บอกหน้าจอว่ารายการเปลี่ยน
pub fn changed(app: &AppHandle) {
    let _ = app.emit("venc-shelf", ());
}

/// เรียกครั้งเดียวตอนเปิดโปรแกรม หลังคลังกับคิวพร้อม · ตัวเก็บปกเต็มเริ่มเองหลังหนึ่งนาที
pub fn start(app: &AppHandle) {
    let world = Real(app.clone());
    match Shelf::of(app) {
        Ok(shelf) => {
            std::thread::spawn(move || covers::run(&shelf.covers, &world));
        }
        Err(why) => actlog::note("เริ่มเก็บปกขนาดเต็มไม่ได้", &why),
    }
}

/// เก็บปกเต็มของไฟล์พวกนี้เดี๋ยวนี้ ไม่รอให้คิวว่าง · ต้นฉบับอาจถูกลบหลังจากนี้ไม่กี่วินาที (BUGS ข้อ 1111) · เก็บไม่ได้ไม่ขวางงานที่เรียก
pub fn keep_covers(app: &AppHandle, paths: &[&str]) {
    let places: Vec<String> = paths.iter().map(|p| key(p)).collect();
    let kept = settled().and_then(|()| {
        let world = Real(app.clone());
        let mut films = world.wanted()?;
        films.retain(|w| places.contains(&key(&w.path.to_string_lossy())));
        Shelf::of(app)?.covers.now(films, &world)
    });
    if let Err(why) = kept {
        actlog::note("เก็บปกขนาดเต็มของเรื่องที่เพิ่งแปลงไม่ได้", &why);
    }
}

/// ไฟล์พวกนี้ยังอยู่ไหม ตอบภายในครึ่งวินาที ไดรฟ์ที่ช้ากว่านั้นใช้คำตอบครั้งก่อน (worth/ หาเรื่องที่คุ้ม)
pub fn seen(app: &AppHandle, paths: HashSet<PathBuf>) -> Result<HashMap<PathBuf, Away>, String> {
    Ok(Shelf::of(app)?.presence.look(paths, GLANCE))
}

/// ไฟล์ที่เปลี่ยนชื่อหรือย้ายจากในโปรแกรม รายการที่แปลงตามไป · คู่ละ (ที่เดิม ที่ใหม่) ตามลำดับที่ทำ
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    tell(
        app,
        history_file(app).and_then(|file| history::moved(&file, pairs)),
    );
}

/// ไฟล์ที่โปรแกรมเพิ่งแก้เอง เช่นใส่โปสเตอร์
pub fn edited(app: &AppHandle, path: &Path) {
    let size = std::fs::metadata(path).map_err(|e| e.to_string());
    let noted = history_file(app)
        .and_then(|file| history::edited(&file, &path.to_string_lossy(), size?.len()));
    tell(app, noted);
}

fn tell(app: &AppHandle, noted: Result<bool, String>) {
    match noted {
        Ok(true) => changed(app),
        Ok(false) => {}
        Err(why) => actlog::note("จดที่อยู่ใหม่ของไฟล์ที่แปลงไม่ได้", &why),
    }
}

pub(super) fn history_file(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(data.join("encodes.json"))
}

type Answer<T> = Result<T, QueueProblem>;

async fn blocking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&AppHandle, &Shelf) -> Result<T, String> + Send + 'static,
) -> Answer<T> {
    let done = tauri::async_runtime::spawn_blocking(move || work(&app, &*Shelf::of(&app)?)).await;
    let done = done.map_err(|e| e.to_string()).and_then(|made| made);
    done.map_err(|why| QueueProblem::new("shelf", "ทำกับรายการไฟล์ที่แปลงไม่ได้", vec![why]))
}

#[derive(Serialize)]
pub struct ShelfReply {
    items: Vec<EncodedItem>,
    /// อ่าน encodes.json ไม่ได้เพราะอะไร
    broken: Option<String>,
}

fn view(app: &AppHandle, shelf: &Shelf, all: &[&Encoded]) -> Vec<EncodedItem> {
    let library = app.state::<Arc<LibraryStore>>();
    // ตัวอ่านโฟลเดอร์จดเรื่องที่หายก่อนเปลี่ยนคลัง อ่านตามลำดับนี้แล้วไม่มีจังหวะที่เรื่องหนึ่งไม่อยู่ทั้งสองที่
    let films = Films::of(&library.movies.lock_peek());
    let films = films.with_gone(&library.parked.lock_peek());
    let kept = shelf.covers.kept().unwrap_or_else(|why| {
        shelf.covers.trouble_is(Some(why));
        covers::Kept::default()
    });
    let around = Around {
        films: &films,
        covers: &Album::of(&kept),
        covers_dir: shelf.covers.dir(),
    };
    let seen = shelf.presence.look(list::paths(all), GLANCE);
    list::items(all, &around, &seen)
}

#[tauri::command]
pub async fn venc_shelf(app: AppHandle, adult: bool) -> Answer<ShelfReply> {
    blocking(app, move |app, shelf| {
        Ok(match history::all(&history_file(app)?) {
            Ok(all) => {
                let mine: Vec<&Encoded> = all.iter().filter(|e| e.adult == adult).collect();
                ShelfReply {
                    items: view(app, shelf, &mine),
                    broken: None,
                }
            }
            Err(why) => ShelfReply {
                items: vec![],
                broken: Some(why),
            },
        })
    })
    .await
}

#[tauri::command]
pub async fn venc_shelf_more(app: AppHandle, id: String) -> Answer<EncodedMore> {
    blocking(app, move |app, shelf| {
        let file = history_file(app)?;
        let found = history::all(&file)?.into_iter().find(|e| e.id == id);
        let mut e = found.ok_or("หารายการนี้ไม่เจอ อาจถูกเอาออกไปแล้ว")?;
        let item = view(app, shelf, &[&e]).pop().ok_or("หารายการนี้ไม่เจอ")?;
        if e.learn(&tools_dir(app)?, item.src_here, item.here)
            && let Err(why) = history::change(&file, |all| {
                if let Some(old) = all.iter_mut().find(|old| old.id == e.id) {
                    old.before.clone_from(&e.before);
                    old.after.clone_from(&e.after);
                }
            })
        {
            actlog::note("จำข้อมูลไฟล์ที่แปลงไม่ได้", &why);
        }
        let mine = file.with_file_name("encode-presets.json");
        let changed = e.changed.clone();
        let changed = changed
            .or_else(|| changes::from_preset(&e.preset, &e.preset_name, &e.spec, &mine))
            .unwrap_or_default();
        Ok(EncodedMore::of(e, item, changed))
    })
    .await
}

/// ทำกับรายการแล้วบอกคลังกับหน้าจอ · คืนเรื่องที่ไม่ได้ทำพร้อมเหตุผล
async fn acting(
    app: AppHandle,
    act: impl FnOnce(&AppHandle, &Shelf, &Path) -> Result<Done, String> + Send + 'static,
) -> Answer<Vec<Refused>> {
    blocking(app, move |app, shelf| {
        let done = act(app, shelf, &history_file(app)?);
        // ล้มกลางทางก็อาจทำไปแล้วบางเรื่อง หน้าจออ่านใหม่ทุกครั้ง
        changed(app);
        let done = done?;
        if done.rescan {
            scan_library(app.clone(), app.state::<Arc<LibraryStore>>())?;
        }
        Ok(done.refused)
    })
    .await
}

/// ขึ้นชั้นหรือเอาลงจากชั้นของคลังต้นทาง ไฟล์อยู่ที่เดิม
#[tauri::command]
pub async fn venc_shelf_put(app: AppHandle, ids: Vec<String>, on: bool) -> Answer<Vec<Refused>> {
    acting(app, move |_, shelf, file| {
        act::put(file, &ids, on, &|paths| shelf.presence.look(paths, PATIENT))
    })
    .await
}

/// เอารายการออก ไม่ลบไฟล์
#[tauri::command]
pub async fn venc_shelf_forget(app: AppHandle, ids: Vec<String>) -> Answer<Vec<Refused>> {
    acting(app, move |_, _, file| act::forget(file, &ids)).await
}

/// ไฟล์ที่แปลงลงถังขยะของ Windows พร้อมเอารายการออก
#[tauri::command]
pub async fn venc_shelf_trash(app: AppHandle, ids: Vec<String>) -> Answer<Vec<Refused>> {
    acting(app, move |app, _, file| {
        let queued = app.state::<Arc<Queue>>().view().items;
        let waiting = queued
            .into_iter()
            .filter(|i| matches!(i.state, EncodeState::Wait | EncodeState::Work));
        let bin = Bin {
            // งานรวมหลายฉากใช้หนังหลายไฟล์
            needed: &waiting
                .flat_map(|i| i.job.reads().map(String::from).collect::<Vec<_>>())
                .collect::<Vec<_>>(),
            trash: &to_trash,
        };
        act::trash(file, &ids, &bin)
    })
    .await
}

/// ย้ายที่เก็บข้อมูลไปไดรฟ์อื่นอยู่ แก้ตอนนี้แล้วของที่ย้ายไปไม่ตรงกับของเดิม
fn settled() -> Result<(), String> {
    if moving() {
        return Err("กำลังย้ายที่เก็บข้อมูลอยู่ รอให้เสร็จก่อน".into());
    }
    Ok(())
}

fn stock(app: &AppHandle, shelf: &Shelf) -> Result<Stock, String> {
    shelf.covers.stock(Real(app.clone()).wanted()?)
}

#[tauri::command]
pub async fn venc_covers_full(app: AppHandle) -> Answer<Stock> {
    blocking(app, stock).await
}

/// unused ลบเฉพาะที่ไม่มีทั้งหนังและรายการใช้ ไม่งั้นลบทั้งหมดแล้วปิดการเก็บ
#[tauri::command]
pub async fn venc_covers_full_clear(app: AppHandle, unused: bool) -> Answer<Stock> {
    blocking(app, move |app, shelf| {
        settled()?;
        if unused {
            // รายการไหนอ่านไม่ได้ก็บอกไม่ได้ว่ารูปไหนยังใช้อยู่ ไม่ลบ
            let encoded = history::all(&history_file(app)?)?;
            let library = app.state::<Arc<LibraryStore>>();
            if library.load_warning.lock_or_recover().is_some() {
                return Err(
                    "คลังหนังอ่านได้ไม่ครบ จึงบอกไม่ได้ว่าปกไหนยังใช้อยู่ อ่านโฟลเดอร์ใหม่แล้วปิดเปิดโปรแกรมก่อน"
                        .into(),
                );
            }
            let alive = Alive::of(&library.movies.lock_strict()?, &encoded);
            let ask = |paths| shelf.presence.look(paths, PATIENT);
            shelf.covers.clear_unused(&alive, &ask, &to_trash)?;
        } else {
            shelf.covers.clear_all(&to_trash)?;
        }
        changed(app);
        stock(app, shelf)
    })
    .await
}

/// เปิดหรือปิดการเก็บปกเต็ม จำข้ามการเปิดโปรแกรม
#[tauri::command]
pub async fn venc_covers_full_run(app: AppHandle, on: bool) -> Answer<Stock> {
    blocking(app, move |app, shelf| {
        settled()?;
        shelf.covers.switch(on)?;
        stock(app, shelf)
    })
    .await
}

struct Real(AppHandle);

impl World for Real {
    fn wanted(&self) -> Result<Vec<Wanted>, String> {
        // รายการที่แปลงอ่านไม่ได้ ปกของหนังยังเก็บได้ตามปกติ
        let encoded = history::all(&history_file(&self.0)?).unwrap_or_default();
        let library = self.0.state::<Arc<LibraryStore>>();
        let movies = library.movies.lock_peek();
        Ok(covers::wanted(&movies, &encoded))
    }
    fn busy(&self) -> bool {
        moving()
            || self.0.state::<Arc<Jobs>>().count() > 0
            || self.0.state::<Arc<LibraryStore>>().is_scanning()
    }
    fn closing(&self) -> bool {
        self.0.state::<Arc<Jobs>>().cancelled()
    }
    fn tools(&self) -> Result<PathBuf, String> {
        tools_dir(&self.0)
    }
    fn free(&self, dir: &Path) -> u64 {
        free_space(dir)
    }
    fn covered(&self) {
        changed(&self.0);
    }
}
