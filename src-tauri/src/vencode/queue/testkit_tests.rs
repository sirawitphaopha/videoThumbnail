//! ของปลอมแทน Tauri กับเครื่องยนต์ ให้เทสสั่งได้ว่าเรื่องไหนเสร็จ พัง หรือค้างรอ (BUGS ข้อ 1069)
use crate::app::finish::Trouble;
use std::any::Any;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub use super::bench::*;
use super::host::{Host, Stop};
pub use super::paper::found;
use super::paper::two_languages;
use super::{EncodeItem, EncodeQueue, Finished};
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
    /// คิว AI ของหน้าติดแท็กเดินอยู่
    pub ai: AtomicBool,
    /// นาฬิกาปลอม มิลลิวินาที
    pub clock: AtomicI64,
    /// แจ้งเตือนที่ไม่ใช่เรื่องแปลงเสร็จ
    pub notes: Mutex<Vec<(String, String)>>,
    /// คำสั่งหลังเสร็จที่ถูกเรียก และให้ล้มไหม
    pub commands: Mutex<Vec<String>>,
    pub bad_command: AtomicBool,
    /// โค้ดหลังแปลงเสร็จล้มกลางทาง
    pub panic_after: AtomicBool,
    /// คำสั่งหลังเสร็จค้างจนกว่าจะถูกสั่งหยุด
    pub slow_command: AtomicBool,
    /// คิวตอนที่คำสั่งหลังเสร็จแต่ละครั้งถูกเรียก
    pub at_command: Mutex<Vec<EncodeQueue>>,
    /// เริ่มและจบเรียงตามที่เกิดจริง
    pub log: Mutex<Vec<String>>,
    working: AtomicUsize,
    pub most_at_once: AtomicUsize,
    pub ends: Mutex<Vec<Finished>>,
    /// บอกว่ารายการไฟล์ที่แปลงเปลี่ยนกี่ครั้ง
    pub listed: AtomicUsize,
    pub said: Mutex<Vec<EncodeQueue>>,
    /// ผลอ่านไฟล์กับผลหาขอบดำที่ส่งแยก
    pub learned: Mutex<Vec<Vec<EncodeItem>>>,
    /// แรมว่าง ไม่บอกคือไม่รู้ และถามไปกี่ครั้ง
    pub memory: Mutex<Option<u64>>,
    pub memory_asked: AtomicUsize,
    /// อ่านไฟล์หนึ่งใช้กี่มิลลิวินาที
    pub slow_reads: AtomicUsize,
    pub toasts: Mutex<Vec<(String, usize)>>,
    /// กำลังถือตัวกันปิดโปรแกรมกับกันหลับอยู่กี่ชุด
    pub held: AtomicUsize,
    pub estimate_high: AtomicUsize,
    pub tried: Mutex<Vec<String>>,
    pub reads: Mutex<Vec<String>>,
    pub trashed: Mutex<Vec<PathBuf>>,
    /// Windows ไม่ยอมส่งลงถัง
    pub no_bin: AtomicBool,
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
        let slow = self.slow_reads.load(Ordering::SeqCst) as u64;
        std::thread::sleep(Duration::from_millis(slow));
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
                Err(fail(Trouble::Other, "ดูไฟล์นี้ไม่สำเร็จ", vec![]))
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
            return Err(fail(Trouble::Tool, "ลองเข้ารหัสไม่สำเร็จ", vec![]));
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
                Act::Fail => Err(fail(
                    Trouble::Tool,
                    "เข้ารหัสภาพไม่สำเร็จ",
                    vec!["เหตุผล".into()],
                )),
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
    fn memory(&self) -> Option<u64> {
        self.memory_asked.fetch_add(1, Ordering::SeqCst);
        *self.memory.lock().unwrap()
    }
    fn adult(&self, path: &str) -> bool {
        path.contains("คลังผู้ใหญ่")
    }
    fn closing(&self) -> bool {
        self.closing.load(Ordering::SeqCst)
    }
    fn ai_busy(&self) -> bool {
        self.ai.load(Ordering::SeqCst)
    }
    fn hold(&self) -> Box<dyn Any> {
        self.held.fetch_add(1, Ordering::SeqCst);
        Box::new(Held(self.clone()))
    }
    fn trash(&self, file: &Path) -> Result<(), String> {
        if self.no_bin.load(Ordering::SeqCst) {
            return Err("ถังขยะเต็ม".into());
        }
        self.trashed.lock().unwrap().push(file.into());
        std::fs::remove_file(file).map_err(|e| e.to_string())
    }
    fn changed(&self, queue: &EncodeQueue) {
        self.said.lock().unwrap().push(queue.clone());
    }
    fn learned(&self, items: &[EncodeItem]) {
        self.learned.lock().unwrap().push(items.to_vec());
    }
    fn now(&self) -> i64 {
        self.clock.load(Ordering::SeqCst)
    }
    fn said(&self, title: &str, body: &str) {
        self.notes.lock().unwrap().push((title.into(), body.into()));
    }
    fn after_each(&self, item: &EncodeItem, made: &EncodeResult, stop: Stop) -> Result<(), String> {
        assert!(!made.path.is_empty());
        self.commands.lock().unwrap().push(item.title.clone());
        assert!(
            !self.panic_after.load(Ordering::SeqCst),
            "ล้มหลังแปลงเสร็จ (ตั้งใจในเทส)"
        );
        let now = self.said.lock().unwrap().last().cloned().unwrap();
        self.at_command.lock().unwrap().push(now);
        while self.slow_command.load(Ordering::SeqCst) {
            if stop() {
                return Err("หยุดตามที่สั่ง".into());
            }
            std::thread::sleep(Duration::from_millis(1));
        }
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
