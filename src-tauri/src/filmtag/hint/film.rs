//! ให้ AI ดูและฟังหนังหนึ่งเรื่องตามที่ตั้งไว้ (BUGS ข้อ 1231) · จบขั้นไหนบันทึกผลขั้นนั้นเลย หน้าจอเห็นช่วงของท่าก่อนที่จะฟังเสียงจบ
//! ผลของขั้นที่เคยทำกับไฟล์เดียวกันและโมเดลรุ่นเดียวกันใช้ซ้ำ เปลี่ยนจากเร็วเป็นปกติจึงไม่ต้องเริ่มใหม่ทั้งหมด
use std::path::{Path, PathBuf};

use super::Miss;
use super::hear::Ears;
use super::kinds::{HintSet, HintStep};
use super::look::{Eyes, Watch};
use super::models::{ModelId, Models};
use super::notes::{Heard, Looked, Note, Notes, Raw};
use super::pace::{Lap, Pace, Task, tasks};
use super::sounds::{Listener, Sounded};
use super::words::CHUNK;
use super::work::Pieces;
use crate::filmtag::book::Place;

/// ของที่ใช้ร่วมกันทุกเรื่อง
pub struct Kit<'a> {
    pub tools: &'a Path,
    pub models: &'a Models,
    pub notes: &'a Notes,
    pub pace: &'a Pace,
    /// ที่เก็บของที่ทำค้าง
    pub work: &'a Path,
    pub over: &'a dyn Fn() -> bool,
    /// เส้นแบ่งซีนของเรื่องนี้ เรียกเมื่อดูภาพครบแล้ว
    pub cuts: &'a dyn Fn() -> Result<Vec<f64>, Miss>,
    pub tell: &'a dyn Fn(Progress),
    /// มีผลใหม่ให้หน้าจอเปิดดู
    pub saved: &'a dyn Fn(),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Progress {
    pub step: HintStep,
    pub share: f64,
    pub left: f64,
}

/// หนังที่จะดู key คีย์ของไฟล์แท็ก
pub struct Film {
    pub key: String,
    pub place: Place,
}

impl Task {
    fn step(self) -> HintStep {
        match self {
            Self::Look => HintStep::Look,
            Self::Anime | Self::Kotoba => HintStep::Hear,
            Self::Sounds => HintStep::Sounds,
        }
    }

    fn model(self) -> ModelId {
        match self {
            Self::Look => ModelId::Joytag,
            Self::Anime => ModelId::Anime,
            Self::Kotoba => ModelId::Kotoba,
            Self::Sounds => ModelId::Sounds,
        }
    }
}

/// งานที่เหลือของเรื่อง กับราคาของแต่ละงานตามที่คาดไว้ตอนเริ่ม
struct Plan(Vec<(Task, usize, f64)>);

impl Plan {
    /// ทำงานที่ now ไปแล้ว done ชิ้น ความเร็วตอนนี้ rate วินาทีต่อชิ้น
    fn progress(&self, now: usize, done: usize, rate: f64) -> Option<Progress> {
        let cost = |(_, units, rate): &(Task, usize, f64)| *units as f64 * rate;
        let (task, units, planned) = *self.0.get(now)?;
        let before: f64 = self.0.iter().take(now).map(cost).sum();
        let after: f64 = self.0.iter().skip(now + 1).map(cost).sum();
        let all: f64 = self.0.iter().map(cost).sum();
        let done = done.min(units);
        Some(Progress {
            step: task.step(),
            share: ((before + done as f64 * planned) / all.max(0.001)).min(1.0),
            left: (units - done) as f64 * rate + after,
        })
    }
}

/// ผลเดิมใช้กับงานนี้ได้เลยไหม · ดูถี่กว่าที่ขอถือว่าใช้ได้
fn have(raw: &Raw, task: Task, set: &HintSet) -> bool {
    let version = task.model().model().version;
    match task {
        Task::Look => raw.look.as_ref().is_some_and(|look| {
            look.model == version && set.look.is_some_and(|every| look.every <= every)
        }),
        Task::Anime | Task::Kotoba => raw.hear.iter().any(|h| h.model.starts_with(version)),
        Task::Sounds => raw.sounds.as_ref().is_some_and(|s| s.model == version),
    }
}

