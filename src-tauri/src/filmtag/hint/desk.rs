//! ต่อ AI แนะนำช่วงกับโปรแกรมจริง (BUGS ข้อ 1231) · หนังไฟล์ไหน แท็กของเรื่อง แผนที่ภาพ คิวแปลงวิดีโอ และหน้าจอ
use std::any::Any;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use super::Miss;
use super::fetch::Net;
use super::film::{Film, Kit, Progress};
use super::kinds::{HintJob, HintQueue};
use super::models::Models;
use super::notes::Notes;
use super::pace::Pace;
use super::queue::{Host, Queue};
use crate::app::actlog;
use crate::app::jobs::Jobs;
use crate::app::library::id_of;
use crate::app::lock::LockExt;
use crate::app::reading::reading;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::filmtag::book::Place;
use crate::filmtag::desk::{Desk, Real};
use crate::scene;
use crate::scene::head::head_of;
use crate::vencode;

const PATIENCE: Duration = Duration::from_secs(60);

pub struct Hints {
    pub notes: Notes,
    pub models: Models,
    pub pace: Pace,
    pub queue: Arc<Queue>,
    /// ของที่ทำค้าง
    work: PathBuf,
}

impl Hints {
    /// tags โฟลเดอร์ของแท็ก local ที่เก็บของก้อนใหญ่ที่สร้างหรือโหลดใหม่ได้
    pub fn new(app: &AppHandle, tags: &Path, local: &Path) -> Result<Self, String> {
        let (ai, big) = (tags.join("ai"), local.join("film-ai"));
        let models = Models::new(tools_dir(app)?, big.join("models"));
        let nvidia = models.shown().nvidia;
        Ok(Self {
            pace: Pace::open(&big.join("pace.json"), nvidia),
            queue: Queue::open(&ai.join("queue.json"), Box::new(Shop(app.clone()))),
            notes: Notes::new(ai),
            work: big.join("work"),
            models,
        })
    }
}

/// AI กำลังดูหนังอยู่ไหม · ให้คิวแปลงวิดีโอถามก่อนหยิบเรื่องถัดไป (แผนใหญ่ข้อ 1.76) ไม่เคยเปิดหน้าติดแท็กได้ false
pub fn busy(app: &AppHandle) -> bool {
    app.try_state::<Arc<Desk>>()
        .is_some_and(|desk| desk.hints.queue.holding())
}

/// ไฟล์หนังที่เปลี่ยนชื่อ ย้าย หรือห่อใหม่จากในโปรแกรม คิวกับผลของ AI ตามไป · ไล่อ่านทุกไฟล์ผล จึงทำเบื้องหลัง
pub fn followed(app: &AppHandle, pairs: &[(String, String)]) {
    let (app, pairs) = (app.clone(), pairs.to_vec());
    std::thread::spawn(move || match follow(&app, &pairs) {
        Ok(true) => pairs.iter().for_each(|(_, to)| tell(&app, to)),
        Ok(false) => {}
        Err(why) => actlog::note("จดที่อยู่ใหม่ของผล AI ไม่ได้", &why),
    });
}

fn follow(app: &AppHandle, pairs: &[(String, String)]) -> Result<bool, String> {
    let desk = Desk::of(app)?;
    // คีย์ของไฟล์แท็กถ้าหนังอยู่ที่ path ด้วยเลขนี้
    let key_of = |place: &Place, path: &str, id: Option<String>| -> Result<String, String> {
        let film = scene::Film {
            id,
            path: path.into(),
            size: place.size,
            duration: place.duration,
            title: String::new(),
            adult: true,
            missing: false,
        };
        Ok(desk.keep.open(&film)?.book.key)
    };
    let key_at = |place: &Place, path: &str| {
        let id = place.movie.as_ref().map(|_| id_of(Path::new(path)));
        key_of(place, path, id)
    };
    for (before, after) in desk
        .hints
        .queue
        .follow(pairs, &|path| id_of(Path::new(path)))?
    {
        // ชิ้นที่ทำค้างเก็บตามคีย์ เรื่องที่ยังไม่เคยติดแท็กคีย์เปลี่ยนตามที่อยู่
        // ไฟล์เดิมไม่อยู่แล้ว ถามเลขจากที่อยู่ไม่ได้ ใช้เลขที่คิวจำไว้ (BUGS ข้อ 1534)
        let place = Place::default();
        let old = key_of(&place, &before.path, before.movie)?;
        let new = key_of(&place, &after.path, after.movie)?;
        follow_work(&desk.hints.work, &old, &new);
    }
    desk.hints.notes.moved(pairs, &key_at)
}

