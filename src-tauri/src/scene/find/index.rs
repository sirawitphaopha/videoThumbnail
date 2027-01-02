//! ดัชนีบทพูดของทุกเรื่อง ค้นได้ระหว่างที่ยังอ่านไม่ครบ (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
//! สองเธรด ตัวหนึ่งอ่านทีละเรื่องไปเรื่อย ๆ และพักเท่าเวลาที่ใช้ อีกตัวอ่านเฉพาะเรื่องที่คนกำลังรอ เรื่องที่ถามจึงไม่ต่อคิวหลังคลังทั้งคลัง
//! รายชื่อหนังกับคลังของแต่ละเรื่องถามใหม่ทุกครั้งที่ค้น เปลี่ยนป้ายคลังแล้วเรื่องนั้นหายจากอีกคลังทันที
//! ไฟล์เปลี่ยนหรือยังดูจากดิสก์ตอนถามเรื่องนั้น ตอนตัวเฝ้าโฟลเดอร์บอก ตอนอ่านโฟลเดอร์จบ และระหว่างค้นทุกเรื่องเป็นระยะ
use std::collections::{HashMap, HashSet};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use super::page::{self, Head};
use super::read::Told;
use super::shelf::{Entry, Shelf, Side};
use super::source::{Folder, Print};
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::scene::films::Film;

/// อ่านไม่ได้เพราะเครื่องแน่นหรือไดรฟ์ไม่ตอบ เว้นเท่านี้ก่อนลองใหม่
const RETRY: Duration = Duration::from_secs(60);
/// ค้นทุกเรื่องอยู่ ดูว่าไฟล์เปลี่ยนไหมไม่ถี่กว่านี้
const LOOK: Duration = Duration::from_secs(30);
/// ไม่ได้ค้นนานเท่านี้คืนแรม
const IDLE: Duration = Duration::from_secs(600);
/// พักหลังอ่านแต่ละเรื่องเท่าเวลาที่ใช้ ไม่เกินเท่านี้ โปรแกรมอื่นได้ใช้ดิสก์
const REST: Duration = Duration::from_secs(2);
const PAUSE: Duration = Duration::from_secs(60);
/// ไฟล์ที่กำลังถูกเขียนส่งข่าวมาเป็นร้อยครั้ง รวมดูครั้งเดียวต่อช่วงนี้
const GATHER: Duration = Duration::from_secs(1);
/// ไฟล์ที่ไม่อยู่บนชั้นจำไว้กี่เรื่อง
const GUESTS: usize = 8;

/// เหตุการณ์ scene-lines · ไม่มี path คือหนังเข้าหรือออกจากคลัง
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct News {
    pub adult: bool,
    pub path: Option<String>,
    pub done: usize,
    pub total: usize,
}

/// ของนอกที่ดัชนีใช้ เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    /// หนังทุกเรื่องบนชั้นตอนนี้ รู้แล้วว่าอยู่คลังไหน
    fn films(&self) -> Vec<Film>;
    /// Err คืออ่านไม่ได้ตอนนี้ ลองใหม่ได้
    fn read(&self, film: &Path, print: &Print) -> Result<Told, String>;
    fn tell(&self, news: News);
    /// กำลังย้ายที่เก็บข้อมูล เขียนตอนนี้แล้วไฟล์หาย
    fn paused(&self) -> bool;
    fn closing(&self) -> bool;
}

/// ที่ต้องไปดูว่าไฟล์เปลี่ยนไหม
#[derive(Default)]
struct Doubts {
    all: bool,
    folders: HashSet<PathBuf>,
}

impl Doubts {
    fn any(&self) -> bool {
        self.all || !self.folders.is_empty()
    }
}

pub(super) struct State {
    shelves: [Shelf; 3],
    doubts: Doubts,
    /// ดูทั้งคลังครั้งล่าสุด
    looked: Option<Instant>,
    /// ค้นครั้งล่าสุด
    pub(super) used: Instant,
}

impl State {
    pub(super) fn shelf(&mut self, side: Side) -> &mut Shelf {
        &mut self.shelves[side as usize]
    }

