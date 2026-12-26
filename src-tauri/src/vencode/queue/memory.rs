//! แรมพอเปิดเรื่องที่สองขึ้นไปไหม (BUGS ข้อ 1235 · AUDIT encode ข้อ 22) · ใช้ตัวคิดเดียวกับตอนแบ่งท่อน (segment/room.rs)
//! สองเรื่อง 4K พร้อมกันเกินแรมแล้ว Windows ย้ายแรมลงดิสก์ ช้ากว่าทำทีละเรื่อง · เรื่องแรกเริ่มเสมอ
use std::time::{Duration, Instant};

use super::{EncodeItem, Queue};
use crate::app::lock::LockExt;
use crate::vencode::args::VideoJob;
use crate::vencode::segment::room;

/// ไม่พอแล้วรอเท่านี้ค่อยถามใหม่ ถามครั้งละหนึ่งวินาที
const ASK_AGAIN: Duration = Duration::from_secs(10);
/// เรื่องที่เพิ่งเริ่มยังจองแรมไม่ครบ แรมว่างที่ถามได้จึงยังไม่นับส่วนของมัน
const SETTLED: Duration = Duration::from_secs(60);

/// เรื่องที่เพิ่งเริ่ม เริ่มเมื่อไหร่ กับแรมที่ควรใช้ และครั้งล่าสุดที่ถามแล้วไม่พอ
#[derive(Default)]
pub struct Memory {
    begun: Vec<(String, Instant, u64)>,
    short: Option<Instant>,
}

impl Queue {
    /// เรื่องนี้ใช้แรมราวเท่าไหร่ · คิดไม่ได้คือศูนย์ เครื่องยนต์บอกเหตุเองตอนเริ่ม
    fn weight(&self, item: &EncodeItem) -> u64 {
        let Ok(src) = self.sources.read(&*self.host, &item.job.src) else {
            return 0;
        };
        VideoJob::new(&item.job, &src).map_or(0, |v| room::each(&v))
    }

    /// เริ่มเรื่องนี้ได้ไหม · ได้แล้วจดว่าเรื่องนี้จะใช้เท่าไหร่ · เธรดเดินคิวเรียกคนเดียว
    pub(super) fn has_memory(&self, id: &str) -> Result<bool, String> {
        let mut memory = self.memory.lock_or_recover();
        let now = Instant::now();
        let (item, working) = self.look(|g| {
            let working: Vec<String> = g.active.keys().cloned().collect();
            (g.items.iter().find(|i| i.id == id).cloned(), working)
        })?;
        let asked = |at: Instant| now.duration_since(at) < ASK_AGAIN;
        if !working.is_empty() && memory.short.is_some_and(asked) {
            return Ok(false);
        }
        let weight = item.map_or(0, |item| self.weight(&item));
        memory
            .begun
            .retain(|(id, at, _)| working.contains(id) && now.duration_since(*at) < SETTLED);
        let coming: u64 = memory.begun.iter().map(|(_, _, size)| size).sum();
        let need = weight.saturating_add(coming);
        if !working.is_empty() && !room::fits(self.host.memory(), 1, need) {
            memory.short = Some(Instant::now());
            return Ok(false);
        }
        memory.short = None;
        memory.begun.push((id.into(), now, weight));
        Ok(true)
    }
}

#[cfg(test)]
#[path = "memory_tests.rs"]
mod tests;
