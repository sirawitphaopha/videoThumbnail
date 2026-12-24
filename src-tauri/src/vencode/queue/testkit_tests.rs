//! ของปลอมแทน Tauri กับเครื่องยนต์ ให้เทสสั่งได้ว่าเรื่องไหนเสร็จ พัง หรือค้างรอ (BUGS ข้อ 1069)
use std::any::Any;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::host::{Host, Stop};
use super::intake::{AddFile, Recipe};
pub use super::paper::found;
use super::paper::two_languages;
use super::{EncodeItem, EncodeQueue, EncodeState, Finished, Queue, QueueProblem};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::testkit::{TempDir, tools};
use crate::vencode::cmds::Before;
use crate::vencode::look::EncodeLook;
use crate::vencode::segment::Split;
use crate::vencode::size::Estimate;
use crate::vencode::source::{self, SourceInfo};
use crate::vencode::spec::{EncodeJob, EncodeResult, EncodeSpec};
use crate::vencode::target::CrfFound;
pub use crate::vencode::target::testkit::{FOUND, answer};
use crate::vencode::{Ctx, EncodeSet, run};

/// เรื่องนี้ทำแล้วเป็นยังไง ไม่ได้บอกคือเสร็จทันที
#[derive(Clone, Copy, PartialEq)]
pub enum Act {
    Done,
    Fail,
    /// ค้างจนกว่าจะเปลี่ยนเป็นอย่างอื่น หรือถูกสั่งหยุด
    Hold,
    Panic,
}

#[derive(Default)]
pub struct World {
    pub set: Mutex<EncodeSet>,
    acts: Mutex<HashMap<String, Act>>,
    pub free: AtomicUsize,
    pub closing: AtomicBool,
    /// นาฬิกาปลอม มิลลิวินาที
    pub clock: AtomicI64,
    /// แจ้งเตือนที่ไม่ใช่เรื่องแปลงเสร็จ
    pub notes: Mutex<Vec<(String, String)>>,
    /// คำสั่งหลังเสร็จที่ถูกเรียก และให้ล้มไหม
    pub commands: Mutex<Vec<String>>,
    pub bad_command: AtomicBool,
    /// เริ่มและจบเรียงตามที่เกิดจริง
    pub log: Mutex<Vec<String>>,
    working: AtomicUsize,
    pub most_at_once: AtomicUsize,
    pub ends: Mutex<Vec<Finished>>,
    /// บอกว่ารายการไฟล์ที่แปลงเปลี่ยนกี่ครั้ง
    pub listed: AtomicUsize,
    pub said: Mutex<Vec<EncodeQueue>>,
    pub toasts: Mutex<Vec<(String, usize)>>,
    /// กำลังถือตัวกันปิดโปรแกรมกับกันหลับอยู่กี่ชุด
    pub held: AtomicUsize,
    pub estimate_high: AtomicUsize,
    pub tried: Mutex<Vec<String>>,
    pub reads: Mutex<Vec<String>>,
    pub trashed: Mutex<Vec<PathBuf>>,
    /// ไฟล์ที่ถูกหาขอบดำ เรียงตามที่เริ่มและจบจริง
    pub looks: Mutex<Vec<String>>,
    /// ให้การหาค้างจนกว่าจะถูกสั่งเลิก
    pub slow_looks: AtomicBool,
    /// ใช้เครื่องยนต์จริงแทนของปลอม
    pub engine: AtomicBool,
    /// เครื่องยนต์จริงแบ่งท่อนละกี่วินาที ศูนย์คือเท่าโปรแกรมจริง
    pub long: AtomicUsize,
    /// เรื่องที่ทำคะแนนที่ตั้งไม่ได้
    cannot: Mutex<Vec<String>>,
    /// ที่รู้ก่อนเริ่มแปลงกับค่าที่ใช้แปลงจริง
    pub coded: Mutex<Vec<(Before, EncodeSpec)>>,
}

#[derive(Clone)]
pub struct Fake(pub Arc<World>);

impl std::ops::Deref for Fake {
    type Target = World;
    fn deref(&self) -> &World {
        &self.0
    }
}

