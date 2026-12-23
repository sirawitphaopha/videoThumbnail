//! เก็บปกเต็มทีละเรื่องเบื้องหลัง (BUGS ข้อ 1105 · รายงานข้อ 14.11.5)
//! เครื่องมือรันความสำคัญต่ำสุด หยุดภายในหนึ่งในสิบวินาทีเมื่อมีงานอื่นหรือกำลังอ่านชั้น แล้วทำต่อเมื่อว่าง
//! จดรายการทุกสิบเรื่อง ปิดโปรแกรมกลางทางเสียแค่ชุดที่ทำค้าง เปิดใหม่ทำต่อจากที่จดไว้
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::MutexGuard;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

use super::super::super::Ctx;
use super::extract::{PART, Pulled, pull};
use super::{Covers, Kept, KeptFilm, Wanted, encoded_id};
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;

/// ของนอกที่ตัวเก็บต้องถาม เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    fn wanted(&self) -> Result<Vec<Wanted>, String>;
    /// มีงานที่ควรได้เครื่องกับดิสก์ก่อน เช่น encode กำลังแปลง หรือกำลังอ่านชั้น
    fn busy(&self) -> bool;
    fn closing(&self) -> bool;
    fn tools(&self) -> Result<PathBuf, String>;
    /// ที่ว่างของไดรฟ์ที่โฟลเดอร์นี้อยู่
    fn free(&self, dir: &Path) -> u64;
    /// ได้ปกของไฟล์ที่แปลงแล้วเพิ่ม
    fn covered(&self);
}

/// เปิดโปรแกรมใหม่ ๆ เครื่องยุ่งอยู่แล้ว
const FIRST: Duration = Duration::from_secs(60);
/// ครบทุกเรื่องแล้วกลับมาดูว่ามีเรื่องใหม่ไหม
const AGAIN: Duration = Duration::from_secs(300);
const BUSY: Duration = Duration::from_secs(1);
/// พักระหว่างเรื่อง ดิสก์ลูกเดียวกันยังเปิดหนังได้ลื่น
const BREATH: Duration = Duration::from_millis(100);
/// เรื่องหนึ่งปกติไม่ถึงสองวินาที ช้ากว่านี้คือไดรฟ์มีปัญหา
pub(super) const MOST: Duration = Duration::from_secs(120);
const BATCH: usize = 10;
/// ปกของคลังพันเรื่องรวมกันได้หลาย GB · ไดรฟ์ที่เก็บเหลือน้อยกว่านี้ไม่เก็บเพิ่ม
const SPARE: u64 = 2 << 30;

/// ถามว่าต้องหยุดหรือยัง
type Halt<'a> = &'a (dyn Fn() -> bool + Sync);

#[derive(Debug, PartialEq)]
pub(super) enum Round {
    /// ครบแล้ว หรือปิดการเก็บไว้
    Done,
    /// หยุดให้งานอื่น
    Stopped,
}

/// ทำตลอดที่เปิดโปรแกรม เรียกในเธรดของตัวเอง
pub fn run(covers: &Covers, world: &dyn World) {
    covers.recover();
    covers.rest(FIRST);
    while !world.closing() {
        let pause = match covers.round(world) {
            Ok(Round::Done) => AGAIN,
            Ok(Round::Stopped) => BUSY,
            Err(why) => {
                covers.trouble_is(Some(why));
                AGAIN
            }
        };
        covers.rest(pause);
    }
}

/// คำสั่งของหน้าจอถือที่เก็บไว้ ตัวเก็บหยุดให้ก่อนแล้วทำต่อเอง
pub(super) struct Held<'a> {
    covers: &'a Covers,
    _turn: MutexGuard<'a, ()>,
}

impl Drop for Held<'_> {
    fn drop(&mut self) {
        self.covers.waiting.fetch_sub(1, Ordering::SeqCst);
    }
}

impl KeptFilm {
    /// ดึงแล้วและไฟล์ยังไม่เปลี่ยน · รูปถูกลบไปต้องดึงใหม่
    fn settled(&self, film: &Wanted, pictures: &HashMap<String, u64>) -> bool {
        let same_file = self.size == film.size && self.mtime == film.mtime;
        same_file && self.covers.iter().all(|c| pictures.contains_key(&c.file))
    }
}

