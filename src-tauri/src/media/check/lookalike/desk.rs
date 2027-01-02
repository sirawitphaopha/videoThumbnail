//! ไล่ทำลายทีละเรื่องแล้วจับคู่ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) เริ่มเมื่อผู้ใช้กด หยุดได้ กดใหม่ทำต่อจากเดิม
//! สองคลังแยกกัน ไม่จับคู่ข้ามคลัง · มีหนังกำลังแปลงอยู่รอให้จบก่อน ไม่แย่งกัน
use std::collections::{HashMap, HashSet};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use super::judge::{Item, Judged, catch_up, matches};
use super::keep::{Apart, Files, Print, Prints, pair_key};
use super::looks::Look;
use super::read::Unread;
use crate::app::lock::LockExt;

/// เขียนลายลงดิสก์ทุกเท่านี้ ปิดโปรแกรมกลางทางเสียไม่เกินไม่กี่เรื่อง
const SAVE: Duration = Duration::from_secs(20);
const WAIT: Duration = Duration::from_secs(2);
/// บอกหน้าจอระหว่างทำไม่ถี่กว่านี้ ทุกครั้งที่บอกหน้าจอถามกลับทั้งคลัง
const NEWS: Duration = Duration::from_secs(1);

/// หนังหนึ่งเรื่องเท่าที่ต้องใช้
#[derive(Clone, Debug, PartialEq)]
pub struct Film {
    pub id: String,
    pub path: String,
    pub duration: f64,
}

impl Film {
    fn key(&self) -> String {
        key_of(&self.path)
    }
}

/// กุญแจของลายคือที่อยู่ไฟล์
fn key_of(path: &str) -> String {
    path.to_lowercase()
}

/// ไฟล์เดิมแค่ย้ายที่ ลายนิ้วมือของไฟล์ขึ้นต้นด้วยที่อยู่ ที่เหลือคือขนาดกับเวลาแก้ไข
fn same_file(was: &str, now: &str) -> bool {
    let facts = |stamp: &str| stamp.split_once('|').map(|(_, facts)| facts.to_string());
    facts(was).is_some_and(|was| facts(now) == Some(was))
}

/// ของนอกที่ใช้ เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    /// หนังที่ไฟล์ยังอยู่ของคลังหนึ่ง ไม่รวมไฟล์ที่โปรแกรมแปลงเอง
    fn films(&self, adult: bool) -> Vec<Film>;
    /// ที่อยู่ของทุกเรื่องที่คลังรู้จัก ทั้งสองคลัง รวมเรื่องที่ไดรฟ์ถอดอยู่
    fn paths(&self) -> Vec<String>;
    fn stamp(&self, film: &Film) -> String;
    fn read(&self, film: &Film) -> Result<Vec<Look>, Unread>;
    /// เพลงเปิดที่รู้แล้ว วินาที
    fn opening(&self, film: &Film) -> Option<[f64; 2]>;
    fn busy(&self) -> bool;
    fn closing(&self) -> bool;
    fn tell(&self);
}

