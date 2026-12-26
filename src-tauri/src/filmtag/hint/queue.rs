//! คิวของ AI แนะนำช่วง ทำทีละเรื่องตามลำดับที่ใส่ (แผนใหญ่ข้อ 1.69 1.76 1.82 · BUGS ข้อ 1231)
//! จำข้ามการปิดโปรแกรมใน scene-tags/ai/queue.json เรื่องที่ทำค้างกลับเป็นรอ กดเริ่มแล้วทำต่อจากชิ้นที่ค้าง ไม่เริ่มเดินเอง
//! มีคิวแปลงวิดีโอเดินอยู่ก่อน รอให้จบก่อน · เริ่มเดินแล้วทำจนหมดคิว ใครเริ่มก่อนเสร็จก่อน
use std::any::Any;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::Miss;
use super::film::Progress;
use super::kinds::{HintJob, HintQueue, HintSet, HintState};
use crate::app::actlog;
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::scene::key;

/// รอคิวแปลงวิดีโอ ถามใหม่ทุกเท่านี้
const ASK: Duration = Duration::from_millis(500);
/// บอกความคืบหน้าหน้าจอถี่สุดเท่านี้
const TELL: Duration = Duration::from_secs(1);

/// ของนอกคิวที่คิวต้องใช้ เทสใส่ของปลอม
pub trait Host: Send + Sync + 'static {
    /// ยังเริ่มไม่ได้เพราะอะไร
    fn busy(&self) -> Option<String>;
    fn closing(&self) -> bool;
    /// ถือไว้ตลอดที่คิวเดิน ตัวถามก่อนปิดโปรแกรมกับตัวกันเครื่องหลับ
    fn hold(&self) -> Box<dyn Any>;
    fn changed(&self, queue: &HintQueue);
    fn work(
        &self,
        job: &HintJob,
        over: &dyn Fn() -> bool,
        tell: &dyn Fn(Progress),
    ) -> Result<(), Miss>;
    /// เรื่องที่เอาออกจากคิวกลางทาง ลบของที่ทำค้าง
    fn dropped(&self, job: &HintJob);
}

/// เรื่องที่จะใส่คิว
pub struct Wanted {
    pub path: String,
    pub movie: Option<String>,
    /// หาไฟล์ไม่เจอได้เหตุผล
    pub title: Result<String, String>,
}

#[derive(Default, Serialize, Deserialize)]
struct Saved {
    jobs: Vec<HintJob>,
}

#[derive(Default)]
struct Inner {
    jobs: Vec<HintJob>,
    running: bool,
    /// เธรดเดินคิวยังอยู่
    walking: bool,
    /// ได้คิวแล้ว ตัวแปลงวิดีโอต้องรอ
    holding: bool,
    waits: Option<String>,
    /// เรื่องที่ทำอยู่ กับธงหยุด
    active: Option<(String, Arc<AtomicBool>)>,
    /// อ่านไฟล์คิวไม่ได้เพราะอะไร
    broken: Option<String>,
    main_ok: bool,
    told: Option<Instant>,
    added: u64,
}

pub struct Queue {
    file: PathBuf,
    inner: Mutex<Inner>,
    /// ส่งหน้าจอทีละก้อน ก้อนท้ายสุดที่ได้จึงใหม่สุดเสมอ
    turn: Mutex<()>,
    host: Box<dyn Host>,
}

impl Inner {
    fn view(&self) -> HintQueue {
        HintQueue {
            jobs: self.jobs.clone(),
            running: self.running,
            waits: self.waits.clone().or_else(|| self.broken.clone()),
        }
    }

    fn job(&mut self, id: &str) -> Option<&mut HintJob> {
        self.jobs.iter_mut().find(|job| job.id == id)
    }

    fn stop_active(&self) {
        if let Some((_, stop)) = &self.active {
            stop.store(true, Ordering::SeqCst);
        }
    }
}

impl Queue {
    pub fn open(file: &Path, host: Box<dyn Host>) -> Arc<Self> {
        let mut inner = Inner::default();
        match jsonfile::load::<Saved>(file) {
            Ok(read) => {
                (inner.jobs, inner.main_ok) = (read.data.jobs, read.ok);
                for job in &mut inner.jobs {
                    if job.state == HintState::Work {
                        job.state = HintState::Wait;
                    }
                }
            }
            Err(why) => {
                actlog::note("อ่านคิวของ AI ไม่ได้", &why);
                inner.broken = Some(why);
            }
        }
        Arc::new(Self {
            file: file.to_path_buf(),
            inner: Mutex::new(inner),
            turn: Mutex::default(),
            host,
        })
    }

    pub fn view(&self) -> HintQueue {
        self.inner.lock_peek().view()
    }

    /// คิวเดินอยู่ ตัวแปลงวิดีโอต้องรอ
    pub fn holding(&self) -> bool {
        self.inner.lock_peek().holding
    }

