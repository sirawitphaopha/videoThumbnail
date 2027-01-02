//! ของที่คำสั่งของฉากใช้ร่วมกันตลอดที่เปิดโปรแกรม กับการประกอบคำตอบให้หน้าจอ (BUGS ข้อ 1112)
//! ถามคลังหนังทุกครั้งที่หน้าจอขอรายการ ฉากจึงต่อกับไฟล์ที่ย้ายได้เองโดยไม่ต้องสั่ง · ต่อได้แล้วจดที่อยู่ใหม่ลงรายการ
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Listener, Manager};

use super::covers::{Covers, Job, Taken, World, pick};
use super::edit;
use super::films::{Film, Films, Home, Sought};
use super::head::head_of;
use super::key;
use super::saved::{Cover, SavedScene, Scene};
use super::shots::{Camera, Fit, Miss, Shot};
use super::store::Scenes;
use super::strip::Strip;
use super::tags::Words;
use super::wave::{Ear, Waves};
use crate::app::actlog;
use crate::app::javmeta::home_cmd::moving;
use crate::app::jobs::Jobs;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::app::tools::tools_dir;
use crate::vencode::shelf::presence::{Away, Presence, RealDisk};

/// หน้าจอรอรายการได้แค่นี้ ไดรฟ์ที่ตอบช้ากว่านี้บอกทีหลัง
const GLANCE: Duration = Duration::from_millis(500);
/// เครื่องแน่นหรือไฟล์ไม่อยู่ เว้นเท่านี้ก่อนทำหน้าปกใหม่
const PAUSE: Duration = Duration::from_secs(60);
/// ถอดภาพหนึ่งรอบ เครื่องที่ encode เต็มทุกคอร์ช้ากว่าปกติหลายเท่า
const PATIENCE: Duration = Duration::from_secs(60);
/// หน้าปกยาวสุดด้านละ
const COVER: u32 = 640;

/// ฉากของเรื่องไหน ไม่มีทั้งสองคือทุกเรื่อง
#[derive(Default)]
pub struct Of {
    pub movie: Option<String>,
    pub path: Option<String>,
}

impl Of {
    /// ฉากของเรื่องที่ขอเรียงตามเวลาในเรื่อง · ทุกเรื่องเรียงที่จำล่าสุดก่อน
    fn pick(&self, pairs: &mut Vec<(Scene, Home)>) {
        if self.movie.is_none() && self.path.is_none() {
            pairs.sort_by_key(|(scene, _)| std::cmp::Reverse(scene.made));
            return;
        }
        let asked = self.path.as_deref().map(key);
        pairs.retain(|(_, home)| {
            let id = home.film.and_then(|film| film.id.as_ref());
            (id.is_some() && id == self.movie.as_ref()) || asked == Some(key(&home.path))
        });
        pairs.sort_by(|(a, _), (b, _)| a.span.from.total_cmp(&b.span.from));
    }
}

#[derive(Serialize)]
pub struct Page {
    items: Vec<SavedScene>,
    /// อ่าน scenes.json ไม่ได้เพราะอะไร
    broken: Option<String>,
    /// ใช้ฉบับสำรองที่เก่ากว่าอยู่
    aged: Option<String>,
}

pub struct Desk {
    app: AppHandle,
    pub scenes: Scenes,
    pub covers: Covers,
    pub strip: Strip,
    pub waves: Arc<Waves>,
    pub ear: Arc<dyn Ear>,
    presence: Arc<Presence>,
    /// คลังเปลี่ยน ยังไม่ได้ต่อฉากใหม่
    stale: AtomicBool,
}

