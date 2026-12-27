//! ตัวคิว ข้อมูลหนึ่งก้อนหลังล็อกหนึ่งตัว กับทางแก้สามทาง (BUGS ข้อ 1069)
//! edit คำสั่งของผู้ใช้ บันทึกไม่ได้คืนของเดิมทั้งหมด · record ความจริงที่เกิดแล้วระหว่างเดินคิว บันทึกไม่ได้ก็ไม่ย้อน · steer ธงที่ไม่จำข้ามการเปิดโปรแกรม
//! learn ของที่หาใหม่ได้จากไฟล์หนัง เช่นผลอ่านไฟล์ เขียนลงดิสก์เป็นช่วง ส่งหน้าจอเฉพาะเรื่องที่เปลี่ยน
//! 🔴 ห้ามถือล็อกของคิวระหว่างเรียกเครื่องมือหรือส่งหน้าจอ · ล็อกเป็นพิษคืนข้อผิดพลาด ไม่บันทึกข้อมูลครึ่งทางทับของดี (app/lock.rs)
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use super::host::Host;
use super::memory::Memory;
use super::parts::Home;
use super::sources::Sources;
use super::{EncodeItem, EncodeQueue, Finished, QueueProblem, file};
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::vencode::power::After;

/// ผลที่หาใหม่ได้เขียนลงดิสก์ห่างกันอย่างน้อยเท่านี้ ใส่ทั้งคลังเขียนทั้งก้อนทุกเรื่องคือเขียนหลาย GB (BUGS ข้อ 1235)
const LEARN_GAP: Duration = Duration::from_secs(3);

pub struct Queue {
    folder: PathBuf,
    inner: Mutex<Inner>,
    /// คิวเปลี่ยน ปลุกเธรดเดินคิว
    woken: Condvar,
    /// ส่งหน้าจอทีละก้อน ก้อนหลังสุดที่หน้าจอได้จึงใหม่สุดเสมอ
    turn: Mutex<()>,
    /// กดเริ่มซ้อนกันทำทีละครั้ง
    pub(super) begin: Mutex<()>,
    /// กดหยุดระหว่างตรวจก่อนเริ่ม
    pub(super) begin_stop: AtomicBool,
    /// อ่านไฟล์เบื้องหลังทีละรอบ
    pub(super) reading: Mutex<()>,
    /// หาขอบดำเบื้องหลังทีละเรื่อง จำไฟล์ที่หาไม่ได้
    pub(super) unlookable: Mutex<HashSet<String>>,
    pub(super) sources: Sources,
    pub(super) memory: Mutex<Memory>,
    pub(super) host: Box<dyn Host>,
}

#[derive(Default)]
pub(super) struct Inner {
    pub items: Vec<EncodeItem>,
    /// โฟลเดอร์ที่อาจมีท่อนค้างอยู่ (parts.rs)
    pub parts: Vec<Home>,
    pub running: bool,
    pub pausing: bool,
    pub stopping: bool,
    pub after: After,
    /// เริ่มเฉพาะเรื่องพวกนี้ ไม่มีคือทุกเรื่องที่รอ
    pub scope: Option<HashSet<String>>,
    /// เรื่องที่กำลังทำ กับธงหยุดของเรื่องนั้น
    pub active: HashMap<String, Arc<AtomicBool>>,
    /// เรื่องที่กำลังลบท่อนเก่า ลบเสร็จค่อยหยิบ ไม่งั้นลบท่อนใหม่ไปด้วย · ลบซ้อนกันได้ ชื่อจึงซ้ำได้
    pub clearing: Vec<String>,
    pub tally: Finished,
    pub start_at: Option<i64>,
    pub missed: Option<QueueProblem>,
    broken: Option<String>,
    /// สิ่งที่เกิดขึ้นแล้วแต่จดลงไฟล์ไม่ได้ เพราะอะไร · เขียนได้เมื่อไหร่หายเอง
    unwritten: Option<String>,
    main_ok: bool,
    /// มีผลที่ยังไม่ได้เขียนลงดิสก์
    pub unsaved: bool,
    /// เขียนลงดิสก์ครั้งล่าสุด
    saved: Option<Instant>,
}