    /// แก้คิวแล้วบันทึก บันทึกไม่ได้คืนของเดิม
    fn edit<T>(&self, change: impl FnOnce(&mut Inner) -> T) -> Result<T, String> {
        let mut inner = self.inner.lock_strict()?;
        let before = inner.jobs.clone();
        let out = change(&mut inner);
        if inner.jobs != before
            && let Err(why) = self.save(&mut inner)
        {
            inner.jobs = before;
            return Err(why);
        }
        Ok(out)
    }

    fn save(&self, inner: &mut Inner) -> Result<(), String> {
        if inner.broken.is_some() {
            // ไฟล์ที่อ่านไม่ได้เก็บไว้ชื่ออื่น วันหลังยังแกะได้
            let at = crate::grab::now_ms();
            for (from, tail) in [
                (self.file.clone(), "json"),
                (self.file.with_extension("json.bak"), "bak"),
            ] {
                let to = self.file.with_extension(format!("broken-{at}.{tail}.txt"));
                match std::fs::rename(&from, to) {
                    Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                        return Err(format!("เก็บไฟล์คิวเดิมไว้ชื่ออื่นไม่ได้ {e}"));
                    }
                    _ => {}
                }
            }
            inner.broken = None;
        }
        let saved = Saved {
            jobs: inner.jobs.clone(),
        };
        let bytes = serde_json::to_vec(&saved).map_err(|e| e.to_string())?;
        write_atomic(&self.file, &bytes, inner.main_ok)
            .map_err(|e| format!("บันทึกคิวของ AI ไม่ได้ {e}"))?;
        inner.main_ok = true;
        Ok(())
    }

    /// จดความจริงที่เกิดแล้วระหว่างเดินคิว บันทึกลงไฟล์ไม่ได้ก็ไม่ย้อน
    fn record<T>(&self, change: impl FnOnce(&mut Inner) -> T) -> Result<T, String> {
        let mut inner = self.inner.lock_strict()?;
        let out = change(&mut inner);
        if let Err(why) = self.save(&mut inner) {
            actlog::note("จดคิวของ AI ไม่ได้", &why);
        }
        Ok(out)
    }

    fn tell(&self) {
        let _turn = self.turn.lock_or_recover();
        self.host.changed(&self.view());
    }

    /// เรื่องที่รอหรือทำอยู่แล้วไม่ใส่ซ้ำ เรื่องที่จบไปแล้วใส่ใหม่ได้
    pub fn add(&self, films: Vec<Wanted>, set: HintSet) -> Result<HintQueue, String> {
        let set = set.checked()?;
        self.edit(|inner| {
            for film in films {
                let same = |job: &HintJob| key(&job.path) == key(&film.path);
                let over = |job: &HintJob| matches!(job.state, HintState::Done | HintState::Failed);
                if inner.jobs.iter().any(|job| same(job) && !over(job)) {
                    continue;
                }
                inner.jobs.retain(|job| !same(job));
                inner.added += 1;
                let (title, why) = match film.title {
                    Ok(title) => (title, None),
                    Err(why) => {
                        let name = Path::new(&film.path).file_stem().unwrap_or_default();
                        (name.to_string_lossy().to_string(), Some(why))
                    }
                };
                inner.jobs.push(HintJob {
                    id: format!("{}-{}", crate::grab::now_ms(), inner.added),
                    path: film.path,
                    movie: film.movie,
                    title,
                    set,
                    state: if why.is_some() {
                        HintState::Failed
                    } else {
                        HintState::Wait
                    },
                    step: None,
                    share: 0.0,
                    left: None,
                    why,
                });
            }
        })?;
        self.tell();
        Ok(self.view())
    }

    pub fn remove(&self, ids: &[String]) -> Result<HintQueue, String> {
        let gone = self.edit(|inner| {
            if inner
                .active
                .as_ref()
                .is_some_and(|(id, _)| ids.contains(id))
            {
                inner.stop_active();
            }
            let (gone, kept) = std::mem::take(&mut inner.jobs)
                .into_iter()
                .partition::<Vec<_>, _>(|job| ids.contains(&job.id));
            inner.jobs = kept;
            // เรื่องที่ทำอยู่ เธรดเดินคิวลบให้หลังหยุดแล้ว
            let active = inner.active.as_ref().map(|(id, _)| id.clone());
            gone.into_iter()
                .filter(|job| Some(&job.id) != active.as_ref())
                .collect::<Vec<_>>()
        })?;
        for job in gone.iter().filter(|job| job.state == HintState::Wait) {
            self.host.dropped(job);
        }
        self.tell();
        Ok(self.view())
    }

    /// ไฟล์หนังย้ายจากในโปรแกรม เรื่องในคิวตามไป · คืนเรื่องที่ตามไปแบบก่อนกับหลังย้าย
    pub fn follow(
        &self,
        pairs: &[(String, String)],
        id_of: &dyn Fn(&str) -> String,
    ) -> Result<Vec<(HintJob, HintJob)>, String> {
        let moved = self.edit(|inner| {
            let mut moved = vec![];
            for (from, to) in pairs {
                for job in &mut inner.jobs {
                    if key(&job.path) == key(from) {
                        let before = job.clone();
                        job.path.clone_from(to);
                        job.movie = job.movie.take().map(|_| id_of(to));
                        moved.push((before, job.clone()));
                    }
                }
            }
            moved
        })?;
        if !moved.is_empty() {
            self.tell();
        }
        Ok(moved)
    }

    /// พักแล้วเรื่องที่ทำอยู่กลับเป็นรอ ชิ้นที่เสร็จแล้วยังอยู่
    pub fn run(self: &Arc<Self>, on: bool) -> Result<HintQueue, String> {
        let start = {
            let mut inner = self.inner.lock_strict()?;
            inner.running = on;
            if !on {
                inner.waits = None;
                inner.stop_active();
            }
            let walking = inner.walking;
            inner.walking |= on;
            on && !walking
        };
        if start {
            let queue = self.clone();
            std::thread::spawn(move || queue.walk());
        }
        self.tell();
        Ok(self.view())
    }

    fn walk(&self) {
        // ถือกับทิ้งในเธรดนี้ ตัวกันเครื่องหลับของ Windows จำตามเธรด
        let mut hold: Option<Box<dyn Any>> = None;
        loop {
            if !self.go_on() {
                break;
            }
            if hold.is_none() {
                let busy = self.host.busy();
                let waiting = busy.is_some();
                let news = {
                    let mut inner = self.inner.lock_peek();
                    inner.holding = !waiting;
                    let news = inner.waits != busy;
                    inner.waits = busy;
                    news
                };
                if news {
                    self.tell();
                }
                if waiting {
                    std::thread::sleep(ASK);
                    continue;
                }
                hold = Some(self.host.hold());
            }
            if let Err(why) = self.one() {
                actlog::note("คิวของ AI หยุดเดิน", &why);
                self.inner.lock_peek().running = false;
            }
        }
        drop(hold);
        self.tell();
    }

    /// ดูกับปิดรอบในล็อกเดียว เรื่องที่ใส่หรือกดเริ่มเข้ามาพอดีไม่ตกค้าง
    fn go_on(&self) -> bool {
        let closing = self.host.closing();
        let mut inner = self.inner.lock_peek();
        let waiting = inner.jobs.iter().any(|job| job.state == HintState::Wait);
        if inner.running && waiting && !closing {
            return true;
        }
        (inner.running, inner.walking, inner.holding) = (false, false, false);
        inner.waits = None;
        false
    }

    /// ทำเรื่องแรกที่รอ
    fn one(&self) -> Result<(), String> {
        let stop = Arc::new(AtomicBool::new(false));
        let job = self.record(|inner| {
            if !inner.running {
                return None;
            }
            let job = inner
                .jobs
                .iter_mut()
                .find(|job| job.state == HintState::Wait)?;
            job.state = HintState::Work;
            job.why = None;
            let job = job.clone();
            inner.active = Some((job.id.clone(), stop.clone()));
            Some(job)
        })?;
        let Some(job) = job else {
            return Ok(());
        };
        self.tell();
        let over = || stop.load(Ordering::SeqCst) || self.host.closing();
        let tell = |progress: Progress| self.moved(&job.id, progress);
        let work = AssertUnwindSafe(|| self.host.work(&job, &over, &tell));
        let done = catch_unwind(work)
            .unwrap_or_else(|_| Err(Miss::Broken("ระบบล้มกลางทาง ลองใหม่อีกครั้ง".into())));
        let gone = self.record(|inner| {
            inner.active = None;
            let Some(job) = inner.job(&job.id) else {
                return true;
            };
            job.left = None;
            match done {
                Ok(()) => {
                    (job.state, job.share, job.step) = (HintState::Done, 1.0, None);
                }
                Err(Miss::Stopped) => job.state = HintState::Wait,
                Err(Miss::Slow) => {
                    job.state = HintState::Failed;
                    job.why = Some("เครื่องไม่ตอบนานเกินไป ลองใหม่ตอนเครื่องว่าง".into());
                }
                Err(Miss::Broken(why)) => {
                    job.state = HintState::Failed;
                    job.why = Some(why);
                }
            }
            false
        })?;
        if gone {
            self.host.dropped(&job);
        }
        self.tell();
        Ok(())
    }

    fn moved(&self, id: &str, progress: Progress) {
        let news = {
            let mut inner = self.inner.lock_peek();
            let Some(job) = inner.job(id) else {
                return;
            };
            let step = job.step != Some(progress.step);
            job.step = Some(progress.step);
            // ความเร็วเปลี่ยนแล้วแถบไม่เดินถอยหลัง
            job.share = progress.share.max(job.share);
            job.left = Some(progress.left);
            let quiet = inner.told.is_some_and(|told| told.elapsed() < TELL);
            let news = step || !quiet;
            if news {
                inner.told = Some(Instant::now());
            }
            news
        };
        if news {
            self.tell();
        }
    }
}

#[cfg(test)]
#[path = "queue_tests.rs"]
mod tests;