impl Desk {
    /// ตัวเดียวทั้งโปรแกรม สร้างครั้งแรกที่ใช้
    pub fn of(app: &AppHandle) -> Result<Arc<Self>, String> {
        if let Some(desk) = app.try_state::<Arc<Self>>() {
            return Ok(desk.inner().clone());
        }
        let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        let late = app.clone();
        let ear = Listening {
            app: app.clone(),
            tools: tools_dir(app)?,
        };
        let desk = Arc::new(Self {
            app: app.clone(),
            scenes: Scenes::new(data.join("scenes.json")),
            covers: Covers::new(local.join("scene-covers"), PAUSE),
            strip: Strip::new(local.join("previews").join("scene-strip")),
            waves: Arc::new(Waves::new(local.join("scene-wave"))),
            ear: Arc::new(ear),
            presence: Presence::new(Box::new(RealDisk), Box::new(move || tell(&late))),
            stale: AtomicBool::new(true),
        });
        // เรียกพร้อมกันสองทาง ตัวที่มาทีหลังถูกทิ้ง ทุกคนได้ตัวเดียวกัน
        if app.manage(desk.clone()) {
            desk.begin();
        }
        Ok(app.state::<Arc<Self>>().inner().clone())
    }

    fn begin(self: Arc<Self>) {
        let desk = self.clone();
        // อ่านโฟลเดอร์จบ เรื่องที่ย้ายหรือกลับมาต่อกับฉากได้แล้ว
        self.app
            .listen("scan-finished", move |_| desk.library_changed());
        let desk = self.clone();
        // ระหว่างอ่านโฟลเดอร์มาทีละเรื่องเป็นพันครั้ง รอตอนจบทีเดียว
        self.app.listen("movie-updated", move |_| {
            if !desk.library().is_scanning() {
                desk.library_changed();
            }
        });
        std::thread::spawn(move || {
            // ที่เก็บรูปย้ายไปไดรฟ์ที่หลับอยู่ได้ จึงไม่ทำตอนเปิดหน้าต่าง
            self.covers.tidy(&self.scenes);
            self.covers.run(&self.scenes, &*self);
        });
    }

    fn library_changed(&self) {
        self.stale.store(true, Ordering::SeqCst);
        self.covers.ring();
    }

    fn library(&self) -> Arc<LibraryStore> {
        self.app.state::<Arc<LibraryStore>>().inner().clone()
    }

    pub fn films(&self) -> Films {
        let library = self.library();
        let set = self
            .app
            .state::<SettingsStore>()
            .current
            .lock_or_recover()
            .clone();
        // ตัวอ่านโฟลเดอร์จดเรื่องที่หายก่อนเปลี่ยนคลัง อ่านตามลำดับนี้แล้วไม่มีจังหวะที่เรื่องหนึ่งไม่อยู่ทั้งสองที่
        // ถือทีละล็อก และไม่คัดลอกคลังทั้งก้อน (BUGS ข้อ 1534)
        let films = Films::of(&library.movies.lock_peek(), &set);
        films.with_gone(&library.parked.lock_peek())
    }

    fn look(&self, places: HashSet<PathBuf>) -> HashMap<PathBuf, Away> {
        self.presence.look(places, GLANCE)
    }