    /// ตัวเลขของไฟล์นอกชั้นเป็นของคลังที่คนกำลังเปิดอยู่ ตัวมันเองไม่นับ
    fn news(&mut self, adult: bool, path: Option<String>) -> News {
        let (done, total) = self.shelf(Side::of(adult)).count();
        News {
            adult,
            path,
            done,
            total,
        }
    }

    fn take(&mut self, asked: bool) -> Option<Job> {
        let wanted = |e: &Entry| {
            let fits = if asked { e.asked } else { !e.film.missing };
            e.head.is_none() && !e.busy && fits
        };
        for side in Side::ALL {
            let shelf = self.shelf(side);
            let found = shelf.all().find(|(_, e)| wanted(e));
            let Some(name) = found.map(|(name, _)| name.clone()) else {
                continue;
            };
            let file = shelf.file(&name);
            let entry = shelf.get(&name)?;
            entry.busy = true;
            return Some(Job {
                side,
                film: entry.film.clone(),
                name,
                file,
            });
        }
        None
    }
}

/// เรื่องที่กำลังอ่าน
struct Job {
    side: Side,
    name: String,
    film: Film,
    /// ไฟล์ดัชนี
    file: PathBuf,
}

pub struct Index {
    pub(super) world: Box<dyn World>,
    pub(super) state: Mutex<State>,
    /// ให้รายชื่อที่ถามทีหลังวางทีหลังเสมอ
    order: Mutex<()>,
    bell: Condvar,
}

impl Index {
    pub fn new(dir: &Path, world: Box<dyn World>) -> Self {
        let state = State {
            shelves: Side::ALL.map(|side| Shelf::new(dir.join(side.folder()))),
            doubts: Doubts::default(),
            looked: None,
            used: Instant::now(),
        };
        Self {
            world,
            state: Mutex::new(state),
            order: Mutex::default(),
            bell: Condvar::new(),
        }
    }

    /// ทำตลอดที่เปิดโปรแกรม
    pub fn begin(self: &Arc<Self>) {
        let index = self.clone();
        std::thread::spawn(move || {
            index.sync();
            index.tidy();
            let quick = index.clone();
            std::thread::spawn(move || {
                while !quick.world.closing() {
                    quick.step(true);
                }
            });
            index.library_changed();
            let mut synced = Instant::now();
            while !index.world.closing() {
                // อ่านทีละเรื่องติดกันเป็นพันเรื่อง ไม่ไล่คลังใหม่ทุกเรื่อง (BUGS ข้อ 1534)
                if synced.elapsed() >= REST || index.state.lock_or_recover().doubts.any() {
                    index.sync();
                    synced = Instant::now();
                }
                index.settle_doubts();
                std::thread::sleep(index.step(false).min(REST));
                index.save_memory(IDLE);
            }
        });
    }

    /// อ่านหนึ่งเรื่อง คืนเวลาที่ใช้ · ไม่มีเรื่องให้อ่าน รอจนมีคนเรียก
    pub(super) fn step(&self, asked: bool) -> Duration {
        let from = Instant::now();
        if self.world.paused() {
            std::thread::sleep(REST);
            return Duration::ZERO;
        }
        let mut state = self.state.lock_or_recover();
        if let Some(job) = state.take(asked) {
            drop(state);
            self.work(&job);
            return from.elapsed();
        }
        if !asked && state.doubts.any() {
            return GATHER;
        }
        drop(self.bell.wait_timeout(state, PAUSE));
        Duration::ZERO
    }

