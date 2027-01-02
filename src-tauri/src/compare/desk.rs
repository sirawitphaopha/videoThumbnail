//! ของที่คำสั่งของหน้าเทียบเฟรมใช้ร่วมกันตลอดที่เปิดโปรแกรม (แผน encode ชั้น 4.1) · ไม่รู้จัก Tauri เทสสร้างเองได้
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use super::film::{Film, shift};
use super::glow::{self, Glow};
use super::link::{self, Match};
use super::look::Look;
use super::pick::{self, Pick, Want};
use super::shots::{Ask, Fresh, Shots};
use super::store::{Store, print_of};
use super::tool::{Miss, Stop, Tool};
use super::{CompareSet, CompareShot, Size, Sure, diff, still};
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::vencode::queue::Sources;
use crate::vencode::source;

pub struct Desk {
    pub tools: PathBuf,
    pub store: Store,
    shots: Shots,
    seen: Sources,
    /// HDR จริงหรือแค่ป้าย ดูครั้งเดียวต่อไฟล์ คนที่ถามระหว่างดูอยู่รอผลเดียวกัน
    glows: Mutex<HashMap<String, Arc<Mutex<Option<Glow>>>>>,
}

/// ภาพหนึ่งภาพที่ขอ
struct Order {
    film: Film,
    base: Option<Size>,
    /// เวลาในไฟล์นี้
    at: f64,
}

impl Order {
    /// ไฟล์เดิมที่แปลงใหม่ทับชื่อเดิม ภาพเก่าต้องไม่ถูกใช้
    fn key(&self) -> String {
        let print = print_of(&self.film.path).unwrap_or_default();
        let base = self.base.map(|b| b.to_string()).unwrap_or_default();
        format!("{}|{print}|{base}|{:.4}", self.film.info.path, self.at)
    }
}

impl Desk {
    /// pictures โฟลเดอร์ที่หน้าจอเปิดภาพได้ · book ที่เก็บ compares.json
    pub fn new(tools: PathBuf, pictures: PathBuf, book: PathBuf, room: u64) -> Self {
        Self {
            tools,
            store: Store::new(book),
            shots: Shots::new(pictures, room),
            seen: Sources::default(),
            glows: Mutex::default(),
        }
    }

    pub fn tool<'a>(&'a self, stop: Stop<'a>, hurry: bool) -> Tool<'a> {
        Tool {
            dir: &self.tools,
            stop,
            hurry,
        }
    }

    pub fn film(&self, path: &str) -> Result<Film, String> {
        if !Path::new(path).is_file() {
            return Err("หาไฟล์ไม่เจอ อาจถูกย้ายหรือลบ หรือไดรฟ์ถอดออกอยู่".into());
        }
        let info = self.seen.fetch(path, |p| source::read(&self.tools, p))?;
        Ok(Film::new(info))
    }

    pub fn pick(&self, base: &str, want: &Want, stop: Stop) -> Result<Vec<Pick>, Miss> {
        pick::pick(&self.tool(stop, true), &self.film(base)?, want)
    }

    pub fn link(&self, base: &str, path: &str, at: f64, stop: Stop) -> Result<Match, Miss> {
        let (base, film) = (self.film(base)?, self.film(path)?);
        let found = link::find(&self.tool(stop, true), &base, &film, at)?;
        if found.sure != Sure::None {
            // จำไม่ได้ก็ยังใช้ได้รอบนี้ เปิดครั้งหน้าหาใหม่
            if let Err(why) = self.remember(&base, &film, found.offset, found.sure) {
                actlog::note("จำการจับคู่เฟรมไม่ได้", &why);
            }
        }
        Ok(found)
    }

    /// จำระยะที่ผู้ใช้เลื่อนเอง
    pub fn keep(&self, base: &str, path: &str, offset: f64) -> Result<(), String> {
        self.remember(&self.film(base)?, &self.film(path)?, offset, Sure::Manual)
    }

    fn remember(&self, base: &Film, film: &Film, offset: f64, sure: Sure) -> Result<(), String> {
        let print = |f: &Film| print_of(&f.path).ok_or("หาไฟล์ไม่เจอ อาจถูกย้ายหรือลบ");
        let prints = [print(base)?, print(film)?];
        let places = [base, film].map(|f| f.path.to_string_lossy());
        self.store.link(
            prints.each_ref().map(String::as_str),
            places.each_ref().map(AsRef::as_ref),
            offset,
            sure,
        )
    }

    /// ไฟล์เปลี่ยนที่หรือถูกแก้จากในโปรแกรม
    pub fn followed(&self, pairs: &[(String, String)]) -> Result<(), String> {
        self.store.followed(pairs)
    }

    /// บัตรคิวของคำขอภาพ หยิบตั้งแต่คำสั่งมาถึง ก่อนแยกเธรด
    pub fn turn(&self) -> u64 {
        self.shots.turn()
    }

    /// ภาพของไฟล์นี้ที่เวลาหนึ่งของต้นฉบับ · closing กำลังปิดโปรแกรม
    pub fn shot(
        &self,
        set: &CompareSet,
        (at, path, turn): (f64, &str, u64),
        closing: Stop,
    ) -> Result<CompareShot, Miss> {
        let order = self.order(set, at, path)?;
        let ask = Ask {
            film: path,
            key: &order.key(),
            turn,
        };
        self.shots.ask(&ask, &|stop| {
            let stop = || stop() || closing();
            self.make(&order, &self.tool(&stop, true))
        })
    }

