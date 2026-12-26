//! คิวพร้อมใช้ในเทส กับชุดค่าและไฟล์ที่ใส่ลงไป แยกจาก testkit_tests.rs ที่เป็นของปลอมแทนเครื่องยนต์ (BUGS ข้อ 1069)
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

use super::host::Host;
use super::intake::{AddFile, Recipe};
use super::testkit::Fake;
use super::{EncodeItem, EncodeQueue, EncodeState, Queue, QueueProblem};
use crate::app::testkit::TempDir;
use crate::vencode::EncodeSet;
use crate::vencode::spec::EncodeSpec;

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
        // เขียนผลที่ค้างอยู่หลังหาครบ เทสที่แก้ไฟล์คิวเองต้องไม่โดนทับ
        self.until("เขียนผลลงไฟล์", |q| {
            q.broken.is_some() || self.queue.look(|g| !g.unsaved).unwrap()
        });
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