/// คู่ที่น่าจะเป็นเรื่องเดียวกัน
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pair {
    pub ids: [String; 2],
    /// เวลาของภาพเดียวกันในแต่ละไฟล์ วินาที
    pub at: [f64; 2],
    /// ผู้ใช้บอกแล้วว่าไม่ใช่เรื่องเดียวกัน
    pub apart: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Failed {
    pub id: String,
    pub why: String,
    /// ลองใหม่แล้วอาจได้ เช่น ไดรฟ์หลุด
    pub again: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    pub done: usize,
    pub total: usize,
    /// กำลังไล่คลังนี้อยู่
    pub running: bool,
    /// อีกคลังกำลังไล่อยู่ เริ่มคลังนี้ไม่ได้
    pub other: bool,
    /// รอคิวแปลงวิดีโอจบ
    pub waiting: bool,
    /// ดูภาพไว้แล้วแต่ยังเทียบกันไม่ครบ เช่น เพิ่งเปิดโปรแกรม
    pub comparing: bool,
    /// คาดว่าเหลือกี่วินาที
    pub left: Option<f64>,
    pub pairs: Vec<Pair>,
    pub failed: Vec<Failed>,
}

#[derive(Default)]
struct State {
    prints: Prints,
    /// เรื่องที่อ่านไม่ได้เพราะไดรฟ์หลุดหรือเครื่องไม่ตอบ (ลายของไฟล์ เหตุ) · ไม่เขียนลงดิสก์ กดเริ่มแล้วลองใหม่
    /// เดิมจำปนกับไฟล์เสีย พลาดครั้งเดียวแล้วเรื่องนั้นไม่ถูกเทียบอีกเลย (AUDIT encode ข้อ 56)
    missed: HashMap<String, (String, String)>,
    judged: Judged,
    /// กำลังเทียบเรื่องที่รู้ลายแล้วอยู่
    comparing: bool,
    /// กำลังไล่คลังไหน
    running: Option<bool>,
    waiting: bool,
    /// ทำไปกี่เรื่อง ใช้เวลารวมเท่าไหร่ รอบนี้
    pace: (u32, Duration),
}

/// เรื่องที่ดูไปแล้วเท่าที่จำไว้ ยังไม่ได้ถามว่าไฟล์เปลี่ยนหรือยัง
struct Seen<'a> {
    film: &'a Film,
    stamp: String,
    failed: Option<Failed>,
}

impl State {
    fn seen<'a>(&self, film: &'a Film) -> Option<Seen<'a>> {
        let key = film.key();
        let (stamp, why, again) = match self.missed.get(&key) {
            Some((stamp, why)) => (stamp, why, true),
            None => self.prints.get(&key).map(|p| (&p.stamp, &p.why, false))?,
        };
        let failed = (!why.is_empty()).then(|| Failed {
            id: film.id.clone(),
            why: why.clone(),
            again,
        });
        let stamp = stamp.clone();
        Some(Seen {
            film,
            stamp,
            failed,
        })
    }
}

pub struct Desk {
    world: Box<dyn World>,
    files: Files,
    state: Mutex<State>,
    apart: Mutex<()>,
    /// เทียบทีละคน สองคนเทียบพร้อมกันแล้วคู่ที่ใหม่ทั้งคู่ไม่มีใครเทียบ
    judging: Mutex<()>,
    stop: AtomicBool,
}

impl Desk {
    pub fn new(files: Files, world: Box<dyn World>) -> Self {
        let prints = files.prints();
        Self {
            world,
            files,
            state: Mutex::new(State {
                prints,
                ..State::default()
            }),
            apart: Mutex::default(),
            judging: Mutex::default(),
            stop: AtomicBool::new(false),
        }
    }

    pub fn start(self: &Arc<Self>, adult: bool) -> Result<(), String> {
        let mut g = self.state.lock_or_recover();
        match g.running {
            Some(now) if now == adult => return Ok(()),
            Some(_) => return Err("กำลังหาหนังซ้ำของอีกคลังอยู่ รอให้จบหรือหยุดก่อน".into()),
            None => {}
        }
        (g.running, g.pace) = (Some(adult), Default::default());
        g.missed.clear();
        self.stop.store(false, Ordering::SeqCst);
        let desk = self.clone();
        std::thread::spawn(move || {
            let done = catch_unwind(AssertUnwindSafe(|| desk.work(adult)));
            if done.is_err() {
                desk.state.lock_or_recover().running = None;
                desk.world.tell();
            }
        });
        Ok(())
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
    }

    fn halted(&self) -> bool {
        self.stop.load(Ordering::SeqCst) || self.world.closing()
    }