impl Inner {
    pub fn item(&mut self, id: &str) -> Option<&mut EncodeItem> {
        self.items.iter_mut().find(|i| i.id == id)
    }
}

impl Queue {
    /// folder คือโฟลเดอร์ข้อมูลของโปรแกรม
    pub fn open(folder: &Path, host: Box<dyn Host>) -> Arc<Self> {
        let read = file::load(&folder.join("encode-queue.json"));
        let queue = Arc::new(Self {
            folder: folder.to_path_buf(),
            inner: Mutex::new(Inner {
                items: read.items,
                parts: read.parts,
                main_ok: read.main_ok,
                broken: read.broken,
                ..Inner::default()
            }),
            woken: Condvar::new(),
            turn: Mutex::default(),
            begin: Mutex::default(),
            begin_stop: AtomicBool::default(),
            reading: Mutex::default(),
            unlookable: Mutex::default(),
            sources: Sources::default(),
            memory: Mutex::default(),
            host,
        });
        // ปิดโปรแกรมไปก่อนอ่านไฟล์ครบ หรือกลางเรื่องที่แบ่งท่อน
        queue.read_missing();
        queue.find_parts();
        queue
    }

    /// อ่านไฟล์คิวที่อ่านไม่ได้ตอนเปิดโปรแกรมอีกครั้ง ไฟล์อาจถูกโปรแกรมอื่นจับไว้ตอนนั้น
    /// fresh ยังอ่านไม่ได้ก็เก็บไฟล์เดิมไว้ชื่ออื่นแล้วเริ่มคิวว่าง · คิวที่อ่านได้อยู่แล้วไม่แตะ
    pub fn reopen(self: &Arc<Self>, fresh: bool) -> Result<(), QueueProblem> {
        let path = self.folder.join("encode-queue.json");
        {
            let mut g = self.inner.lock_strict()?;
            if g.broken.is_none() {
                return Ok(());
            }
            let mut read = file::load(&path);
            if fresh && read.broken.is_some() {
                file::set_aside(&path)?;
                read = file::load(&path);
            }
            g.items = read.items;
            g.parts = read.parts;
            g.main_ok = read.main_ok;
            g.broken = read.broken;
        }
        self.announce();
        self.read_missing();
        self.find_parts();
        Ok(())
    }

    pub(in crate::vencode) fn history(&self) -> PathBuf {
        self.folder.join("encodes.json")
    }

    pub fn view(&self) -> EncodeQueue {
        let g = self.inner.lock_peek();
        EncodeQueue {
            items: g.items.clone(),
            running: g.running,
            pausing: g.pausing,
            stopping: g.stopping,
            after: g.after,
            broken: g.broken.clone(),
            unwritten: g.unwritten.clone(),
            start_at: g.start_at,
            missed: g.missed.clone(),
        }
    }

    /// อ่านของข้างในโดยไม่แก้
    pub(super) fn look<T>(&self, read: impl FnOnce(&Inner) -> T) -> Result<T, String> {
        Ok(read(&*self.inner.lock_strict()?))
    }

    /// แก้รายการตามคำสั่งของผู้ใช้ · ทำไม่ได้หรือบันทึกไม่ได้ รายการกลับเป็นเหมือนก่อนสั่ง
    pub(super) fn edit<T>(
        &self,
        change: impl FnOnce(&mut Vec<EncodeItem>) -> Result<T, QueueProblem>,
    ) -> Result<T, QueueProblem> {
        let made = {
            let mut g = self.inner.lock_strict()?;
            if let Some(why) = &g.broken {
                return Err(QueueProblem::new(
                    "broken",
                    "อ่านไฟล์คิวไม่ได้ จึงยังแก้คิวไม่ได้",
                    vec![why.clone()],
                ));
            }
            let before = g.items.clone();
            let made = change(&mut g.items).and_then(|made| {
                self.save(&mut g)?;
                Ok(made)
            });
            if made.is_err() {
                g.items = before;
            }
            made
        }?;
        self.announce();
        Ok(made)
    }