    fn homes<'a>(&self, films: &'a Films, scenes: &[Scene]) -> Vec<Home<'a>> {
        films.homes(scenes, &|places| self.look(places))
    }

    /// ไฟล์ที่หน้าจอเปิดอยู่ บนชั้นหรือไม่ก็ได้ · ความยาวที่คลังไม่รู้อ่านจากไฟล์
    pub fn film(&self, path: &str, movie: Option<&str>) -> Result<Film, String> {
        let one = self.films_at([(path, movie)]).pop();
        one.unwrap_or_else(|| Err(GONE.into()))
    }

    /// หลายไฟล์พร้อมกัน ลำดับเดิม · ตั้งตารางของคลังครั้งเดียว เดิมเลือกทั้งชั้นแล้วตั้งใหม่ทุกเรื่อง รอเป็นนาที (BUGS ข้อ 1526)
    pub fn films_at<'a>(
        &self,
        wanted: impl IntoIterator<Item = (&'a str, Option<&'a str>)>,
    ) -> Vec<Result<Film, String>> {
        let mut films = self.films();
        let one = |(path, movie): (&str, Option<&str>)| {
            let file = std::fs::metadata(path).map_err(|_| GONE)?;
            films.welcome(path, file.len());
            let mut film = films.of_file(movie, path).cloned().ok_or(GONE)?;
            if film.duration <= 0.0
                && let Ok(head) = head_of(&tools_dir(&self.app)?, Path::new(path), PATIENCE)
            {
                film.duration = head.duration;
            }
            Ok(film)
        };
        wanted.into_iter().map(one).collect()
    }

    /// ไฟล์ที่จำไว้อยู่ไหนตอนนี้ กับหาเจอไหม ลำดับตรงกับ sought
    pub fn whereabouts(&self, sought: &[Sought]) -> Vec<(Option<Film>, String, bool)> {
        let films = self.films();
        let homes = films.find(sought, &|places| self.look(places));
        let away = self.look(homes.iter().map(|home| PathBuf::from(&home.path)).collect());
        let spot = |home: Home| {
            let here = is_here(&away, &home);
            (home.film.cloned(), home.path, here)
        };
        homes.into_iter().map(spot).collect()
    }

    /// จดที่อยู่ใหม่ของเรื่องที่ย้าย ต่อได้แล้วครั้งหนึ่งย้ายอีกก็ยังตามได้
    fn follow(&self, scenes: &[Scene], homes: &[Home]) {
        let pairs = scenes.iter().zip(homes);
        let moved = |(scene, home): &(&Scene, &Home)| {
            let mut next = (*scene).clone();
            edit::follow(&mut next, home);
            next != **scene
        };
        let moved: Vec<_> = pairs.filter(moved).collect();
        if moved.is_empty() {
            return;
        }
        let noted = self.scenes.edit(|all| {
            for (scene, home) in &moved {
                if let Ok(scene) = edit::find(all, &scene.id) {
                    edit::follow(scene, home);
                }
            }
            Ok(())
        });
        match noted {
            Ok(_) => tell(&self.app),
            Err(why) => actlog::note("จดที่อยู่ใหม่ของฉากไม่ได้", &why),
        }
    }

    /// ทุกฉากกับเรื่องของมันตอนนี้
    fn all<'a>(&self, films: &'a Films) -> Result<Vec<(Scene, Home<'a>)>, String> {
        let scenes = self.scenes.read(<[Scene]>::to_vec)?;
        let homes = self.homes(films, &scenes);
        self.follow(&scenes, &homes);
        Ok(scenes.into_iter().zip(homes).collect())
    }

    /// คำที่ใช้กับฉากของคลังนี้
    pub fn words(&self, adult: bool) -> Result<Words, String> {
        let films = self.films();
        let mut scenes = vec![];
        for (mut scene, home) in self.all(&films)? {
            edit::follow(&mut scene, &home);
            scenes.push(scene);
        }
        Ok(Words::of(&scenes, adult))
    }

    pub fn page(&self, of: &Of) -> Page {
        let mut films = self.films();
        if let Some(path) = &of.path
            && let Ok(file) = std::fs::metadata(path)
        {
            films = films.with_guest(path, file.len());
        }
        let mut pairs = match self.all(&films) {
            Ok(pairs) => pairs,
            Err(why) => {
                return Page {
                    items: vec![],
                    broken: Some(why),
                    aged: None,
                };
            }
        };
        of.pick(&mut pairs);
        Page {
            items: self.views(pairs),
            broken: None,
            aged: self.scenes.aged(),
        }
    }

    /// คำตอบของคำสั่งที่แก้หรือลบ
    pub fn show(&self, scenes: Vec<Scene>) -> Vec<SavedScene> {
        let films = self.films();
        let homes = self.homes(&films, &scenes);
        self.views(scenes.into_iter().zip(homes).collect())
    }

    fn views(&self, pairs: Vec<(Scene, Home)>) -> Vec<SavedScene> {
        let places = pairs.iter().map(|(_, home)| PathBuf::from(&home.path));
        let away = self.look(places.collect());
        let shown = |(scene, home): (Scene, Home)| {
            let here = is_here(&away, &home);
            let flaw = self.covers.flaw(&scene);
            SavedScene {
                flaw,
                ..view(scene, home, here, self.covers.dir())
            }
        };
        pairs.into_iter().map(shown).collect()
    }
}