/// โฟลเดอร์ของที่ทำค้างไปอยู่กับคีย์ใหม่ · ไม่มีของค้างไม่ใช่เรื่องผิด ย้ายไม่ได้จดไว้ รอบหน้าทำใหม่ทั้งเรื่อง
fn follow_work(work: &Path, old: &str, new: &str) {
    let from = work.join(old);
    if old == new || !from.is_dir() {
        return;
    }
    if let Err(e) = std::fs::rename(&from, work.join(new)) {
        actlog::note("ย้ายของที่ AI ทำค้างไม่ได้", &e.to_string());
    }
}

/// ผลของเรื่องหนึ่งเปลี่ยน
pub fn tell(app: &AppHandle, path: &str) {
    let _ = app.emit("film-hints", path);
}

pub fn tell_models(app: &AppHandle, models: &Models) {
    let _ = app.emit("film-hint-models", models.shown());
}

/// ออกเน็ตได้ไหมตามที่ผู้ใช้ตั้ง · สวิตช์เดียวกับคลังหนังผู้ใหญ่
pub fn net(app: &AppHandle) -> Result<Net, String> {
    let settings = app.state::<SettingsStore>();
    let set = settings.current.lock_or_recover();
    if !set.jav_online_enabled {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่ เปิดสวิตช์ก่อนแล้วโหลดใหม่".into());
    }
    Ok(Net {
        proxy: set.jav_proxy.clone(),
    })
}

/// เรื่องนี้คีย์อะไร ไฟล์ไหน กับเส้นแบ่งซีนที่ผู้ใช้แก้เอง
pub fn film_of(
    app: &AppHandle,
    desk: &Desk,
    path: &str,
    movie: Option<&str>,
) -> Result<(Film, Option<Vec<f64>>), String> {
    let film = scene::Desk::of(app)?.film(path, movie)?;
    let book = desk.keep.open(&film)?.book;
    let place = Place {
        movie: film.id,
        path: film.path,
        size: film.size,
        duration: film.duration,
        ..Place::default()
    };
    let key = book.key;
    Ok((Film { key, place }, book.cuts))
}

pub fn key_of(
    app: &AppHandle,
    desk: &Desk,
    path: &str,
    movie: Option<&str>,
) -> Result<String, String> {
    Ok(film_of(app, desk, path, movie)?.0.key)
}

/// ของนอกคิวตัวจริง
struct Shop(AppHandle);

impl Shop {
    fn jobs(&self) -> Arc<Jobs> {
        self.0.state::<Arc<Jobs>>().inner().clone()
    }