    fn work(&self, adult: bool) {
        let (mut saved, mut told) = (Instant::now(), Instant::now());
        let mut items = self.items(adult);
        self.compare(&items);
        for film in self.world.films(adult) {
            if !self.free() {
                break;
            }
            let (key, stamp) = (film.key(), self.world.stamp(&film));
            if self.known(&key, &stamp) {
                continue;
            }
            let from = Instant::now();
            // ไฟล์แปลกไฟล์เดียวต้องไม่ทำให้เรื่องที่เหลือไม่ได้ทำ
            let read = catch_unwind(AssertUnwindSafe(|| self.world.read(&film)));
            let read = read.unwrap_or_else(|_| {
                let why = "อ่านภาพไม่ได้".into();
                Err(Unread { why, again: false })
            });
            self.keep(&film, stamp, read, &mut items);
            {
                let mut g = self.state.lock_or_recover();
                g.pace.0 += 1;
                g.pace.1 += from.elapsed();
            }
            if saved.elapsed() > SAVE {
                self.save();
                saved = Instant::now();
            }
            if told.elapsed() > NEWS {
                self.world.tell();
                told = Instant::now();
            }
        }
        self.forget_gone();
        self.save();
        self.state.lock_or_recover().running = None;
        self.world.tell();
    }

    /// ลายของเรื่องที่ออกจากคลังไปแล้ว เดิมค้างในที่จำตลอด (BUGS ข้อ 1534) · คลังว่างอาจเป็นคลังที่อ่านไม่ได้ ไม่ลบ
    fn forget_gone(&self) {
        let here: HashSet<String> = self.world.paths().iter().map(|p| key_of(p)).collect();
        if !here.is_empty() {
            let mut g = self.state.lock_or_recover();
            g.prints.retain(|key, _| here.contains(key));
        }
    }

    /// ไฟล์ย้ายหรือเปลี่ยนชื่อ (ที่เดิม ที่ใหม่) เนื้อไม่เปลี่ยนลายตามไป
    pub fn follow(&self, pairs: &[(String, String)]) {
        let place = |path: &String| Film {
            id: String::new(),
            path: path.clone(),
            duration: 0.0,
        };
        let moved = pairs.iter().map(|(from, to)| (key_of(from), place(to)));
        // ถามดิสก์ก่อนถือล็อก
        let moved: Vec<_> = moved
            .map(|(from, to)| (from, to.key(), self.world.stamp(&to)))
            .collect();
        let mut g = self.state.lock_or_recover();
        // หยิบออกครบก่อนค่อยวาง สองไฟล์สลับชื่อกันไม่ทับกัน
        let taken: Vec<_> = moved
            .into_iter()
            .filter_map(|(from, to, stamp)| Some((to, stamp, g.prints.remove(&from)?)))
            .filter(|(_, stamp, print)| same_file(&print.stamp, stamp))
            .collect();
        if taken.is_empty() {
            return;
        }
        for (to, stamp, mut print) in taken {
            print.stamp = stamp;
            g.prints.insert(to, print);
        }
        drop(g);
        self.save();
    }

    /// จำผลของเรื่องที่เพิ่งอ่าน แล้วเทียบกับเรื่องที่รู้จักทันที
    fn keep(
        &self,
        film: &Film,
        stamp: String,
        read: Result<Vec<Look>, Unread>,
        items: &mut Vec<Item>,
    ) {
        let key = film.key();
        match read {
            Err(Unread { why, again: true }) => {
                let mut g = self.state.lock_or_recover();
                g.missed.insert(key, (stamp, why));
            }
            Err(Unread { why, .. }) => {
                let print = Print::of(stamp, Err(why));
                self.state.lock_or_recover().prints.insert(key, print);
            }
            Ok(looks) => {
                let print = Print::of(stamp.clone(), Ok(&looks));
                let item = self.item(film, stamp, looks);
                let found = matches(&item, items.iter());
                let mut g = self.state.lock_or_recover();
                g.prints.insert(key, print);
                g.judged.learn(&item, found);
                drop(g);
                items.push(item);
            }
        }
    }