impl Kit<'_> {
    fn folder(&self, key: &str) -> PathBuf {
        self.work.join(key)
    }

    /// ลบของที่ทำค้างของเรื่องนี้
    pub fn clear(&self, key: &str) {
        let _ = std::fs::remove_dir_all(self.folder(key));
    }

    pub fn run(&self, film: &Film, set: HintSet) -> Result<(), Miss> {
        let place = &film.place;
        // ไฟล์ที่อ่านไม่ได้บันทึกทับไม่ได้ก็ยังทำต่อได้ ตัวบันทึกเก็บไฟล์เดิมไว้ชื่ออื่นเอง
        let old = self.notes.read(&film.key).ok().flatten();
        let same = |old: &Note| {
            old.file.size == place.size && (old.file.duration - place.duration).abs() < 0.5
        };
        let raw = old.filter(same).map(|old| old.raw).unwrap_or_default();
        // รอบก่อนไปไม่ถึงท้ายเรื่อง กดดูใหม่ต้องได้ดูใหม่จริง เดิมเห็นว่ามีผลแล้วเลยไม่ทำ (BUGS ข้อ 1526)
        let raw = if raw.cut(place.duration).is_some() {
            Raw::default()
        } else {
            raw
        };
        let rates = self.pace.rates();
        let todo = tasks(&set, place.duration).into_iter();
        let todo = todo.filter(|(task, _)| !have(&raw, *task, &set));
        let plan = Plan(todo.map(|(task, n)| (task, n, rates.of(task))).collect());
        // ขาดโมเดลไหนบอกก่อนเริ่ม ไม่ใช่หลังดูไปครึ่งชั่วโมง
        for (task, _, _) in &plan.0 {
            self.models.need(task.model()).map_err(Miss::Broken)?;
            if task.step() == HintStep::Hear {
                self.models.engine().map_err(Miss::Broken)?;
            }
        }
        let mut note = Note {
            key: film.key.clone(),
            file: place.clone(),
            app: env!("CARGO_PKG_VERSION").into(),
            raw,
            ..Note::default()
        };
        let mut cuts = None;
        if plan.0.is_empty() {
            // มีครบแล้ว คิดใหม่จากของเดิม
            self.save(&mut note, &mut cuts)?;
        }
        for (now, (task, _, _)) in plan.0.iter().enumerate() {
            self.stage(film, *task, set, &mut note.raw, &|done, rate| {
                if let Some(progress) = plan.progress(now, done, rate) {
                    (self.tell)(progress);
                }
            })?;
            self.save(&mut note, &mut cuts)?;
        }
        self.clear(&film.key);
        Ok(())
    }

    fn save(&self, note: &mut Note, cuts: &mut Option<Vec<f64>>) -> Result<(), Miss> {
        if cuts.is_none() && note.raw.look.is_some() {
            *cuts = Some((self.cuts)()?);
        }
        note.think(cuts.as_deref().unwrap_or_default());
        note.made = crate::grab::now_ms();
        self.notes.save(note.clone()).map_err(Miss::Broken)?;
        (self.saved)();
        Ok(())
    }

    /// ทำงานหนึ่งชนิดจนครบเรื่อง ผลเข้า raw · moved บอกว่าทำแล้วกี่ชิ้น ชิ้นละกี่วินาที
    fn stage(
        &self,
        film: &Film,
        task: Task,
        set: HintSet,
        raw: &mut Raw,
        moved: &dyn Fn(usize, f64),
    ) -> Result<(), Miss> {
        let (folder, path) = (self.folder(&film.key), Path::new(&film.place.path));
        let version = task.model().model().version;
        let mine = format!("{}|{}|{version}", film.place.size, film.place.duration);
        let model = self.models.need(task.model()).map_err(Miss::Broken)?;
        let ocr = self.tools.join("ocr");
        match task {
            Task::Look => {
                let every = set.look.unwrap_or(10);
                let mut work = open(&folder, &format!("look-{every}"), &mine)?;
                let mut eyes = Eyes::open(&ocr, &model).map_err(Miss::Broken)?;
                let watch = Watch {
                    tools: self.tools,
                    film: path,
                    every,
                    over: self.over,
                };
                self.timed(task, &mut work, moved, |work, seen| {
                    watch.run(&mut eyes, work, seen)
                })?;
                raw.look = Some(Looked::new(version, every, work.done));
            }
            Task::Anime | Task::Kotoba => {
                let (engine, engine_id) = self.models.engine().map_err(Miss::Broken)?;
                let name = format!("hear-{task:?}").to_lowercase();
                let mut work = open(&folder, &name, &mine)?;
                let ears = Ears {
                    tools: self.tools,
                    film: path,
                    engine: &engine.join(engine_id.model().main),
                    model: &model.join(task.model().model().main),
                    scratch: &folder.join("wav"),
                    over: self.over,
                };
                self.timed(task, &mut work, moved, |work, heard| ears.run(work, heard))?;
                raw.hear.retain(|old| !old.model.starts_with(version));
                raw.hear.push(Heard {
                    model: format!("{version} · {}", engine_id.model().version),
                    every: CHUNK,
                    texts: work.done,
                });
                // ตัวหลักมาก่อน จุดที่ได้ยินใช้ข้อความของตัวแรก
                let main = ModelId::Anime.model().version;
                raw.hear.sort_by_key(|heard| !heard.model.starts_with(main));
            }
            Task::Sounds => {
                let mut work = open(&folder, "sounds", &mine)?;
                let listener = Listener {
                    tools: self.tools,
                    ocr: &ocr,
                    model: &model.join(task.model().model().main),
                    film: path,
                    over: self.over,
                };
                self.timed(task, &mut work, moved, |work, heard| {
                    listener.run(work, heard)
                })?;
                raw.sounds = Some(Sounded::new(version, work.done));
            }
        }
        Ok(())
    }

    fn timed<T>(
        &self,
        task: Task,
        work: &mut Pieces<T>,
        moved: &dyn Fn(usize, f64),
        run: impl FnOnce(&mut Pieces<T>, &dyn Fn(usize)) -> Result<(), Miss>,
    ) -> Result<(), Miss> {
        let lap = Lap::start(self.pace, task, work.done.len());
        moved(work.done.len(), lap.rate(work.done.len()));
        run(work, &|done| moved(done, lap.rate(done)))?;
        lap.end(work.done.len());
        Ok(())
    }
}

fn open<T: serde::Serialize + serde::de::DeserializeOwned>(
    folder: &Path,
    name: &str,
    mine: &str,
) -> Result<Pieces<T>, Miss> {
    Pieces::open(&folder.join(format!("{name}.jsonl")), mine).map_err(Miss::Broken)
}

#[cfg(test)]
#[path = "film_tests.rs"]
mod tests;