    /// จดสิ่งที่เกิดขึ้นแล้ว เช่น แปลงเสร็จ · บันทึกลงไฟล์ไม่ได้ก็ยังเป็นความจริง เดินต่อแล้วบอกบนจอ
    /// เดิมจดลงบันทึกการใช้งานอย่างเดียว ปิดโปรแกรมแล้วเรื่องที่เสร็จกลับเป็นรอโดยไม่มีใครรู้ (AUDIT encode ข้อ 72)
    pub(super) fn record<T>(&self, change: impl FnOnce(&mut Inner) -> T) -> Result<T, String> {
        let made = {
            let mut g = self.inner.lock_strict()?;
            let made = change(&mut g);
            if let Err(why) = self.save(&mut g) {
                actlog::note("คิว encode", &why);
                g.unwritten = Some(why);
            }
            made
        };
        self.announce();
        Ok(made)
    }

    /// จดผลที่หาใหม่ได้จากไฟล์หนัง change คืนเลขเรื่องที่เปลี่ยน · ไฟดับก่อนเขียน เปิดใหม่แล้วหาใหม่
    pub(super) fn learn(
        &self,
        change: impl FnOnce(&mut Inner) -> HashSet<String>,
    ) -> Result<(), String> {
        let (ids, caught_up) = {
            let mut g = self.inner.lock_strict()?;
            let behind = g.unwritten.is_some();
            let ids = change(&mut g);
            g.unsaved |= !ids.is_empty();
            if g.saved.is_none_or(|at| at.elapsed() >= LEARN_GAP) {
                self.write_learned(&mut g);
            }
            (ids, behind && g.unwritten.is_none())
        };
        if caught_up {
            self.announce();
        }
        {
            let _turn = self.turn.lock_or_recover();
            // อ่านใหม่หลังได้คิวส่ง ก้อนที่ส่งทีหลังจึงใหม่กว่าเสมอ
            let items = self.look(|g| {
                let ours = g.items.iter().filter(|i| ids.contains(&i.id));
                ours.cloned().collect::<Vec<_>>()
            })?;
            if !items.is_empty() {
                self.host.learned(&items);
            }
        }
        self.woken.notify_all();
        Ok(())
    }

    /// ผู้ใช้ทำที่ว่างแล้ว จดที่ค้างอยู่ลงไฟล์อีกครั้ง
    pub fn write_again(&self) -> Result<(), QueueProblem> {
        let made = self.save(&mut *self.inner.lock_strict()?);
        self.announce();
        Ok(made?)
    }

    /// หาครบแล้ว เขียนที่ค้างอยู่
    pub(super) fn settle(&self) -> Result<(), String> {
        self.write_learned(&mut *self.inner.lock_strict()?);
        Ok(())
    }

    fn write_learned(&self, g: &mut Inner) {
        if g.unsaved
            && let Err(why) = self.save(g)
        {
            actlog::note("คิว encode", &why);
        }
    }

    /// ธงของการเดินคิว ไม่ลงไฟล์
    pub(super) fn steer<T>(&self, change: impl FnOnce(&mut Inner) -> T) -> Result<T, String> {
        let made = change(&mut *self.inner.lock_strict()?);
        self.announce();
        Ok(made)
    }

    fn save(&self, g: &mut Inner) -> Result<(), String> {
        // เขียนไม่ได้ก็นับว่าลองแล้ว ผลที่หาใหม่ได้ไม่ลองถี่ทุกเรื่อง
        g.saved = Some(Instant::now());
        if g.broken.is_some() {
            return Err("ไฟล์คิวเสีย ไม่เขียนทับ".into());
        }
        let all = file::Saving {
            items: &g.items,
            parts: &g.parts,
        };
        file::save(&self.folder.join("encode-queue.json"), &all, g.main_ok)?;
        g.main_ok = true;
        (g.unsaved, g.unwritten) = (false, None);
        Ok(())
    }

    fn announce(&self) {
        {
            let _turn = self.turn.lock_or_recover();
            self.host.changed(&self.view());
        }
        self.woken.notify_all();
    }

    /// รอจนคิวเปลี่ยนหรือครบเวลา · เปลี่ยนพอดีก่อนรอจะไม่เห็น จึงต้องมีเวลาจำกัดเสมอ
    pub(super) fn rest(&self, limit: Duration) {
        if let Ok(g) = self.inner.lock() {
            drop(self.woken.wait_timeout(g, limit));
        }
    }
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