    /// ตัดช่วงเพลงเปิดที่รู้แล้วออก ทุกตอนเหมือนกัน
    fn item(&self, film: &Film, stamp: String, mut looks: Vec<Look>) -> Item {
        if let Some([from, to]) = self.world.opening(film) {
            looks.retain(|l| l.at < from || l.at >= to);
        }
        Item {
            key: film.key(),
            stamp,
            duration: film.duration,
            looks,
        }
    }

    /// ทุกเรื่องของคลังนี้ที่รู้ลายแล้วและไฟล์ยังไม่เปลี่ยน
    fn items(&self, adult: bool) -> Vec<Item> {
        let films = self.world.films(adult);
        let prints: Vec<(Film, Print)> = {
            let g = self.state.lock_or_recover();
            let print = |f: Film| Some((g.prints.get(&f.key())?.clone(), f)).map(|(p, f)| (f, p));
            films.into_iter().filter_map(print).collect()
        };
        prints
            .into_iter()
            .filter(|(f, p)| p.why.is_empty() && p.stamp == self.world.stamp(f))
            .map(|(f, p)| {
                let looks = p.looks();
                self.item(&f, p.stamp, looks)
            })
            .collect()
    }

    /// เทียบเรื่องที่รู้ลายแล้วแต่ยังไม่เคยเทียบ
    fn compare(&self, items: &[Item]) {
        let _turn = self.judging.lock_or_recover();
        let fresh = |i: &Item| !self.state.lock_or_recover().judged.knows(&i.key, &i.stamp);
        let new: HashMap<&str, bool> = items.iter().map(|i| (i.key.as_str(), fresh(i))).collect();
        let mut told = Instant::now();
        catch_up(
            items,
            |i| new.get(i.key.as_str()) == Some(&false),
            |i, found| {
                self.state.lock_or_recover().judged.learn(i, found);
                if told.elapsed() > NEWS {
                    self.world.tell();
                    told = Instant::now();
                }
                !self.world.closing()
            },
        );
    }

    /// เปิดโปรแกรมใหม่ รู้ลายจากครั้งก่อนแต่ยังไม่ได้เทียบ ทำเบื้องหลัง หน้าจอไม่ต้องรอ
    fn compare_later(self: &Arc<Self>, adult: bool) {
        let mut g = self.state.lock_or_recover();
        if g.comparing || g.running.is_some() {
            return;
        }
        g.comparing = true;
        drop(g);
        let desk = self.clone();
        std::thread::spawn(move || {
            let done = catch_unwind(AssertUnwindSafe(|| desk.compare(&desk.items(adult))));
            desk.state.lock_or_recover().comparing = false;
            // บอกหน้าจอแล้วหน้าจอถามกลับและเริ่มเทียบใหม่ ล้มแล้วจึงไม่บอก ไม่งั้นวนไม่จบ
            match done {
                Ok(()) => desk.world.tell(),
                Err(_) => crate::app::actlog::note("เทียบลายของหนังไม่จบ", ""),
            }
        });
    }

    /// รอคิวแปลงวิดีโอจบ · คืน false เมื่อสั่งหยุด
    fn free(&self) -> bool {
        while !self.halted() {
            let busy = self.world.busy();
            let changed = {
                let mut g = self.state.lock_or_recover();
                std::mem::replace(&mut g.waiting, busy) != busy
            };
            if changed {
                self.world.tell();
            }
            if !busy {
                return true;
            }
            std::thread::sleep(WAIT);
        }
        self.state.lock_or_recover().waiting = false;
        false
    }

    fn known(&self, key: &str, stamp: &str) -> bool {
        let g = self.state.lock_or_recover();
        g.prints.get(key).is_some_and(|p| p.stamp == stamp)
    }

