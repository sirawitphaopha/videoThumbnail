//! คิวหาเพลงเบื้องหลัง เรื่องที่กำลังดูก่อน แล้วไล่ตอนถัดไปในโฟลเดอร์เดียวกัน (แผน encode ชั้น 6.1 · BUGS ข้อ 1185)
//! เธรดเดียว ทีละตอน พักเท่าเวลาที่ใช้ · มีหนังกำลังแปลงอยู่รอก่อน เว้นแต่เรื่องที่กำลังดู
use std::collections::{HashMap, HashSet, VecDeque};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use super::find::{agreed, same_song};
use super::keep::{By, Kept, Shelf, Song, UNREADABLE};
use super::listen::{Heard, Side};
use super::series::neighbours;
use crate::app::lock::LockExt;

/// เทียบกับตอนข้างเคียงกี่ตอน เพลงเปลี่ยนกลางซีซันยังเหลือฝั่งเดียวกันพอ
const NEAR: usize = 4;
/// ลายนิ้วมือที่จำไว้ในแรม ตอนละราว 40 KB
const HEARD: usize = 24;
/// หาล่วงหน้าให้กี่ตอน เรื่องยาวเป็นร้อยตอนไม่ต้องไล่ทั้งหมดเพราะเปิดดูตอนเดียว
const AHEAD: usize = 24;
const REST: Duration = Duration::from_secs(3);
const BUSY: Duration = Duration::from_secs(5);

/// ของนอกที่คิวใช้ เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    /// ทุกตอนของเรื่องนี้รวมตัวเอง เรียงตามตอน
    fn episodes(&self, film: &Path) -> Vec<PathBuf>;
    fn stamp(&self, film: &Path) -> String;
    fn hear(&self, film: &Path, side: Side) -> Result<Heard, String>;
    /// เพลงเปิดกับเพลงปิดจากชื่อบท
    /// อ่านบทไม่ได้ต่างจากไม่มีบท
    fn chapters(&self, film: &Path) -> Result<[Option<[f64; 2]>; 2], String>;
    fn snap(&self, film: &Path, at: f64) -> f64;
    /// หนังยาวกี่วินาที ไม่มีคืออ่านไม่ได้
    fn length(&self, film: &Path) -> Option<f64>;
    /// ลายเสียงกลางเรื่อง ไม่มีคืออ่านไม่ได้ (voice.rs)
    fn voice(&self, film: &Path, long: f64) -> Option<Vec<String>>;
    /// ไฟล์เปิดได้ตอนนี้ไหม
    fn here(&self, film: &Path) -> bool;
    /// เรื่องนี้หาเสร็จหรือหาไม่ได้แล้ว
    fn tell(&self, film: &Path);
    /// เครื่องกำลังทำงานหนัก หรือกำลังย้ายที่เก็บข้อมูล
    fn busy(&self) -> bool;
    fn closing(&self) -> bool;
}

/// คำตอบของหน้าจอ
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Answer {
    pub op: Option<Song>,
    pub ed: Option<Song>,
    /// ready working alone failed
    pub state: &'static str,
    pub why: String,
}

#[derive(Default)]
struct State {
    /// เรื่องที่กำลังดู มาก่อนเสมอ
    asked: VecDeque<PathBuf>,
    /// ตอนอื่นในโฟลเดอร์
    later: VecDeque<PathBuf>,
    doing: Option<PathBuf>,
    failed: HashMap<PathBuf, String>,
    /// สั่งเลิกแล้ว เรื่องที่กำลังหาอยู่จบแล้วไม่ต่อคิวตอนอื่นเข้ามาอีก
    halted: bool,
}

pub struct Desk {
    world: Box<dyn World>,
    shelf: Shelf,
    state: Mutex<State>,
    /// แก้ไฟล์ที่จำทีละคน คนตั้งเองกับตัวหาเขียนพร้อมกันแล้วทับกัน
    write: Mutex<()>,
    heard: Mutex<VecDeque<(String, Arc<Heard>)>>,
    bell: Condvar,
}

impl Desk {
    pub fn new(dir: PathBuf, world: Box<dyn World>) -> Self {
        Self {
            world,
            shelf: Shelf(dir),
            state: Mutex::default(),
            write: Mutex::default(),
            heard: Mutex::default(),
            bell: Condvar::new(),
        }
    }

    pub fn begin(self: &Arc<Self>) {
        let desk = self.clone();
        std::thread::spawn(move || desk.work());
    }

