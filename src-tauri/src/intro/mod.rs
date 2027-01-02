//! ปุ่มข้ามเพลงเปิดเพลงปิดของอนิเมะในหน้าดูหนัง (แผน encode ชั้น 6.1 · BUGS ข้อ 1185 · รายงานข้อ 18.7.7)
//! ชื่อบทบอกไว้แล้วใช้ตามนั้น ไม่มีจึงเทียบเสียงกับตอนอื่นในโฟลเดอร์ · ผลเก็บในที่เก็บข้อมูลของโปรแกรม ไม่แตะไฟล์หนัง
//! คลังผู้ใหญ่ไม่หา เลขในชื่อไฟล์เป็นรหัสเรื่อง ไม่ใช่เลขตอน
mod desk;
mod find;
mod keep;
mod listen;
mod series;
mod voice;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use crate::app::actlog;
use crate::app::javmeta::home_cmd::moving;
use crate::app::jobs::Jobs;
use crate::app::library::ACCEPTED;
use crate::app::lock::LockExt;
use crate::app::moved::Pair;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::media::chapters;
use crate::scene::Sides;
use crate::scene::head::{head_of, print_of};
use crate::vencode::queue::Queue;
use desk::{Answer, Desk, World};
use listen::{Heard, Side};

struct Live {
    app: AppHandle,
    tools: PathBuf,
}

impl Live {
    fn adult(&self, film: &Path) -> bool {
        let settings = self.app.state::<SettingsStore>();
        let set = settings.current.lock_or_recover();
        Sides::of(&set).file(&film.to_string_lossy())
    }
}

/// ไฟล์หนังในโฟลเดอร์เดียวกันที่เป็นตอนของเรื่องนี้ รวมตัวเอง
fn episodes_beside(film: &Path) -> Vec<PathBuf> {
    let me = film.file_name().unwrap_or_default().to_string_lossy();
    let list = film.parent().and_then(|dir| std::fs::read_dir(dir).ok());
    let files = list.into_iter().flatten().flatten().map(|e| e.path());
    let mut all: Vec<PathBuf> = files
        .filter(|p| {
            let ext = p.extension().unwrap_or_default().to_string_lossy();
            let name = p.file_name().unwrap_or_default().to_string_lossy();
            ACCEPTED.iter().any(|a| a.eq_ignore_ascii_case(&ext)) && series::same_show(&me, &name)
        })
        .collect();
    all.push(film.to_path_buf());
    let name = |p: &PathBuf| {
        p.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string()
    };
    all.sort_by(|a, b| series::in_order(&name(a), &name(b)));
    all
}

impl World for Live {
    fn episodes(&self, film: &Path) -> Vec<PathBuf> {
        if self.adult(film) {
            return vec![film.to_path_buf()];
        }
        episodes_beside(film)
    }
    fn stamp(&self, film: &Path) -> String {
        print_of(film)
    }
    fn hear(&self, film: &Path, side: Side) -> Result<Heard, String> {
        listen::hear(&self.tools, film, side)
    }
    fn chapters(&self, film: &Path) -> Result<[Option<[f64; 2]>; 2], String> {
        let end =
            head_of(&self.tools, film, listen::PATIENCE).map_or(0.0, |h| h.start + h.duration);
        let all = chapters::read(&self.tools, film).map_err(|e| e.to_string())?;
        Ok(listen::from_chapters(&all, end))
    }
    fn snap(&self, film: &Path, at: f64) -> f64 {
        listen::snap(&self.tools, film, at)
    }
    fn length(&self, film: &Path) -> Option<f64> {
        length_of(&self.tools, film)
    }
    fn voice(&self, film: &Path, long: f64) -> Option<Vec<String>> {
        voice::of(&self.tools, film, long, listen::PATIENCE)
    }
    fn here(&self, film: &Path) -> bool {
        std::fs::File::open(film).is_ok()
    }
    fn tell(&self, film: &Path) {
        let _ = self.app.emit("intro-found", film.to_string_lossy());
    }
    fn busy(&self) -> bool {
        let queue = self.app.try_state::<Arc<Queue>>();
        moving() || queue.is_some_and(|q| q.view().running)
    }
    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }
}

/// ไฟล์ที่เปิดไม่ได้ ffprobe ตอบก้อนว่าง ได้ความยาว 0 ไม่ใช่ข้อผิดพลาด
fn length_of(tools: &Path, film: &Path) -> Option<f64> {
    let head = head_of(tools, film, listen::PATIENCE).ok()?;
    (head.duration > 0.0).then_some(head.duration)
}