    fn save(&self) {
        let prints = self.state.lock_or_recover().prints.clone();
        // เขียนไม่ได้แล้วรอบหน้าอ่านหนังซ้ำ ไม่มีข้อมูลของผู้ใช้หาย
        if let Err(why) = self.files.save_prints(&prints) {
            crate::app::actlog::note("จำลายของหนังไม่ได้", &why);
        }
    }

    /// คำตอบของหน้าจอ บอกเท่าที่รู้ตอนนี้ ไม่เทียบเอง
    pub fn found(self: &Arc<Self>, adult: bool) -> Result<Found, String> {
        let films = self.world.films(adult);
        let apart = self.files.apart()?;
        let mut seen: Vec<Seen> = {
            let g = self.state.lock_or_recover();
            films.iter().filter_map(|film| g.seen(film)).collect()
        };
        // ถามดิสก์ตอนไม่ถือล็อก
        seen.retain(|s| s.stamp == self.world.stamp(s.film));
        let g = self.state.lock_or_recover();
        let comparing = seen
            .iter()
            .any(|s| s.failed.is_none() && !g.judged.knows(&s.film.key(), &s.stamp));
        let left = films.len() - seen.len();
        let (count, spent) = g.pace;
        let each = (count > 0).then(|| spent.as_secs_f64() / f64::from(count));
        let ids = seen.iter().map(|s| (s.film.key(), s.film.id.as_str()));
        let found = Found {
            done: seen.len(),
            total: films.len(),
            running: g.running == Some(adult),
            other: g.running == Some(!adult),
            waiting: g.waiting,
            comparing,
            left: each.map(|s| s * left as f64),
            pairs: pairs(&g.judged, &ids.collect(), &apart),
            failed: seen.into_iter().filter_map(|s| s.failed).collect(),
        };
        drop(g);
        if comparing {
            self.compare_later(adult);
        }
        Ok(found)
    }

    /// ผู้ใช้บอกว่าคู่นี้ไม่ใช่เรื่องเดียวกัน หรือเลิกบอก
    pub fn set_apart(&self, a: &str, b: &str, apart: bool) -> Result<(), String> {
        let _turn = self.apart.lock_or_recover();
        let mut all = self.files.apart()?;
        let key = pair_key(a, b);
        if apart {
            all.insert(key);
        } else {
            all.remove(&key);
        }
        self.files.save_apart(&all)
    }

    /// เรื่องที่ห่อใหม่ได้เลขเรื่องใหม่ (เลขเดิม เลขใหม่) คู่ที่ผู้ใช้บอกไว้ตามไป ไม่งั้นขึ้นมาถามซ้ำ (BUGS ข้อ 1212)
    pub fn renumber(&self, new_ids: &HashMap<String, String>) -> Result<(), String> {
        let _turn = self.apart.lock_or_recover();
        let old = self.files.apart()?;
        let id = |old: &String| new_ids.get(old).unwrap_or(old).clone();
        let new: Apart = old.iter().map(|[a, b]| pair_key(&id(a), &id(b))).collect();
        if new == old {
            return Ok(());
        }
        self.files.save_apart(&new)
    }
}

/// คู่ที่ทั้งสองไฟล์ยังอยู่และไม่เปลี่ยน · ids คือที่อยู่กับเลขเรื่อง
fn pairs(judged: &Judged, ids: &HashMap<String, &str>, apart: &Apart) -> Vec<Pair> {
    let one = |([a, b], at): (&[String; 2], &[f64; 2])| {
        let (a, b) = (*ids.get(a)?, *ids.get(b)?);
        Some(Pair {
            ids: [a.into(), b.into()],
            at: *at,
            apart: apart.contains(&pair_key(a, b)),
        })
    };
    let mut pairs: Vec<Pair> = judged.pairs.iter().filter_map(one).collect();
    pairs.sort_by(|x, y| x.ids.cmp(&y.ids));
    pairs
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