impl Covers {
    pub(super) fn hold(&self) -> Held<'_> {
        self.waiting.fetch_add(1, Ordering::SeqCst);
        Held {
            covers: self,
            _turn: self.turn.lock_or_recover(),
        }
    }

    /// เหตุที่เก็บต่อไม่ได้ เหตุเดิมไม่จดซ้ำทุกรอบ
    pub fn trouble_is(&self, why: Option<String>) {
        let mut now = self.trouble.lock_or_recover();
        if let Some(why) = why.as_ref().filter(|_| *now != why) {
            actlog::note("เก็บปกขนาดเต็มไม่ได้", why);
        }
        *now = why;
    }

    fn rest(&self, limit: Duration) {
        let rung = self.rung.lock_or_recover();
        if let Ok((mut rung, _)) = self.bell.wait_timeout_while(rung, limit, |rung| !*rung) {
            *rung = false;
        }
    }

    /// เปิดแล้วเริ่มเก็บทันที เรื่องที่เคยดึงไม่ได้ลองใหม่ด้วย
    pub fn switch(&self, on: bool) -> Result<(), String> {
        let _held = self.hold();
        self.change(|kept| {
            kept.off = !on;
            for film in kept.films.iter_mut().filter(|f| on && f.failed.is_some()) {
                film.failed = None;
                film.size = 0;
            }
        })?;
        self.slow.lock_or_recover().clear();
        *self.rung.lock_or_recover() = on;
        self.bell.notify_all();
        Ok(())
    }

    pub(super) fn change(&self, edit: impl FnOnce(&mut Kept)) -> Result<(), String> {
        jsonfile::update(&self.index(), edit)
    }

    /// เรื่องที่ยังไม่ได้เก็บ ไม่นับไฟล์ที่ตอนนี้อ่านไม่ได้
    pub(super) fn to_do(
        &self,
        wanted: Vec<Wanted>,
        kept: &Kept,
        pictures: &HashMap<String, u64>,
    ) -> Vec<Wanted> {
        let known: HashMap<&str, &KeptFilm> =
            kept.films.iter().map(|f| (f.id.as_str(), f)).collect();
        let absent = self.absent.lock_or_recover();
        let slow = self.slow.lock_or_recover();
        let settled = |w: &Wanted| {
            let film = known.get(w.id.as_str());
            film.is_some_and(|f| f.settled(w, pictures))
        };
        let mut wanted = wanted;
        wanted.retain(|w| !absent.contains(&w.id) && !slow.contains(&w.id) && !settled(w));
        wanted
    }

    /// ไล่เก็บจนครบหรือจนมีงานอื่นมา
    pub(super) fn round(&self, world: &dyn World) -> Result<Round, String> {
        if self.hush(world) {
            return Ok(Round::Stopped);
        }
        let kept = self.kept()?;
        if kept.off {
            return Ok(Round::Done);
        }
        // ไดรฟ์ที่ถอดอยู่รอบก่อนอาจเสียบกลับแล้ว
        self.absent.lock_or_recover().clear();
        let to_do = self.to_do(world.wanted()?, &kept, &self.pictures());
        if to_do.is_empty() {
            self.trouble_is(None);
            return Ok(Round::Done);
        }
        let tools = self.ready(world)?;
        for films in to_do.chunks(BATCH) {
            self.room(world)?;
            if self.batch(films, &tools, world)? == Round::Stopped {
                return Ok(Round::Stopped);
            }
            self.trouble_is(None);
        }
        Ok(Round::Done)
    }

    /// เก็บเรื่องพวกนี้เดี๋ยวนี้ ไม่รอให้งานอื่นว่าง · ปิดการเก็บไว้ก็ไม่ทำ
    pub fn now(&self, films: Vec<Wanted>, world: &dyn World) -> Result<(), String> {
        let made = {
            let _held = self.hold();
            let kept = self.kept()?;
            let to_do = self.to_do(films, &kept, &self.pictures());
            if kept.off || to_do.is_empty() {
                return Ok(());
            }
            let tools = self.ready(world)?;
            self.gather(&to_do, &tools, &|| world.closing())?.1
        };
        if made {
            world.covered();
        }
        Ok(())
    }

    fn ready(&self, world: &dyn World) -> Result<PathBuf, String> {
        self.room(world)?;
        std::fs::create_dir_all(self.dir()).map_err(|e| format!("สร้างโฟลเดอร์ปกขนาดเต็มไม่ได้ {e}"))?;
        world.tools()
    }

    fn room(&self, world: &dyn World) -> Result<(), String> {
        if world.free(self.dir()) < SPARE {
            return Err("ไดรฟ์ที่เก็บปกขนาดเต็มเหลือที่ว่างไม่ถึง 2 GB จึงหยุดเก็บไว้ก่อน".into());
        }
        Ok(())
    }

    fn hush(&self, world: &dyn World) -> bool {
        self.waiting.load(Ordering::SeqCst) > 0 || world.busy() || world.closing()
    }

    fn batch(&self, films: &[Wanted], tools: &Path, world: &dyn World) -> Result<Round, String> {
        let (end, made) = {
            let _turn = self.turn.lock_or_recover();
            self.gather(films, tools, &|| self.hush(world))?
        };
        if made {
            world.covered();
        }
        Ok(end)
    }

    /// ดึงแล้วจดหนึ่งชุด ผู้เรียกถือ turn อยู่ · ค่าที่สองคือได้ปกของไฟล์ที่แปลงแล้วเพิ่มไหม
    fn gather(&self, films: &[Wanted], tools: &Path, halt: Halt) -> Result<(Round, bool), String> {
        let mut end = Round::Done;
        let mut got = vec![];
        for film in films {
            let Some(kept) = self.one(film, tools, halt) else {
                end = Round::Stopped;
                break;
            };
            got.extend(kept);
            std::thread::sleep(BREATH);
        }
        if !got.is_empty() {
            self.record(&got)?;
        }
        let made = encoded_id("");
        Ok((end, got.iter().any(|f| f.id.starts_with(&made))))
    }

    fn record(&self, got: &[KeptFilm]) -> Result<(), String> {
        let ids: HashSet<&str> = got.iter().map(|f| f.id.as_str()).collect();
        self.change(|kept| {
            let mut old: HashMap<String, KeptFilm> = HashMap::new();
            kept.films.retain(|f| {
                let stays = !ids.contains(f.id.as_str());
                if !stays {
                    old.insert(f.id.clone(), f.clone());
                }
                stays
            });
            for film in got {
                let mut film = film.clone();
                // รอบนี้ดึงไม่ได้ ปกที่เคยดึงได้ยังใช้ต่อ
                if film.failed.is_some()
                    && let Some(before) = old.remove(&film.id)
                {
                    film.covers = before.covers;
                }
                kept.films.push(film);
            }
        })
    }

    /// หนังหนึ่งเรื่อง · None คือถูกขอให้หยุด · Some(None) คือตอนนี้อ่านไฟล์ไม่ได้ ข้ามไปก่อน
    fn one(&self, film: &Wanted, tools: &Path, halt: Halt) -> Option<Option<KeptFilm>> {
        if halt() {
            return None;
        }
        let started = Instant::now();
        let stop = || halt() || started.elapsed() > self.patience;
        let cx = Ctx {
            tools,
            work: self.dir(),
            user_encoders: self.dir(),
            priority: "idle",
            expect: None,
            stop: &stop,
            emit: &|_| {},
        };
        let pulled = if film.path.is_file() {
            pull(&cx, &film.path)
        } else {
            Err("หาไฟล์ไม่เจอ".into())
        };
        let (covers, failed) = match pulled {
            Ok(Pulled::Covers(covers)) => (covers, None),
            Ok(Pulled::Stopped) if halt() => return None,
            // เครื่องที่งานอื่นใช้เต็มก็ช้าได้ ไม่ใช่ว่าปกเสีย เปิดโปรแกรมครั้งหน้าลองใหม่
            Ok(Pulled::Stopped) => {
                self.slow.lock_or_recover().insert(film.id.clone());
                return Some(None);
            }
            // ไดรฟ์ถอดหรือไฟล์ถูกย้ายระหว่างอ่าน ไม่ใช่ว่าดึงไม่ได้
            Err(_) if !film.path.is_file() => {
                self.absent.lock_or_recover().insert(film.id.clone());
                return Some(None);
            }
            Err(why) => (vec![], Some(why)),
        };
        Some(Some(KeptFilm {
            id: film.id.clone(),
            path: film.path.to_string_lossy().to_string(),
            size: film.size,
            mtime: film.mtime,
            covers,
            failed,
        }))
    }

    /// ของค้างจากรอบที่โปรแกรมถูกปิดกลางทาง รูปที่ดึงไม่เสร็จลบทิ้ง รูปที่กำลังจะลบแต่ยังไม่ลงถังขยะเอากลับ
    pub(super) fn recover(&self) {
        let _held = self.hold();
        for entry in std::fs::read_dir(self.dir())
            .into_iter()
            .flatten()
            .flatten()
        {
            let path = entry.path();
            if path.extension().is_some_and(|e| e == PART) {
                let _ = std::fs::remove_file(&path);
            }
        }
        self.bring_back();
    }
}

#[cfg(test)]
#[path = "keep_tests.rs"]
mod tests;