    /// เพลงของเรื่องนี้ ยังไม่ได้หาเข้าคิวให้ · again คือลองใหม่หลังหาไม่ได้
    pub fn ask(&self, film: &Path, again: bool) -> Result<Answer, String> {
        let kept = self.kept(film)?;
        let answer = |state, why: String| Answer {
            op: kept.op,
            ed: kept.ed,
            state,
            why,
        };
        let others = self.world.episodes(film).len().saturating_sub(1);
        let mut g = self.state.lock_or_recover();
        if again {
            g.failed.remove(film);
        }
        if let Some(why) = g.failed.get(film) {
            return Ok(answer("failed", why.clone()));
        }
        if !kept.wants(others) {
            let state = if others == 0 && kept.op.is_none_or(|s| s.span.is_none()) {
                "alone"
            } else {
                "ready"
            };
            return Ok(answer(state, String::new()));
        }
        let path = film.to_path_buf();
        g.halted = false;
        if g.doing.as_ref() != Some(&path) && !g.asked.contains(&path) {
            // เปลี่ยนเรื่องแล้ว เรื่องที่ถามไว้ก่อนไม่มีใครรอ
            let old = std::mem::take(&mut g.asked);
            g.later.extend(old);
            g.asked.push_back(path);
            self.bell.notify_all();
        }
        Ok(answer("working", String::new()))
    }

    /// ล้างคิว เรื่องที่กำลังหาอยู่จบเอง
    pub fn stop(&self) {
        let mut g = self.state.lock_or_recover();
        g.asked.clear();
        g.later.clear();
        g.halted = true;
    }

    /// คนตั้งเอง ไม่มีช่วงคือบอกว่าไม่มีเพลง
    pub fn set(&self, film: &Path, side: Side, span: Option<[f64; 2]>) -> Result<(), String> {
        let good = span.is_none_or(|[from, to]| {
            from.is_finite() && to.is_finite() && from >= 0.0 && to - from >= 1.0
        });
        if !good {
            return Err("ช่วงเพลงต้องยาวอย่างน้อยหนึ่งวินาที".into());
        }
        let by = By::Hand;
        let long = self.world.length(film);
        let voice = long.and_then(|long| self.world.voice(film, long));
        self.change(film, |kept| {
            *slot(kept, side) = Some(Song { span, by });
            // อ่านความยาวไม่ได้ ใช้ที่รู้จากครั้งก่อน ไม่ล้างเป็นไม่รู้
            kept.long = long.unwrap_or(kept.long);
            kept.voice = voice.unwrap_or_default();
        })
    }

    /// ลืมที่จำไว้ของเพลงนี้ แล้วหาใหม่ตอนถามครั้งหน้า
    pub fn forget(&self, film: &Path, side: Side) -> Result<(), String> {
        self.change(film, |kept| *slot(kept, side) = None)
    }

    /// ไฟล์ที่โปรแกรมเปลี่ยนชื่อ ย้าย หรือแก้เอง ช่วงเพลงตามไป
    pub fn follow(&self, pairs: &[(PathBuf, PathBuf)]) -> Result<(), String> {
        let _turn = self.write.lock_or_recover();
        self.shelf.follow(pairs, |film| self.world.stamp(film))
    }

    fn kept(&self, film: &Path) -> Result<Kept, String> {
        let long = || self.world.length(film);
        let voice = || self.world.voice(film, long()?);
        self.shelf.get(film, &self.world.stamp(film), long, voice)
    }

    fn change(&self, film: &Path, change: impl FnOnce(&mut Kept)) -> Result<(), String> {
        let _turn = self.write.lock_or_recover();
        let mut kept = self.kept(film)?;
        change(&mut kept);
        self.shelf.put(film, kept)
    }

    fn work(&self) {
        while !self.world.closing() {
            let Some(film) = self.next() else { continue };
            let from = Instant::now();
            // ไฟล์แปลกไฟล์เดียวต้องไม่ทำให้ทั้งโปรแกรมหาเพลงไม่ได้อีก
            let done = catch_unwind(AssertUnwindSafe(|| self.search(&film)));
            let done = done.unwrap_or_else(|_| Err("หาเพลงของเรื่องนี้ไม่ได้".into()));
            {
                let mut g = self.state.lock_or_recover();
                g.doing = None;
                if let Err(why) = done {
                    g.failed.insert(film.clone(), why);
                }
            }
            self.world.tell(&film);
            std::thread::sleep(from.elapsed().min(REST));
        }
    }

    /// เรื่องถัดไป ไม่มีรอจนมีคนถาม
    fn next(&self) -> Option<PathBuf> {
        let busy = self.world.busy();
        let mut g = self.state.lock_or_recover();
        let film = match g.asked.pop_front() {
            Some(film) => Some(film),
            None if !busy => g.later.pop_front(),
            None => None,
        };
        if film.is_none() {
            let waited = self.bell.wait_timeout(g, BUSY);
            drop(waited);
            return None;
        }
        g.doing.clone_from(&film);
        film
    }