impl Fake {
    pub fn act(&self, name: &str, act: Act) {
        self.acts.lock().unwrap().insert(name.into(), act);
    }
    fn act_of(&self, name: &str) -> Act {
        let acts = self.acts.lock().unwrap();
        acts.get(name).copied().unwrap_or(Act::Done)
    }
    pub fn jobs(&self, jobs: u8) {
        self.set.lock().unwrap().jobs = jobs;
    }
    pub fn log(&self) -> Vec<String> {
        self.log.lock().unwrap().clone()
    }
    fn note(&self, text: String) {
        self.log.lock().unwrap().push(text);
    }
    /// เรื่องนี้ทำคะแนนที่ตั้งไม่ได้
    pub fn cannot(&self, name: &str) {
        self.cannot.lock().unwrap().push(name.into());
    }
    pub fn free_gb(&self, gb: usize) {
        self.free.store(gb << 30, Ordering::SeqCst);
    }
}

pub fn name_of(path: &str) -> String {
    let stem = Path::new(path).file_stem().unwrap();
    stem.to_string_lossy().into()
}

struct Held(Fake);
impl Drop for Held {
    fn drop(&mut self) {
        self.0.held.fetch_sub(1, Ordering::SeqCst);
    }
}

impl Host for Fake {
    fn settings(&self) -> EncodeSet {
        self.set.lock().unwrap().clone()
    }
    fn source(&self, path: &Path) -> Result<SourceInfo, String> {
        let name = name_of(&path.to_string_lossy());
        self.reads.lock().unwrap().push(name.clone());
        if self.engine.load(Ordering::SeqCst) {
            return source::read(&tools(), path);
        }
        if name.contains("อ่านไม่ได้") {
            return Err("อ่านไฟล์นี้ไม่ได้".into());
        }
        assert!(!name.contains("ล้มตอนอ่าน"), "ล้มตอนอ่าน (ตั้งใจในเทส)");
        Ok(two_languages(path))
    }
    fn look(&self, path: &str, stop: Stop) -> Result<EncodeLook, ApplyProblem> {
        let name = name_of(path);
        self.looks.lock().unwrap().push(format!("เริ่ม {name}"));
        while self.slow_looks.load(Ordering::SeqCst) && !stop() {
            std::thread::sleep(Duration::from_millis(1));
        }
        let made = match () {
            () if stop() => Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None)),
            () if name.contains("ดูไม่ได้") => {
                Err(fail("other", "ดูไฟล์นี้ไม่สำเร็จ", vec![]))
            }
            () => Ok(found()),
        };
        self.looks.lock().unwrap().push(format!("จบ {name}"));
        made
    }
    fn estimate(&self, id: &str, job: &EncodeJob, stop: Stop) -> Result<Estimate, ApplyProblem> {
        let name = name_of(&job.src);
        assert!(!id.is_empty() && !job.out_dir.is_empty());
        self.tried.lock().unwrap().push(name.clone());
        while self.act_of(&name) == Act::Hold && !stop() {
            std::thread::sleep(Duration::from_millis(1));
        }
        if stop() {
            return Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None));
        }
        if self.act_of(&name) == Act::Fail {
            return Err(fail("tool", "ลองเข้ารหัสไม่สำเร็จ", vec![]));
        }
        let high = self.estimate_high.load(Ordering::SeqCst) as u64;
        Ok(Estimate {
            bytes: high,
            low: high,
            high,
            ..Estimate::default()
        })
    }
    fn hunt(
        &self,
        _id: &str,
        job: &EncodeJob,
        _before: Before,
        stop: Stop,
    ) -> Result<CrfFound, ApplyProblem> {
        let name = name_of(&job.src);
        self.note(format!("หา {name}"));
        while self.act_of(&name) == Act::Hold && !stop() {
            std::thread::sleep(Duration::from_millis(1));
        }
        if stop() {
            return Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None));
        }
        let cannot = self.cannot.lock().unwrap().contains(&name);
        Ok(answer((!cannot).then_some(FOUND)))
    }
    fn encode(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<EncodeResult, ApplyProblem> {
        self.coded.lock().unwrap().push((before, job.spec.clone()));
        let stop = || stop() || self.closing.load(Ordering::SeqCst);
        let name = name_of(&job.src);
        let now = self.working.fetch_add(1, Ordering::SeqCst) + 1;
        self.most_at_once.fetch_max(now, Ordering::SeqCst);
        self.note(format!("เริ่ม {name}"));
        let made = if self.engine.load(Ordering::SeqCst) {
            let long = match self.long.load(Ordering::SeqCst) {
                0 => crate::vencode::segment::LONG,
                secs => secs as f64,
            };
            let split = Split {
                id,
                seconds: before.seconds,
                jobs: 200,
                long,
            };
            really_encode(job, &split, before.expect, &stop)
        } else {
            while self.act_of(&name) == Act::Hold && !stop() {
                std::thread::sleep(Duration::from_millis(1));
            }
            match self.act_of(&name) {
                _ if stop() => Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None)),
                Act::Fail => Err(fail("tool", "เข้ารหัสภาพไม่สำเร็จ", vec!["เหตุผล".into()])),
                Act::Panic => {
                    self.working.fetch_sub(1, Ordering::SeqCst);
                    panic!("ล้มกลางงาน (ตั้งใจในเทส)")
                }
                _ => Ok(EncodeResult {
                    path: format!("{}\\{name}.mkv", job.out_dir),
                    size: 100_000_000,
                    src_size: 400_000_000,
                    ..EncodeResult::default()
                }),
            }
        };
        self.note(format!("จบ {name}"));
        self.working.fetch_sub(1, Ordering::SeqCst);
        made
    }
    fn free(&self, _dir: &str) -> u64 {
        self.free.load(Ordering::SeqCst) as u64
    }
    fn adult(&self, path: &str) -> bool {
        path.contains("คลังผู้ใหญ่")
    }
    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
    fn hold(&self) -> Box<dyn Any> {
        self.held.fetch_add(1, Ordering::SeqCst);
        Box::new(Held(self.clone()))
    }
    fn trash(&self, file: &Path) -> Result<(), String> {
        self.trashed.lock().unwrap().push(file.into());
        std::fs::remove_file(file).map_err(|e| e.to_string())
    }
    fn changed(&self, queue: &EncodeQueue) {
        self.said.lock().unwrap().push(queue.clone());
    }
    fn now(&self) -> i64 {
        self.clock.load(Ordering::SeqCst)
    }
    fn said(&self, title: &str, body: &str) {
        self.notes.lock().unwrap().push((title.into(), body.into()));
    }
    fn after_each(&self, item: &EncodeItem, made: &EncodeResult, _: Stop) -> Result<(), String> {
        assert!(!made.path.is_empty());
        self.commands.lock().unwrap().push(item.title.clone());
        if self.bad_command.load(Ordering::SeqCst) {
            return Err("จบด้วยรหัส 3".into());
        }
        Ok(())
    }
    fn after_all(&self, end: &Finished) -> Result<(), String> {
        let text = format!("หมดคิว {} {}", end.done, end.failed);
        self.commands.lock().unwrap().push(text);
        Ok(())
    }
    fn item_done(&self, item: &EncodeItem, left: usize) {
        assert!(item.result.is_some());
        self.toasts.lock().unwrap().push((item.title.clone(), left));
    }
    fn listed(&self) {
        self.listed.fetch_add(1, Ordering::SeqCst);
    }
    fn finished(&self, end: Finished) {
        self.ends.lock().unwrap().push(end);
    }
}

