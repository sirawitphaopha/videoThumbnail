//! ลองเข้ารหัสฉากหนึ่งด้วยค่าของระดับหนึ่ง ได้ไฟล์ที่เปิดดูได้ กับภาพต้นฉบับไว้เทียบ (แผน encode ชั้น 4.2)
//! ฉากอยู่กลางเรื่อง ซับที่ฝัง เวลา และการเข้าออกจอดำต้องเหมือนตอนแปลงทั้งเรื่อง วิธีเดียวกับการลองคาดขนาด (size.rs)
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};

use super::super::args::VideoJob;
use super::super::proc::{End, Progress};
use super::super::scratch::Scratch;
use super::super::spec::EncodeJob;
use super::super::{Ctx, card_turn, setup};
use super::LabScene;
use super::reference::{self, Reference};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::compare::score::{
    self, Bout, Film, Level, Miss, ScoreKind, Side, Spot, one_in, refusal, trim, unmeasurable,
};
use crate::vencode::text::{UNTOUCHED, size_of};

pub struct Trial {
    pub film: PathBuf,
    pub bytes: u64,
    pub reference: Reference,
    /// โปรไฟล์ Dolby Vision ของต้นฉบับ ว่างคือไม่มี
    dv: String,
    /// ไฟล์ซับที่กราฟของ reference อ้างอยู่ในนี้ ต้องอยู่จนวัดคะแนนเสร็จ
    scratch: Scratch,
}

impl Trial {
    /// โฟลเดอร์ทำงานตอนวัด
    pub fn cwd(&self) -> &Path {
        self.scratch.cwd()
    }

    /// คะแนนของฉากนี้ กับที่ปรับก่อนวัด · film คือไฟล์ลองที่อ่านแล้ว
    /// most วัดไม่เกินกี่เฟรมที่ 1080p สองแบบที่ดูด้วยตาได้ราวแปดเฟรมต่อวินาที วัดครบทุกเฟรมแล้วต้องรอหลายนาที
    pub(crate) fn score(
        &self,
        kind: ScoreKind,
        film: &Film,
        (seconds, most): (f64, f64),
        cx: &Ctx,
        on: &mut dyn FnMut(f64),
    ) -> Result<(Vec<Spot>, Vec<String>), Miss> {
        if let Some(why) = unmeasurable(&self.dv).or_else(|| unmeasurable(&film.info.video.dv)) {
            return Err(Miss::Broken(why));
        }
        let film = Side::of_film(cx.tools, film, film.first(), seconds);
        let base = &self.reference.side;
        let level = Level::new(base, &film, trim(base, &film))?;
        if let Some(why) = refusal(kind, &level) {
            return Err(Miss::Broken(why));
        }
        let every = match kind {
            ScoreKind::Ssimulacra2 | ScoreKind::Butteraugli => {
                one_in(seconds / base.beat.max(film.beat), level.size, most)
            }
            ScoreKind::Vmaf | ScoreKind::Xpsnr => 1,
        };
        let bout = Bout {
            base,
            film: &film,
            level: &level,
            every,
            cwd: self.cwd(),
        };
        let spots = score::measure(kind, &bout, cx, on)?.spots;
        let mut notes = self.reference.notes.clone();
        notes.extend_from_slice(&level.notes);
        notes.extend(score::kind_note(kind, &level));
        if every > 1 {
            notes.push(format!("วัดหนึ่งในทุก {every} เฟรมกระจายทั้งฉาก"));
        }
        Ok((spots, notes))
    }
}

fn bad(why: String) -> ApplyProblem {
    fail(Trouble::Tool, "ลองเข้ารหัสไม่สำเร็จ", vec![why])
}

/// whole คืองานของทั้งเรื่อง · on ได้ส่วนที่เสร็จ 0 ถึง 1 กับความคืบหน้าของตัวเข้ารหัส
pub fn encode(
    whole: &VideoJob,
    job: &EncodeJob,
    scene: &LabScene,
    (kbps, to): (u32, &Path),
    cx: &Ctx,
    on: &dyn Fn(f64, &Progress),
) -> Result<Trial, ApplyProblem> {
    let spot = [scene.from, scene.to];
    let scratch = Scratch::new(cx.work, "lab", cx.work).map_err(bad)?;
    let mut part = whole.clone();
    setup::ready(&mut part, job, cx, &scratch, Some(spot))?;
    part.cut = Some(spot);
    part.clock.lead = (spot[0] - part.clock.origin).max(0.0);
    let out = scratch
        .file(&format!("partial-try.{}", part.stage_box().0))
        .map_err(bad)?;
    let passes = part.plan();
    if passes.len() > 1 {
        scratch.expect_stats().map_err(bad)?;
    }
    let frames = ((spot[1] - spot[0]) * part.pace().avg).max(1.0);
    for (i, pass) in passes.iter().enumerate() {
        let order = part.order(*pass, kbps, &out.to_string_lossy());
        let Some(_turn) = card_turn::wait(part.codec, cx) else {
            return Err(cancelled(UNTOUCHED, None));
        };
        let mut heard = |p: &Progress| {
            let done = (p.frame as f64 / frames).min(1.0);
            on((i as f64 + done) / passes.len() as f64, p);
        };
        let ran = order.run(cx, &scratch, &mut heard).map_err(bad)?;
        match ran.end {
            End::Clean(_) | End::Flawed(_) if ran.progress.frame == 0 && pass.writes_video() => {
                return Err(bad(format!("ลองที่ {:.0} วินาทีแล้วไม่ได้ภาพ", spot[0])));
            }
            // ต้นฉบับเสียตรงช่วงที่ลอง คะแนนเทียบกับภาพที่ถอดได้แบบเดียวกัน
            End::Clean(_) | End::Flawed(_) => {}
            End::Cancelled => return Err(cancelled(UNTOUCHED, None)),
            End::Failed(failure) => return Err(bad(order.why(failure).line())),
        }
    }
    std::fs::rename(&out, to).map_err(|e| bad(format!("เก็บไฟล์ลองไม่ได้ {e}")))?;
    let bytes = size_of(to);
    Ok(Trial {
        film: to.into(),
        bytes,
        reference: reference::of_job(&part),
        dv: whole.src.video.dv.clone(),
        scratch,
    })
}

#[cfg(test)]
#[path = "trial_tests.rs"]
mod tests;