/// ตัวเดียวทั้งโปรแกรม เธรดเริ่มเมื่อเปิดดูหนังครั้งแรก
fn desk_of(app: &AppHandle) -> Result<Arc<Desk>, String> {
    if let Some(desk) = app.try_state::<Arc<Desk>>() {
        return Ok(desk.inner().clone());
    }
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let live = Live {
        app: app.clone(),
        tools: tools_dir(app)?,
    };
    let desk = Arc::new(Desk::new(local.join("intro"), Box::new(live)));
    // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง
    if app.manage(desk.clone()) {
        desk.begin();
    }
    Ok(app.state::<Arc<Desk>>().inner().clone())
}

async fn asking<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Desk) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&*desk_of(&app)?))
        .await
        .map_err(|e| e.to_string())?
}

fn side_of(which: &str) -> Result<Side, String> {
    match which {
        "op" => Ok(Side::Head),
        "ed" => Ok(Side::Tail),
        other => Err(format!("ไม่รู้จักเพลงแบบ {other}")),
    }
}

/// ไฟล์ที่เปลี่ยนชื่อ ย้าย หรือถูกแก้จากในโปรแกรม ช่วงเพลงตามไป · app/moved.rs เป็นคนบอก
pub fn followed(app: &AppHandle, pairs: &[Pair]) {
    let going = || {
        let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        // ยังไม่เคยจำเพลงเลย ไม่ต้องเริ่มตัวหา
        if !local.join("intro").exists() {
            return Ok(());
        }
        let pairs = pairs.iter().map(|(from, to)| (from.into(), to.into()));
        desk_of(app)?.follow(&pairs.collect::<Vec<_>>())
    };
    if let Err(why) = going() {
        actlog::note("ย้ายที่จำช่วงเพลงตามไฟล์ไม่ได้", &why);
    }
}

/// เพลงเปิดที่รู้แล้ว ไม่สั่งหา ไม่รู้คืน None อ่านที่จำไว้ไม่ได้ก็เท่ากับไม่รู้ ผลคือเทียบช่วงเพลงไปด้วยเท่านั้น · ตัวหาหนังซ้ำใช้ข้ามช่วงที่ทุกตอนเหมือนกัน
pub fn known_opening(app: &AppHandle, film: &Path) -> Option<[f64; 2]> {
    let local = app.path().app_local_data_dir().ok()?;
    let long = || length_of(&tools_dir(app).ok()?, film);
    let voice = || voice::of(&tools_dir(app).ok()?, film, long()?, listen::PATIENCE);
    let kept = keep::Shelf(local.join("intro")).get(film, &print_of(film), long, voice);
    kept.ok()?.op?.span
}

/// เพลงของเรื่องที่กำลังดู ยังไม่ได้หาเริ่มหาให้ แล้วส่งเหตุการณ์ intro-found
#[tauri::command]
pub async fn intro_get(app: AppHandle, path: String, again: bool) -> Result<Answer, String> {
    asking(app, move |desk| desk.ask(Path::new(&path), again)).await
}

/// ตั้งช่วงเอง วินาทีในไฟล์ · ไม่มีช่วงคือบอกว่าเรื่องนี้ไม่มีเพลง
#[tauri::command]
pub async fn intro_set(
    app: AppHandle,
    path: String,
    which: String,
    span: Option<[f64; 2]>,
) -> Result<Answer, String> {
    asking(app, move |desk| {
        desk.set(Path::new(&path), side_of(&which)?, span)?;
        desk.ask(Path::new(&path), false)
    })
    .await
}

/// เลิกหาตอนที่เหลือในคิว ผู้ใช้ปิดในหน้าตั้งค่า
#[tauri::command]
pub async fn intro_stop(app: AppHandle) -> Result<(), String> {
    asking(app, |desk| {
        desk.stop();
        Ok(())
    })
    .await
}

/// ลืมที่จำไว้ทั้งสองเพลงแล้วหาใหม่
#[tauri::command]
pub async fn intro_again(app: AppHandle, path: String) -> Result<Answer, String> {
    asking(app, move |desk| {
        for side in [Side::Head, Side::Tail] {
            desk.forget(Path::new(&path), side)?;
        }
        desk.ask(Path::new(&path), true)
    })
    .await
}

#[cfg(test)]
#[path = "intro_tests.rs"]
mod tests;