fn really_encode(
    job: &EncodeJob,
    split: &Split,
    expect: Option<u64>,
    stop: &(dyn Fn() -> bool + Sync),
) -> Result<EncodeResult, ApplyProblem> {
    let work = TempDir::new("venc-queue-work");
    run::encode_split(
        job,
        &Ctx {
            tools: &tools(),
            work: work.path(),
            user_encoders: work.path(),
            priority: "normal",
            expect,
            stop,
            emit: &|_| {},
        },
        split,
    )
}

/// คิวที่ปิดตัวเองตอนจบเทส · เธรดเบื้องหลังที่ยังเขียนไฟล์อยู่จะสร้างโฟลเดอร์ชั่วคราวกลับมา เทสรอบหลังที่ได้ชื่อเดียวกันเจอคิวเก่า
pub struct Open {
    queue: Arc<Queue>,
    world: Fake,
}

impl std::ops::Deref for Open {
    type Target = Arc<Queue>;
    fn deref(&self) -> &Arc<Queue> {
        &self.queue
    }
}

impl Drop for Open {
    fn drop(&mut self) {
        self.world.closing.store(true, Ordering::SeqCst);
        let start = Instant::now();
        while Arc::strong_count(&self.queue) > 1 && start.elapsed() < Duration::from_secs(20) {
            std::thread::sleep(Duration::from_millis(1));
        }
    }
}

/// คิวพร้อมใช้ กับโฟลเดอร์ของมัน · ลำดับช่องสำคัญ คิวต้องปิดก่อนลบโฟลเดอร์
pub struct Bench {
    pub queue: Open,
    pub world: Fake,
    pub dir: TempDir,
}

fn open(dir: TempDir, set: EncodeSet) -> Bench {
    let world = Fake(Arc::default());
    world.free_gb(1000);
    *world.set.lock().unwrap() = set;
    let queue = Open {
        queue: Queue::open(dir.path(), Box::new(world.clone())),
        world: world.clone(),
    };
    Bench { queue, world, dir }
}