    fn work(&self, job: &Job) {
        let film = Path::new(&job.film.path);
        let folder = film.parent().and_then(Folder::open);
        let print = folder.and_then(|folder| folder.print(film));
        let gone = || "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string();
        let read = print.clone().ok_or_else(gone).and_then(|print| {
            let told = self.read(film, &print)?;
            let head = Head::new(print, &told);
            page::save(&job.file, &head, &told.lines)?;
            Ok(head)
        });
        let (head, again) = match read {
            Ok(head) => (head, None),
            Err(why) => {
                let head = Head::failed(print.unwrap_or_default(), why);
                (head, Some(Instant::now() + RETRY))
            }
        };
        // ที่ลองใหม่เองได้ไม่จด ไดรฟ์ถอดอยู่ครั้งเดียวได้บันทึกเป็นพันบรรทัด
        if again.is_none() && !head.why.is_empty() {
            actlog::note(
                "อ่านซับทำดัชนีบทพูดไม่ได้",
                &format!("{} {}", job.film.path, head.why),
            );
        }
        let mut state = self.state.lock_or_recover();
        let shelf = state.shelf(job.side);
        let Some(entry) = shelf.get(&job.name) else {
            // เรื่องนี้ออกจากคลังไประหว่างอ่าน
            shelf.toss(&job.file);
            return;
        };
        entry.head = Some(Arc::new(head));
        entry.again = again;
        entry.busy = false;
        entry.asked = false;
        let (adult, path) = (entry.film.adult, entry.film.path.clone());
        let news = state.news(adult, Some(path));
        drop(state);
        self.world.tell(news);
    }

    /// ซับแปลกแล้วตัวแกะล้ม นับเป็นอ่านไม่ได้ · ไม่กันไว้ เธรดที่อ่านหายไปเงียบ ๆ แล้วทุกเรื่องที่เหลือค้างว่ารออยู่
    fn read(&self, film: &Path, print: &Print) -> Result<Told, String> {
        let read = || self.world.read(film, print);
        catch_unwind(AssertUnwindSafe(read)).unwrap_or_else(|_| {
            let why = "โปรแกรมทำงานผิดพลาดตอนอ่านซับของเรื่องนี้";
            Ok(Told::failed(why.into()))
        })
    }

    pub fn ring(&self) {
        self.bell.notify_all();
    }

    /// ให้ตรงกับชั้นหนังตอนนี้
    pub(super) fn sync(&self) {
        let _one = self.order.lock_or_recover();
        let films = self.world.films();
        let mut state = self.state.lock_or_recover();
        let mut all = vec![];
        for adult in [false, true] {
            let mine = films.iter().filter(|film| film.adult == adult);
            if state.shelf(Side::of(adult)).sync(mine) {
                all.push(state.news(adult, None));
            }
        }
        drop(state);
        for news in all {
            self.world.tell(news);
            self.ring();
        }
    }

    /// คลังว่างอาจเป็นคลังที่อ่านไม่ได้รอบนี้ ไม่ลบดัชนีทิ้ง
    fn tidy(&self) {
        let mut state = self.state.lock_or_recover();
        state.shelf(Side::Guest).tidy();
        let [regular, adult] = [Side::Regular, Side::Adult].map(|side| state.shelf(side).count().1);
        if regular + adult > 0 {
            state.shelf(Side::Regular).tidy();
            state.shelf(Side::Adult).tidy();
        }
    }

    /// อ่านโฟลเดอร์จบ หนังเรื่องไหนเปลี่ยนไปบ้างยังไม่รู้
    pub fn library_changed(&self) {
        self.state.lock_or_recover().doubts.all = true;
        self.ring();
    }

    /// ไฟล์หนังหรือไฟล์ซับนี้เปลี่ยน
    pub fn touched(&self, file: &Path) {
        if let Some(folder) = file.parent() {
            let mut state = self.state.lock_or_recover();
            state.doubts.folders.insert(folder.into());
            self.ring();
        }
    }

    /// ค้นทุกเรื่องอยู่ แอบดูทั้งคลังเป็นระยะ
    pub(super) fn look_around(&self) {
        let mut state = self.state.lock_or_recover();
        if state.looked.is_none_or(|at| at.elapsed() >= LOOK) {
            state.looked = Some(Instant::now());
            state.doubts.all = true;
            self.ring();
        }
    }

    pub(super) fn settle_doubts(&self) {
        let Doubts { all, folders } = std::mem::take(&mut self.state.lock_or_recover().doubts);
        if all {
            self.check(|film| !film.missing);
        } else if !folders.is_empty() {
            let inside = |film: &Film| Path::new(&film.path).parent().map(Path::to_path_buf);
            self.check(|film| inside(film).is_some_and(|dir| folders.contains(&dir)));
        }
    }