    /// หาเพลงของตอนหนึ่ง จำผล แล้วต่อคิวตอนที่เหลือ
    pub(super) fn search(&self, film: &Path) -> Result<(), String> {
        // ไดรฟ์ไม่ได้ต่อ เหลือเรื่องเดียวไม่มีอะไรให้เทียบ ห้ามจำว่าไม่มีเพลง
        if !self.world.here(film) {
            return Err(UNREADABLE.into());
        }
        let all = self.world.episodes(film);
        let Some(me) = all.iter().position(|p| p == film) else {
            return Err("หาไฟล์ไม่เจอ".into());
        };
        let before = self.kept(film)?;
        if before.wants(all.len() - 1) {
            let named = match self.world.chapters(film) {
                Ok(named) => named,
                // ไม่มีตอนอื่นให้เทียบ บทเป็นทางเดียว ห้ามจำว่าไม่มีเพลง
                Err(why) if all.len() < 2 => return Err(why),
                Err(_) => Default::default(),
            };
            let lost = std::cell::Cell::new(0);
            let near = neighbours(all.len(), me, NEAR);
            let look = |side: Side, old: Option<Song>, named: Option<[f64; 2]>| {
                let settled = old.filter(|s| s.span.is_some() || s.by == By::Hand);
                if settled.is_some() {
                    return Ok(settled);
                }
                if named.is_some() {
                    let by = By::Chapter;
                    return Ok(Some(Song { span: named, by }));
                }
                let (span, unread) = self.compare(film, &near, &all, side)?;
                lost.set(unread.max(lost.get()));
                let by = By::Sound;
                Ok::<_, String>(Some(Song { span, by }))
            };
            let op = look(Side::Head, before.op, named[0])?;
            let ed = look(Side::Tail, before.ed, named[1])?;
            self.change(film, |kept| {
                // ระหว่างหา คนอาจตั้งเองไปแล้ว
                let hand = |old: Option<Song>, new| old.filter(|s| s.by == By::Hand).or(new);
                (kept.op, kept.ed) = (hand(kept.op, op), hand(kept.ed, ed));
                // ตอนที่อ่านไม่ได้ไม่นับว่าเทียบแล้ว รอบหน้าที่อ่านได้จะหาใหม่เอง
                kept.among = all.len() - 1 - lost.get();
            })?;
        }
        self.queue_rest(&all, me);
        Ok(())
    }

    fn compare(
        &self,
        film: &Path,
        near: &[usize],
        all: &[PathBuf],
        side: Side,
    ) -> Result<(Option<[f64; 2]>, usize), String> {
        if near.is_empty() {
            return Ok((None, 0));
        }
        let mine = self.heard(film, side)?;
        let heard: Vec<_> = near.iter().map(|n| self.heard(&all[*n], side)).collect();
        // ตอนข้างเคียงอ่านไม่ได้บางตอนยังหาต่อได้ อ่านไม่ได้เลยไม่ใช่ไม่มีเพลง (BUGS ข้อ 1526)
        let lost = heard.iter().filter(|h| h.is_err()).count();
        if lost == heard.len()
            && let Some(Err(why)) = heard.first()
        {
            return Err(format!("อ่านตอนข้างเคียงมาเทียบไม่ได้ {why}"));
        }
        let found: Vec<Option<[f64; 2]>> = heard
            .iter()
            .flatten()
            .map(|o| same_song(&mine.print, &o.print).map(|s| mine.secs(s.a, s.edge)))
            .collect();
        let span = agreed(&found, near.len());
        Ok((
            span.map(|span| span.map(|at| self.world.snap(film, at))),
            lost,
        ))
    }

    fn heard(&self, film: &Path, side: Side) -> Result<Arc<Heard>, String> {
        let key = format!("{side:?}|{}|{}", film.display(), self.world.stamp(film));
        let known = |all: &VecDeque<(String, Arc<Heard>)>| {
            let hit = all.iter().find(|(k, _)| *k == key);
            hit.map(|(_, h)| h.clone())
        };
        if let Some(h) = known(&self.heard.lock_or_recover()) {
            return Ok(h);
        }
        let h = Arc::new(self.world.hear(film, side)?);
        let mut all = self.heard.lock_or_recover();
        all.push_back((key, h.clone()));
        while all.len() > HEARD {
            all.pop_front();
        }
        Ok(h)
    }

    /// ตอนถัดไปก่อน แล้วค่อยย้อนกลับ
    fn queue_rest(&self, all: &[PathBuf], me: usize) {
        let rest = all[me + 1..].iter().chain(all[..me].iter().rev());
        // อ่านดิสก์ก่อนถือล็อก หน้าจอที่ถามอยู่จะได้ไม่รอ
        let open = |film: &&PathBuf| self.kept(film).is_ok_and(|k| k.wants(all.len() - 1));
        let rest: Vec<&PathBuf> = rest.take(AHEAD).filter(open).collect();
        let mut g = self.state.lock_or_recover();
        if g.halted {
            return;
        }
        let have: HashSet<PathBuf> = g.later.iter().chain(&g.asked).cloned().collect();
        let fresh = rest
            .into_iter()
            .filter(|p| !have.contains(*p) && !g.failed.contains_key(*p));
        let fresh: Vec<PathBuf> = fresh.cloned().collect();
        g.later.extend(fresh);
    }
}

fn slot(kept: &mut Kept, side: Side) -> &mut Option<Song> {
    match side {
        Side::Head => &mut kept.op,
        Side::Tail => &mut kept.ed,
    }
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