pub fn bench(tag: &str) -> Bench {
    let dir = TempDir::new(tag);
    let set = EncodeSet {
        dir: dir.path().join("แปลงแล้ว").to_string_lossy().into(),
        ..EncodeSet::default()
    };
    open(dir, set)
}

impl Bench {
    /// ปิดแล้วเปิดโปรแกรมใหม่ ค่าตั้งเดิม
    pub fn reopen(self) -> Self {
        let set = self.world.settings();
        drop(self.queue);
        open(self.dir, set)
    }

    pub fn add(&self, names: &[&str]) -> Vec<String> {
        let ids = self.add_as(names, &recipe("crf")).unwrap();
        self.until("อ่านไฟล์ครบ", |q| {
            q.items.iter().all(|i| !i.unread())
        });
        // หาขอบดำเบื้องหลังเขียนไฟล์คิวด้วย เทสที่จะแก้ไฟล์เองต้องรอให้จบก่อน
        let looks = !self.queue.view().running && !self.world.slow_looks.load(Ordering::SeqCst);
        if looks {
            self.until("หาขอบดำครบ", |q| {
                let waits = |i: &&EncodeItem| is(EncodeState::Wait)(i) && i.bad.is_none();
                q.items
                    .iter()
                    .filter(waits)
                    .all(|i| i.look.is_some() || i.title.contains("ดูไม่ได้"))
            });
        }
        ids
    }
    pub fn add_as(&self, names: &[&str], recipe: &Recipe) -> Result<Vec<String>, QueueProblem> {
        let files = names.iter().map(|n| file(&format!("D:\\หนัง\\{n}.mkv")));
        self.queue.add(files.collect(), recipe)
    }

    /// รอจนคิวเป็นอย่างที่บอก ของปลอมเสร็จในไม่กี่มิลลิวินาที · เครื่องยนต์จริงรันต่ำกว่าปกติ เครื่องที่งานอื่นใช้เต็มจึงช้าได้หลายเท่า
    pub fn until(&self, what: &str, ok: impl Fn(&EncodeQueue) -> bool) -> EncodeQueue {
        let start = Instant::now();
        let limit = if self.world.engine.load(Ordering::SeqCst) {
            120
        } else {
            20
        };
        loop {
            let view = self.queue.view();
            if ok(&view) {
                return view;
            }
            assert!(
                start.elapsed() < Duration::from_secs(limit),
                "รอนานเกินไป {what}\n{}\n{:?}",
                self.states(),
                self.world.log()
            );
            std::thread::sleep(Duration::from_millis(1));
        }
    }
    pub fn until_idle(&self) -> EncodeQueue {
        self.until("คิวจบ", |q| !q.running);
        // ปล่อยตัวกันปิดโปรแกรมหลังบอกหน้าจอว่าจบ
        self.until(
            "ปล่อยของที่ถือไว้",
            |_| self.world.held.load(Ordering::SeqCst) == 0,
        )
    }

    /// สถานะตามลำดับในคิว เช่น a done b wait
    pub fn states(&self) -> String {
        let items = self.queue.view().items;
        let words = items.iter().map(|i| {
            let state = serde_json::to_value(i.state).unwrap();
            format!("{} {}", i.title, state.as_str().unwrap())
        });
        words.collect::<Vec<_>>().join(" ")
    }
    pub fn item(&self, id: &str) -> EncodeItem {
        let items = self.queue.view().items;
        items.into_iter().find(|i| i.id == id).unwrap()
    }
    /// คิวตามที่อยู่ในไฟล์ตอนนี้
    pub fn saved(&self) -> serde_json::Value {
        let text = std::fs::read(self.queue_file()).unwrap();
        serde_json::from_slice(&text).unwrap()
    }
    pub fn queue_file(&self) -> PathBuf {
        self.dir.path().join("encode-queue.json")
    }
}

pub fn file(path: &str) -> AddFile {
    AddFile {
        path: path.into(),
        ..AddFile::default()
    }
}

/// ชุดค่า mode คือวิธีคุมคุณภาพ crf หรือ size
pub fn recipe(mode: &str) -> Recipe {
    let mut spec = EncodeSpec::default();
    spec.video.rate.mode = mode.into();
    spec.video.rate.size_mb = 50.0;
    Recipe {
        spec,
        preset: format!("test-{mode}"),
        preset_name: format!("ชุด {mode}"),
        out: String::new(),
    }
}

pub fn is(state: EncodeState) -> impl Fn(&EncodeItem) -> bool {
    move |i| i.state == state
}