    /// ทำเฟรมถัดไปในชุดรอไว้หนึ่งเฟรม
    pub fn ahead(&self, set: &CompareSet, at: f64, path: &str, closing: Stop) {
        let later = set.frames.iter().copied().filter(|t| *t > at + 0.001);
        let Some(next) = later.min_by(f64::total_cmp) else {
            return;
        };
        let Ok(order) = self.order(set, next, path) else {
            return;
        };
        self.shots.ahead(path, &order.key(), &|stop| {
            let stop = || stop() || closing();
            self.make(&order, &self.tool(&stop, false))
        });
    }

    fn order(&self, set: &CompareSet, at: f64, path: &str) -> Result<Order, String> {
        let file = set.files.iter().find(|f| f.path == path);
        let file = file.ok_or("ไฟล์นี้ไม่ได้อยู่ในชุดที่เทียบ")?;
        let film = self.film(path)?;
        let at = at - file.offset + self.shift(set, &film);
        if !at.is_finite() {
            return Err("เวลาที่ขอไม่ถูกต้อง".into());
        }
        let base = self.size_of_base(set);
        Ok(Order { film, base, at })
    }

    /// เฟรมเรตไม่เท่าต้นฉบับ เวลาเดียวกันอาจตกบนช่องของภาพข้างเคียง (AUDIT encode ข้อ 49)
    /// ไฟล์ที่เฟรมเรตแปรผันไม่มีจังหวะให้คิด ได้ภาพที่อยู่บนจอ ณ เวลานั้น (still.rs)
    fn shift(&self, set: &CompareSet, film: &Film) -> f64 {
        let even = |f: &Film| !f.info.video.vfr;
        let base = self.film(&set.base).ok().filter(even);
        base.filter(|_| even(film))
            .map_or(0.0, |base| shift(base.beat(), film.beat()))
    }

    /// ขนาดที่ทุกไฟล์ปรับให้เท่า · ไม่มีต้นฉบับใช้ไฟล์ที่ละเอียดสุด · ต้นฉบับหายไปแล้วใช้ขนาดที่จดไว้ในชุด ไฟล์อื่นยังดูได้
    fn size_of_base(&self, set: &CompareSet) -> Option<Size> {
        let dots = |f: &&super::CompareFile| u64::from(f.facts.width) * u64::from(f.facts.height);
        let named = set.files.iter().find(|f| f.path == set.base);
        let base = named.or_else(|| set.files.iter().max_by_key(dots))?;
        let noted = Size {
            width: base.facts.width,
            height: base.facts.height,
        };
        let known = self.film(&base.path).map(|film| film.square());
        Some(known.unwrap_or(noted)).filter(|s| s.width > 0 && s.height > 0)
    }

    fn make(&self, order: &Order, tool: &Tool) -> Result<Fresh, Miss> {
        let film = &order.film;
        let look = Look::new(film, order.base, self.glow(film, tool)?);
        let still = still::take(tool, film, order.at, &look.filter)?;
        let even = !film.info.video.vfr;
        let size = film.size();
        Ok(Fresh {
            shot: CompareShot {
                path: film.info.path.clone(),
                file: String::new(),
                frame: even.then(|| still::number(film, still.at)),
                pts: still.at,
                kind: still.kind,
                width: size.width,
                height: size.height,
                shown: look.shown,
                notes: look.notes,
            },
            png: still.png,
        })
    }

    fn glow(&self, film: &Film, tool: &Tool) -> Result<Glow, Miss> {
        if !film.color().hdr {
            return Ok(Glow::Real);
        }
        let print = print_of(&film.path).unwrap_or_default();
        let seen = self
            .glows
            .lock_or_recover()
            .entry(print)
            .or_default()
            .clone();
        let mut seen = seen.lock_or_recover();
        if let Some(glow) = *seen {
            return Ok(glow);
        }
        let glow = glow::measure(tool, film)?;
        *seen = Some(glow);
        Ok(glow)
    }

    /// ดูแสงของไฟล์ HDR รอไว้ตั้งแต่เปิดไฟล์ ใช้หลายวินาที ภาพแรกจะได้ไม่ต้องรอ
    pub fn warm(&self, paths: &[String], closing: Stop) {
        for path in paths {
            if let Ok(film) = self.film(path) {
                let _ = self.glow(&film, &self.tool(closing, false));
            }
        }
    }

    /// ภาพขยายจุดต่างของสองภาพที่ทำไว้ · คืนที่อยู่ภาพ
    pub fn diff(&self, a: &str, b: &str, gain: f64) -> Result<String, Miss> {
        let gain = diff::check(gain)?;
        let find = |file: &str| {
            let ours = self.shots.ours(file);
            ours.ok_or("ไม่พบภาพที่จะหาจุดต่าง ภาพชั่วคราวอาจถูกลบ เปิดเฟรมนี้ใหม่อีกครั้ง")
        };
        let (first, second) = (find(a)?, find(b)?);
        let key = format!("จุดต่าง|{a}|{b}|{gain}");
        let ask = Ask {
            film: &key,
            key: &key,
            turn: self.turn(),
        };
        let made = self.shots.ask(&ask, &|_| {
            Ok(Fresh {
                png: diff::between(&first, &second, gain)?,
                shot: CompareShot::blank(),
            })
        })?;
        Ok(made.file)
    }
}

impl CompareShot {
    /// ภาพที่ไม่ใช่ของหนังไฟล์เดียว
    fn blank() -> Self {
        Self {
            path: String::new(),
            file: String::new(),
            frame: None,
            pts: 0.0,
            kind: String::new(),
            width: 0,
            height: 0,
            shown: Size::default(),
            notes: vec![],
        }
    }
}

#[cfg(test)]
#[path = "desk_tests.rs"]
mod tests;