fn is_here(away: &HashMap<PathBuf, Away>, home: &Home) -> bool {
    match away.get(Path::new(&home.path)) {
        Some(Away::No) => true,
        Some(Away::Gone | Away::Drive) => false,
        // ไดรฟ์ที่ยังไม่ตอบเชื่อผลอ่านโฟลเดอร์ครั้งล่าสุดไปก่อน ตอบทีหลังแล้วส่งเหตุการณ์ให้ถามใหม่
        Some(Away::Slow) | None => home.film.is_none_or(|film| !film.missing),
    }
}

/// กล้องของหน้าปก ทำเบื้องหลัง
pub fn camera<'a>(tools: &'a Path, film: &'a Path, stop: &'a dyn Fn() -> bool) -> Camera<'a> {
    Camera {
        tools,
        film,
        fit: Fit::Long(COVER),
        quality: 3,
        hurry: false,
        stop,
        patience: PATIENCE,
    }
}

/// หน้าปกเปลี่ยนไม่ได้ระหว่างย้ายที่เก็บข้อมูล รูปที่เขียนตอนนี้จะค้างอยู่ที่เดิม
pub fn settled() -> Result<(), String> {
    if moving() {
        return Err("กำลังย้ายที่เก็บข้อมูลอยู่ รอให้เสร็จก่อน".into());
    }
    Ok(())
}

pub fn tell(app: &AppHandle) {
    let _ = app.emit("scenes", ());
}

/// ในไฟล์เก็บเลขเรื่องล่าสุดไว้ใช้ต่อกลับ หน้าจอได้เฉพาะเลขที่อยู่บนชั้นจริง
pub fn view(mut scene: Scene, home: Home, here: bool, covers: &Path) -> SavedScene {
    edit::follow(&mut scene, &home);
    let known = scene.movie.clone();
    if home.film.is_none_or(|film| film.id.is_none()) {
        scene.movie = None;
    }
    if let Some(cover) = &mut scene.cover {
        cover.path = covers.join(&cover.path).to_string_lossy().to_string();
    }
    // รูปที่หายไปและกำลังทำใหม่ ไม่ขึ้นเป็นรูปแตก
    let lost = |cover: &mut Cover| cover.stale && !Path::new(&cover.path).is_file();
    scene.cover.take_if(lost);
    SavedScene {
        scene,
        known,
        here,
        unsure: home.unsure,
        flaw: None,
    }
}

const GONE: &str = "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่";

impl World for Desk {
    fn films(&self, scenes: &[Scene]) -> Vec<PathBuf> {
        let films = self.films();
        let homes = self.homes(&films, scenes).into_iter();
        homes.map(|home| home.path.into()).collect()
    }

    fn shoot(&self, job: &Job, stop: &dyn Fn() -> bool) -> Result<Taken, Miss> {
        let tools = tools_dir(&self.app).map_err(Miss::Broken)?;
        let camera = camera(&tools, &job.film, stop);
        let shot: Shot = match job.at {
            Some(at) => {
                let roll = camera.take(&[at])?;
                let shot = roll.at(at).cloned();
                shot.ok_or_else(|| Miss::Broken("ถอดภาพเฟรมที่เลือกไว้ไม่ได้".into()))?
            }
            None => pick::best(&camera, &job.span)?,
        };
        let head = head_of(&tools, &job.film, PATIENCE)?;
        Ok(Taken {
            shot,
            duration: job.measure.then_some(head.duration),
        })
    }

    fn paused(&self) -> bool {
        moving()
    }

    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }

    fn before_round(&self) {
        if !self.stale.swap(false, Ordering::SeqCst) {
            return;
        }
        if let Ok(scenes) = self.scenes.read(<[Scene]>::to_vec) {
            let films = self.films();
            self.follow(&scenes, &self.homes(&films, &scenes));
        }
    }

    fn changed(&self) {
        tell(&self.app);
    }
}

struct Listening {
    app: AppHandle,
    tools: PathBuf,
}

impl Ear for Listening {
    fn tools(&self) -> &Path {
        &self.tools
    }

    fn closing(&self) -> bool {
        self.app.state::<Arc<Jobs>>().cancelled()
    }

    fn heard(&self, film: &Path) {
        let _ = self.app.emit("scene-wave", film.to_string_lossy());
    }
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