    /// เทียบกับไฟล์จริง · เรื่องที่เปลี่ยนเลิกขึ้นในผลทันที แล้วรออ่านใหม่
    /// หนังที่ยังถูกเขียนอยู่ (โหลดค้างทั้งคืน) ใช้ของเดิมไปก่อน กลับมาดูใหม่เอง ไม่อ่านวนทุกวินาที
    pub(super) fn check(&self, which: impl Fn(&Film) -> bool) {
        let mut known = vec![];
        let mut state = self.state.lock_or_recover();
        for side in Side::ALL {
            for (name, entry) in state.shelf(side).all().filter(|(_, e)| which(&e.film)) {
                if let Some(head) = &entry.head {
                    let path = PathBuf::from(&entry.film.path);
                    known.push((side, name.clone(), path, head.clone(), entry.again));
                }
            }
        }
        drop(state);
        let mut writing = HashSet::new();
        let mut folders: HashMap<PathBuf, Option<Folder>> = HashMap::new();
        for (side, name, film, head, again) in known {
            let Some(dir) = film.parent() else { continue };
            let folder = folders
                .entry(dir.into())
                .or_insert_with_key(|dir| Folder::open(dir));
            // ไดรฟ์ถอดอยู่ บทพูดที่อ่านไว้ยังใช้ได้
            let Some(print) = folder.as_ref().and_then(|folder| folder.print(&film)) else {
                continue;
            };
            if print.film != head.print.film && print.film.is_new() {
                writing.insert(dir.to_path_buf());
                continue;
            }
            if print != head.print || again.is_some_and(|at| Instant::now() >= at) {
                self.forget(side, &name, &head);
            }
        }
        self.state.lock_or_recover().doubts.folders.extend(writing);
    }

    /// เลิกใช้หัวนี้แล้วรออ่านใหม่ · มีคนอ่านใหม่ไปก่อนแล้วไม่แตะ
    pub(super) fn forget(&self, side: Side, name: &str, head: &Arc<Head>) {
        let mut state = self.state.lock_or_recover();
        let Some(entry) = state.shelf(side).get(name) else {
            return;
        };
        if !entry
            .head
            .as_ref()
            .is_some_and(|now| Arc::ptr_eq(now, head))
        {
            return;
        }
        entry.forget();
        let (adult, path) = (entry.film.adult, entry.film.path.clone());
        let news = state.news(adult, Some(path));
        drop(state);
        self.world.tell(news);
        self.ring();
    }

    /// คนกำลังรอเรื่องนี้ · คืนว่าอยู่ตรงไหนของดัชนี ไม่อยู่บนชั้นรับเป็นไฟล์ที่เปิดดูอยู่ · เรื่องของอีกคลังได้ None
    pub(super) fn ask(&self, path: &str, adult: bool) -> Option<(Side, String)> {
        let mut state = self.state.lock_or_recover();
        if state.shelf(Side::of(!adult)).at(path).is_some() {
            return None;
        }
        let on_shelf = state.shelf(Side::of(adult)).at(path).is_some();
        let side = if on_shelf {
            Side::of(adult)
        } else {
            Side::Guest
        };
        let shelf = state.shelf(side);
        if shelf.at(path).is_none() {
            shelf.host(guest(path, adult), GUESTS);
        }
        let name = shelf.at(path).map(|(name, _)| name.clone())?;
        let entry = shelf.get(&name)?;
        entry.film.adult = adult;
        entry.asked = entry.head.is_none();
        self.ring();
        Some((side, name))
    }

    /// ไม่ได้ค้นมานานเกินนี้ คืนแรมของข้อความที่ใช้เทียบ
    pub(super) fn save_memory(&self, idle: Duration) {
        let mut state = self.state.lock_or_recover();
        if state.used.elapsed() >= idle {
            for shelf in &mut state.shelves {
                shelf.all_mut().for_each(|(_, entry)| entry.folded = None);
            }
        }
    }
}

fn guest(path: &str, adult: bool) -> Film {
    let title = Path::new(path).file_stem().unwrap_or_default();
    Film {
        id: None,
        path: path.into(),
        size: 0,
        duration: 0.0,
        title: title.to_string_lossy().into(),
        adult,
        missing: false,
    }
}

#[cfg(test)]
#[path = "index_tests.rs"]
mod tests;
