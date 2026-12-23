//! ตรวจก่อนเริ่มคิว (BUGS ข้อ 1069) · มีข้อที่ใช้ด้วยกันไม่ได้หรือที่ว่างไม่พอ ไม่เริ่มเลย บอกเหตุผล ไม่ปล่อยให้รู้ตอนเช้าว่าล้มทั้งคิว
//! ไฟล์ที่อ่านไม่ได้ไม่ขวางเรื่องอื่น ถึงคิวแล้วเป็นไม่สำเร็จพร้อมเหตุผล
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use super::intake::Read;
use super::space::Sources;
use super::{EncodeItem, EncodeState, Queue, QueueProblem};
use crate::app::lock::LockExt;
use crate::vencode::EncodeSet;
use crate::vencode::problems::problems;

/// บอกข้อที่ขัดกันไม่เกินนี้ ทั้งคิวใช้ชุดเดียวกันจะผิดซ้ำกันทุกเรื่อง
const MOST_LINES: usize = 8;

impl Queue {
    /// ids ว่างคือทุกเรื่องที่รอ · กำลังเดินอยู่แล้ว เพิ่มเรื่องที่เลือกเข้ารอบเดิม และเลิกพัก
    pub fn start(self: &Arc<Self>, ids: Option<&[String]>) -> Result<(), QueueProblem> {
        let _one_at_a_time = self.begin.lock_or_recover();
        self.begin_stop.store(false, Ordering::SeqCst);
        // ลองคาดขนาดหลายเรื่องใช้เวลาเป็นนาที ปิดโปรแกรมระหว่างนี้ต้องถามก่อน
        let _hold = self.host.hold();
        let ids = ids.filter(|ids| !ids.is_empty());
        let read = self.read_waiting(ids)?;
        let items = self.waiting(ids)?;
        // ไม่มีเรื่องรอแต่คิวยังเดินอยู่ กดเริ่มคือเลิกพัก
        if items.is_empty() && self.look(|g| g.running)? {
            return Ok(self.launch(ids)?);
        }
        if items.is_empty() {
            return Err(QueueProblem::new("empty", "ไม่มีเรื่องที่รอทำ", vec![]));
        }
        let set = self.host.settings();
        make_folders(&items, &set)?;
        refuse_conflicts(&items, &read)?;
        self.check_space(&items, &read, &set)?;
        if self.begin_stopped() {
            return Err(stopped());
        }
        Ok(self.launch(ids)?)
    }

    /// กดหยุดหรือปิดโปรแกรมระหว่างตรวจก่อนเริ่ม
    pub(super) fn begin_stopped(&self) -> bool {
        self.begin_stop.load(Ordering::SeqCst) || self.host.closing()
    }

    fn waiting(&self, ids: Option<&[String]>) -> Result<Vec<EncodeItem>, String> {
        self.look(|g| {
            let waiting = g.items.iter().filter(|i| i.state == EncodeState::Wait);
            waiting
                .filter(|i| ids.is_none_or(|ids| ids.contains(&i.id)))
                .cloned()
                .collect()
        })
    }

    /// อ่านไฟล์ของเรื่องที่จะทำให้ครบ ไฟล์ที่ไม่เปลี่ยนใช้ผลที่จำไว้
    fn read_waiting(&self, ids: Option<&[String]>) -> Result<Sources, QueueProblem> {
        let todo: Vec<_> = self
            .waiting(ids)?
            .into_iter()
            .map(|i| (i.id, i.job.src))
            .collect();
        let mut good = HashMap::new();
        self.read_many(&todo, &|| self.begin_stopped(), |batch: Vec<Read>| {
            self.keep(&batch)?;
            let ok = batch
                .into_iter()
                .filter_map(|(id, read)| Some((id, read.ok()?)));
            good.extend(ok);
            Ok(())
        })?;
        if self.begin_stopped() {
            return Err(stopped());
        }
        Ok(good)
    }
}

fn stopped() -> QueueProblem {
    QueueProblem::new("cancelled", "หยุดแล้ว", vec!["ยังไม่ได้เริ่มแปลงเรื่องไหน".into()])
}

/// โฟลเดอร์ปลายทางต้องใช้ได้ก่อนเริ่ม ไม่งั้นล้มทีละเรื่องจนหมดคิว
fn make_folders(items: &[EncodeItem], set: &EncodeSet) -> Result<(), QueueProblem> {
    let mut dirs: Vec<&str> = items.iter().map(|i| i.folder(set)).collect();
    dirs.sort_unstable();
    dirs.dedup();
    for dir in dirs {
        if dir.is_empty() {
            return Err(QueueProblem::new(
                "folder",
                "ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์",
                vec![],
            ));
        }
        std::fs::create_dir_all(dir).map_err(|e| {
            let why = e
                .raw_os_error()
                .map_or_else(|| e.to_string(), crate::app::tools::win_reason);
            QueueProblem::new("folder", "เปิดโฟลเดอร์เก็บไฟล์ไม่ได้", vec![dir.into(), why])
        })?;
    }
    Ok(())
}

/// ค่าที่ใช้ด้วยกันไม่ได้ของทุกเรื่องที่จะทำ
fn refuse_conflicts(items: &[EncodeItem], read: &Sources) -> Result<(), QueueProblem> {
    let mut bad: Vec<(&str, Vec<String>)> = vec![];
    for item in items {
        let Some(source) = read.get(&item.id) else {
            continue;
        };
        let blocks: Vec<String> = problems(&item.job, source)
            .into_iter()
            .filter(|p| p.block)
            .map(|p| p.text)
            .collect();
        if !blocks.is_empty() {
            bad.push((&item.title, blocks));
        }
    }
    match bad.as_slice() {
        [] => Ok(()),
        [(title, texts)] => Err(QueueProblem::new(
            "settings",
            format!("{title} ค่าที่ตั้งใช้ด้วยกันไม่ได้"),
            texts.clone(),
        )),
        many => {
            let mut lines: Vec<String> = many
                .iter()
                .flat_map(|(title, texts)| texts.iter().map(move |t| format!("{title}  {t}")))
                .collect();
            let more = lines.len().saturating_sub(MOST_LINES);
            lines.truncate(MOST_LINES);
            if more > 0 {
                lines.push(format!("และอีก {more} ข้อ"));
            }
            Err(QueueProblem::new(
                "settings",
                format!("ค่าที่ตั้งใช้ด้วยกันไม่ได้ {} เรื่อง", many.len()),
                lines,
            ))
        }
    }
}

#[cfg(test)]
#[path = "start_tests.rs"]
mod tests;
