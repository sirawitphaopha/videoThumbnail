//! หาขอบดำกับภาพสลับเส้นของเรื่องในคิว เบื้องหลังทีละเรื่องหลังอ่านไฟล์เสร็จ (BUGS ข้อ 1074 · รายงานข้อ 18.2.4)
//! ไม่ทำระหว่างเข้ารหัส กดเริ่มคิวระหว่างหาอยู่ก็เลิกทันที แล้วหาต่อเมื่อคิวจบ · ปิดโปรแกรมกลางทาง เรื่องที่ยังไม่มีผลหาใหม่ตอนเปิด
use crate::app::finish::Trouble;
use std::collections::HashSet;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Arc;

use super::{EncodeItem, EncodeState, Queue};
use crate::app::actlog;
use crate::app::finish::{ApplyProblem, fail};
use crate::app::lock::LockExt;
use crate::vencode::look::EncodeLook;

impl EncodeItem {
    /// อ่านไฟล์ได้แล้วแต่ยังไม่ได้หา · เรื่องที่แปลงเสร็จแล้วไม่ต้องหา
    fn unseen(&self) -> bool {
        self.look.is_none()
            && self.source.is_some()
            && !matches!(self.state, EncodeState::Done | EncodeState::Work)
    }
}

impl Queue {
    pub(super) fn look_missing(self: &Arc<Self>) {
        let queue = self.clone();
        std::thread::spawn(move || {
            // หาไม่ได้ครั้งหนึ่งแล้วไม่ลองซ้ำจนกว่าเปิดโปรแกรมใหม่
            let mut failed = queue.unlookable.lock_or_recover();
            while let Some((id, path)) = queue.next_unseen(&failed) {
                match queue.find(&id, &path) {
                    Ok(found) => queue.seen(&path, &found),
                    Err(why) if why.kind == Trouble::Cancelled => {}
                    Err(why) => {
                        actlog::note("หาขอบดำของไฟล์ในคิว encode ไม่ได้", &why.detail.join(" "));
                        failed.insert(path);
                    }
                }
            }
            if let Err(why) = queue.settle() {
                actlog::note("จดผลหาขอบดำลงคิว encode ไม่ได้", &why);
            }
        });
    }

    /// เรื่องแรกที่ยังไม่ได้หา · ไฟล์เดียวกันที่เรื่องอื่นหาไว้แล้ว ใช้ผลเดิม
    fn next_unseen(&self, failed: &HashSet<String>) -> Option<(String, String)> {
        if self.host.closing() {
            return None;
        }
        loop {
            let next = self.look(|g| {
                if g.running {
                    return None;
                }
                let waiting = g.items.iter().filter(|i| i.unseen());
                let item = waiting
                    .filter(|i| !failed.contains(&i.job.src))
                    .map(|i| (i.id.clone(), i.job.src.clone()))
                    .next()?;
                let twin = g
                    .items
                    .iter()
                    .find(|i| i.job.src == item.1 && i.look.is_some());
                Some((item, twin.and_then(|t| t.look.clone())))
            });
            match next.ok()?? {
                ((_, path), Some(known)) => self.seen(&path, &known),
                (item, None) => return Some(item),
            }
        }
    }

    /// เลิกเมื่อเริ่มเข้ารหัส ปิดโปรแกรม หรือผู้ใช้เอาเรื่องนี้ออก
    fn find(&self, id: &str, path: &str) -> Result<EncodeLook, ApplyProblem> {
        let unwanted = || {
            self.host.closing()
                || self
                    .look(|g| g.running || g.items.iter().all(|i| i.id != id))
                    .unwrap_or(true)
        };
        catch_unwind(AssertUnwindSafe(|| self.host.look(path, &unwanted))).unwrap_or_else(|_| {
            Err(fail(
                Trouble::Other,
                "โปรแกรมทำงานผิดพลาดตอนดูไฟล์นี้",
                vec![path.into()],
            ))
        })
    }

    fn seen(&self, path: &str, found: &EncodeLook) {
        let kept = self.learn(|g| {
            let same = g.items.iter_mut().filter(|i| i.job.src == path);
            same.map(|item| {
                item.look = Some(found.clone());
                item.id.clone()
            })
            .collect()
        });
        if let Err(why) = kept {
            actlog::note("จดผลหาขอบดำลงคิว encode ไม่ได้", &why);
        }
    }
}

#[cfg(test)]
#[path = "looks_tests.rs"]
mod tests;