    fn look(
        &self,
        job: &HintJob,
        over: &dyn Fn() -> bool,
        progress: &dyn Fn(Progress),
    ) -> Result<(), Miss> {
        let broken = |why: String| Miss::Broken(why);
        let _open = reading(&job.path, "กำลังให้ AI ดูหนังเรื่องนี้");
        let desk = Desk::of(&self.0).map_err(broken)?;
        let tools = tools_dir(&self.0).map_err(broken)?;
        let (mut film, own) =
            film_of(&self.0, &desk, &job.path, job.movie.as_deref()).map_err(broken)?;
        if film.place.duration <= 0.0 {
            let head = head_of(&tools, Path::new(&film.place.path), PATIENCE)?;
            film.place.duration = head.duration;
        }
        let cuts = || {
            if let Some(own) = &own {
                return Ok(own.clone());
            }
            let site = Real::of(&self.0).map_err(Miss::Broken)?;
            let made = desk.maps.cuts(Path::new(&film.place.path), &*site, over);
            match made {
                Ok(cuts) => Ok(cuts
                    .iter()
                    .filter(|cut| cut.sure)
                    .map(|cut| cut.at)
                    .collect()),
                Err(Miss::Stopped) => Err(Miss::Stopped),
                // ไม่มีเส้นแบ่งซีนก็ยังแนะนำได้ แค่ขอบแม่นน้อยลง
                Err(why) => {
                    actlog::note("แบ่งซีนให้ AI ไม่ได้", &format!("{} {why:?}", job.title));
                    Ok(vec![])
                }
            }
        };
        let hints = &desk.hints;
        Kit {
            tools: &tools,
            models: &hints.models,
            notes: &hints.notes,
            pace: &hints.pace,
            work: &hints.work,
            over,
            cuts: &cuts,
            tell: progress,
            saved: &|| tell(&self.0, &job.path),
        }
        .run(&film, job.set)
    }
}

impl Host for Shop {
    fn busy(&self) -> Option<String> {
        let queue = self.0.try_state::<Arc<vencode::queue::Queue>>()?;
        queue
            .view()
            .running
            .then(|| "กำลังแปลงวิดีโออยู่ แปลงเสร็จแล้วเริ่มให้เอง".into())
    }

    fn closing(&self) -> bool {
        self.jobs().cancelled()
    }

    fn hold(&self) -> Box<dyn Any> {
        let awake = keepawake::Builder::default()
            .idle(true)
            .reason("AI กำลังดูหนังเพื่อแนะนำแท็ก")
            .app_name("Medikammer")
            .create()
            .inspect_err(|e| actlog::note("กันเครื่องหลับระหว่าง AI ดูหนังไม่ได้", &e.to_string()));
        Box::new((self.jobs().start(), awake.ok()))
    }

    fn changed(&self, queue: &HintQueue) {
        let _ = self.0.emit("film-hint-queue", queue);
    }

    fn work(
        &self,
        job: &HintJob,
        over: &dyn Fn() -> bool,
        tell: &dyn Fn(Progress),
    ) -> Result<(), Miss> {
        let done = self.look(job, over, tell);
        let (what, why) = match &done {
            Ok(()) => ("AI ดูหนังเสร็จ", String::new()),
            Err(Miss::Stopped) => ("พักให้ AI ดูหนัง", String::new()),
            Err(why) => ("AI ดูหนังไม่สำเร็จ", format!(" · {why:?}")),
        };
        actlog::note(what, &format!("{}{why}", job.title));
        done
    }

    fn dropped(&self, job: &HintJob) {
        let Ok(desk) = Desk::of(&self.0) else {
            return;
        };
        // หาไฟล์หนังไม่เจอแล้ว ของที่ทำค้างไม่กี่ร้อยกิโลไบต์ปล่อยไว้ได้
        if let Ok(key) = key_of(&self.0, &desk, &job.path, job.movie.as_deref()) {
            let _ = std::fs::remove_dir_all(desk.hints.work.join(key));
        }
    }
}

/// โหลดโมเดลเบื้องหลังจนหมดรายการ
pub fn fetch_models(app: AppHandle, desk: Arc<Desk>, net: Net) {
    std::thread::spawn(move || {
        let jobs = app.state::<Arc<Jobs>>().inner().clone();
        // กำลังโหลดอยู่ ปิดโปรแกรมต้องถามก่อน ส่วนที่โหลดมาแล้วโหลดต่อได้
        let _open = jobs.start();
        let models = &desk.hints.models;
        let moved = || tell_models(&app, models);
        if let Err(why) = models.run(&net, &|| jobs.cancelled(), &moved) {
            actlog::note("โหลดโมเดลของ AI ไม่สำเร็จ", &why);
            let _ = app.emit("film-hint-failed", why);
        }
        tell_models(&app, models);
    });
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
