//! ไล่ทำลายทีละเรื่องแล้วจับคู่ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) เริ่มเมื่อผู้ใช้กด หยุดได้ กดใหม่ทำต่อจากเดิม
//! สองคลังแยกกัน ไม่จับคู่ข้ามคลัง · มีหนังกำลังแปลงอยู่รอให้จบก่อน ไม่แย่งกัน
use std::collections::{HashMap, HashSet};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use super::keep::{Apart, Files, Print, Prints, pair_key};
use super::looks::{Look, Match, same_film};
use crate::app::lock::LockExt;

/// เขียนลายลงดิสก์ทุกเท่านี้ ปิดโปรแกรมกลางทางเสียไม่เกินไม่กี่เรื่อง
const SAVE: Duration = Duration::from_secs(20);
const WAIT: Duration = Duration::from_secs(2);

/// หนังหนึ่งเรื่องเท่าที่ต้องใช้
#[derive(Clone, Debug, PartialEq)]
pub struct Film {
    pub id: String,
    pub path: String,
    pub duration: f64,
}

impl Film {
    fn key(&self) -> String {
        self.path.to_lowercase()
    }
}

/// ของนอกที่ใช้ เทสใส่ของปลอม
pub trait World: Send + Sync + 'static {
    /// หนังที่ไฟล์ยังอยู่ของคลังหนึ่ง ไม่รวมไฟล์ที่โปรแกรมแปลงเอง
    fn films(&self, adult: bool) -> Vec<Film>;
    fn stamp(&self, film: &Film) -> String;
    fn read(&self, film: &Film) -> Result<Vec<Look>, String>;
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
    /// คาดว่าเหลือกี่วินาที
    pub left: Option<f64>,
    pub pairs: Vec<Pair>,
    pub failed: Vec<Failed>,
}

#[derive(Default)]
struct State {
    prints: Prints,
    /// คู่ที่เทียบแล้ว จำผลไว้ ไม่เทียบทั้งคลังใหม่ทุกครั้งที่หน้าจอถาม
    compared: HashMap<[String; 2], Option<Match>>,
    /// กำลังไล่คลังไหน
    running: Option<bool>,
    waiting: bool,
    /// ทำไปกี่เรื่อง ใช้เวลารวมเท่าไหร่ รอบนี้
    pace: (u32, Duration),
}

pub struct Desk {
    world: Box<dyn World>,
    files: Files,
    state: Mutex<State>,
    apart: Mutex<()>,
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
        let mut saved = Instant::now();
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
            let read = read.unwrap_or_else(|_| Err("อ่านภาพไม่ได้".into()));
            {
                let mut g = self.state.lock_or_recover();
                g.compared.retain(|pair, _| !pair.contains(&key));
                g.prints.insert(key, Print::of(stamp, read));
                g.pace.0 += 1;
                g.pace.1 += from.elapsed();
            }
            if saved.elapsed() > SAVE {
                self.save();
                saved = Instant::now();
            }
            self.world.tell();
        }
        self.save();
        self.state.lock_or_recover().running = None;
        self.world.tell();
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

    /// คำตอบของหน้าจอ เทียบเฉพาะคู่ที่ยังไม่เคยเทียบ
    pub fn found(&self, adult: bool) -> Result<Found, String> {
        let films = self.world.films(adult);
        let apart = self.files.apart()?;
        let known: Vec<(Film, Print)> = {
            let g = self.state.lock_or_recover();
            let print = |f: Film| {
                let p = g.prints.get(&f.key()).cloned()?;
                Some((f, p))
            };
            films.iter().cloned().filter_map(print).collect()
        };
        let known: Vec<(Film, Print)> = known
            .into_iter()
            .filter(|(f, p)| p.stamp == self.world.stamp(f))
            .collect();
        let failed = known.iter().filter(|(_, p)| !p.why.is_empty());
        let failed = failed.map(|(f, p)| Failed {
            id: f.id.clone(),
            why: p.why.clone(),
        });
        let pairs = self.pairs(&known, &apart);
        let g = self.state.lock_or_recover();
        let left = films.len() - known.len();
        let (count, spent) = g.pace;
        let each = (count > 0).then(|| spent.as_secs_f64() / f64::from(count));
        Ok(Found {
            done: known.len(),
            total: films.len(),
            running: g.running == Some(adult),
            other: g.running == Some(!adult),
            waiting: g.waiting,
            left: each.map(|s| s * left as f64),
            pairs,
            failed: failed.collect(),
        })
    }

    fn pairs(&self, known: &[(Film, Print)], apart: &Apart) -> Vec<Pair> {
        // เรียงตามความยาว คู่ที่ยาวต่างกันเกินไม่ต้องดูเลย
        let mut order: Vec<&(Film, Print)> = known.iter().collect();
        order.sort_by(|a, b| a.0.duration.total_cmp(&b.0.duration));
        let mut fresh: Vec<(usize, usize)> = vec![];
        {
            let g = self.state.lock_or_recover();
            for (i, (a, _)) in order.iter().enumerate() {
                let near = |f: &Film| f.duration <= a.duration * (1.0 + super::looks::LENGTH * 1.1);
                for (j, (b, _)) in order.iter().enumerate().skip(i + 1) {
                    if !near(b) {
                        break;
                    }
                    if !g.compared.contains_key(&pair_key(&a.key(), &b.key())) {
                        fresh.push((i, j));
                    }
                }
            }
        }
        // แปลลายครั้งเดียวต่อเรื่อง ตัดช่วงเพลงเปิดที่รู้แล้วออก
        let needed: HashSet<usize> = fresh.iter().flat_map(|(i, j)| [*i, *j]).collect();
        let looks: HashMap<usize, Vec<Look>> = needed
            .into_iter()
            .filter_map(|i| {
                let (film, print) = order.get(i)?;
                let song = self.world.opening(film);
                let plain = |l: &Look| song.is_none_or(|[from, to]| l.at < from || l.at >= to);
                Some((i, print.looks().into_iter().filter(plain).collect()))
            })
            .collect();
        let judged = fresh.iter().filter_map(|(i, j)| {
            let ((a, _), (b, _)) = (order.get(*i)?, order.get(*j)?);
            // ทิศเดียวกับกุญแจ เวลาของภาพจะได้ตรงไฟล์
            let (first, second) = if a.key() <= b.key() { (i, j) } else { (j, i) };
            let length = |n: &usize| order.get(*n).map_or(0.0, |(f, _)| f.duration);
            let same = same_film(
                looks.get(first)?,
                looks.get(second)?,
                [length(first), length(second)],
            );
            Some((pair_key(&a.key(), &b.key()), same))
        });
        let judged: Vec<_> = judged.collect();
        let mut g = self.state.lock_or_recover();
        g.compared.extend(judged);
        let ids: HashMap<String, &str> = known
            .iter()
            .map(|(f, _)| (f.key(), f.id.as_str()))
            .collect();
        let mut pairs: Vec<Pair> = g
            .compared
            .iter()
            .filter_map(|([a, b], same)| {
                let same = (*same)?;
                let (a, b) = (*ids.get(a)?, *ids.get(b)?);
                Some(Pair {
                    ids: [a.into(), b.into()],
                    at: same.at,
                    apart: apart.contains(&pair_key(a, b)),
                })
            })
            .collect();
        pairs.sort_by(|x, y| x.ids.cmp(&y.ids));
        pairs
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

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
