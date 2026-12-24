//! หา crf ของเรื่องที่ตั้งคะแนนไว้ เป็นขั้นแรกก่อนแปลง และก่อนคิดที่ว่างเมื่อไดรฟ์ตึง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
//! หาครั้งเดียวต่อค่าชุดหนึ่ง จำผลไว้กับเรื่องทั้งที่ทำได้และไม่ได้ แก้ค่าแล้วผลถูกล้าง (edit.rs)
//! 🔴 crf ที่ได้ใส่ในสำเนาที่จะแปลงเท่านั้น ค่าในคิวยังเป็นที่ผู้ใช้ตั้ง ไม่งั้นหน้าจอเห็นว่าค่าถูกแก้เอง
use super::host::Stop;
use super::{EncodeItem, Queue};
use crate::app::finish::ApplyProblem;
use crate::vencode::cmds::Before;
use crate::vencode::spec::EncodeJob;
use crate::vencode::target::CrfFound;

/// การหาใช้แถบความคืบหน้าของเรื่องเท่านี้ ที่เหลือเป็นของการแปลง
const SHARE: f64 = 15.0;

impl Queue {
    /// ผลที่หาไว้แล้วของงานชุดนี้
    pub fn known_aim(&self, id: &str, job: &EncodeJob) -> Option<CrfFound> {
        let ours = |i: &&EncodeItem| i.id == id && i.job.same_work(job);
        let found = self.look(|g| g.items.iter().find(ours)?.found.clone());
        found.ok().flatten()
    }

    /// จำผลไว้กับเรื่องนั้น พร้อมขนาดที่คาดจากการหา
    pub fn aimed(&self, id: &str, job: &EncodeJob, found: &CrfFound) {
        self.tried(id, job, |item| {
            item.estimate.clone_from(&found.estimate);
            item.found = Some(found.clone());
        });
    }

    /// ผลของงานชุดนี้ ยังไม่มีหาให้แล้วจำไว้
    pub(super) fn aim(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<CrfFound, ApplyProblem> {
        if let Some(found) = self.known_aim(id, job) {
            return Ok(found);
        }
        let found = self.host.hunt(id, job, before, stop)?;
        self.aimed(id, job, &found);
        Ok(found)
    }

    /// เตรียมเรื่องที่จะแปลง · ตั้งคะแนนไว้ได้ crf ลงในงาน ทำคะแนนไม่ได้เป็นข้อผิดพลาดของเรื่องนี้
    pub(super) fn aim_first(
        &self,
        item: &mut EncodeItem,
        stop: Stop,
    ) -> Result<Before, ApplyProblem> {
        let mut before = Before::default();
        if item.job.aims() {
            let hunting = Before {
                bar: [0.0, SHARE],
                ..before
            };
            if item.found.is_none() {
                before.bar = [SHARE, 100.0];
            }
            let found = self.aim(&item.id, &item.job, hunting, stop)?;
            item.job.spec.video.rate.crf = found.crf.ok_or_else(|| found.cannot(&item.job.src))?;
            item.estimate.clone_from(&found.estimate);
            item.found = Some(found);
        }
        before.expect = item.estimate.as_ref().map(|e| e.high);
        before.seconds = item.estimate.as_ref().map(|e| e.seconds);
        Ok(before)
    }
}

#[cfg(test)]
#[path = "aim_tests.rs"]
mod tests;
