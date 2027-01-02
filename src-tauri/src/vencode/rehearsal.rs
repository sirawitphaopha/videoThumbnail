//! ซ้อมสองวินาทีก่อนแปลงทั้งเรื่อง เดินครบทุกขั้นเหมือนของจริง เข้ารหัส แยกเสียง รวมไฟล์ และตรวจ (BUGS ข้อ 1212 · AUDIT encode ข้อ 104)
//! ของที่จะล้มตอนรวมไฟล์หรือตอนตรวจ รู้ในไม่กี่วินาที ไม่ใช่หลังเข้ารหัสไปหกชั่วโมง · ไฟล์ที่ซ้อมอยู่โฟลเดอร์ชั่วคราว ลบทุกครั้ง
use crate::app::finish::Trouble;
use crate::vencode::choice::RateMode;
use std::path::Path;

use super::codecs;
use super::problems::problems;
use super::scratch::Scratch;
use super::size::{out_secs, planned_kbps};
use super::source::{self, SourceInfo};
use super::spec::EncodeJob;
use super::{Ctx, Step, containers, run, side_files, tracks};
use crate::app::finish::{ApplyProblem, fail};

const SPAN: f64 = 2.0;
/// เรื่องที่สั้นกว่านี้ทำจริงเลย ซ้อมแล้วไม่ได้รู้เร็วขึ้น
const WORTH: f64 = 120.0;
/// ซ้อมตรงไหนของเรื่อง · จุดแรกไม่ผ่านลองอีกจุด ภาพดำหรือจุดเสียเฉพาะตรงนั้นไม่ใช่ความผิดของค่าที่ตั้ง
const SPOTS: [f64; 2] = [0.5, 0.25];

/// ผ่านแล้วค่อยแปลงจริง · ไม่ผ่านทั้งสองจุดได้เหตุผลของจุดแรก
pub fn pass(job: &EncodeJob, cx: &Ctx) -> Result<(), ApplyProblem> {
    // อ่านไฟล์ไม่ได้ งานจริงเป็นคนบอกเหตุผล
    let Ok(src) = source::read(cx.tools, Path::new(&job.src)) else {
        return Ok(());
    };
    let trials: Vec<EncodeJob> = SPOTS
        .iter()
        .filter_map(|at| trial(job, &src, *at))
        .collect();
    let mut first = None;
    for (n, trial) in trials.iter().enumerate() {
        match play(trial, n + 1, cx) {
            Ok(()) => return Ok(()),
            Err(why) if why.kind == Trouble::Cancelled => return Err(why),
            Err(why) => first = first.or(Some(why)),
        }
    }
    first.map_or(Ok(()), |why| {
        let mut detail = vec![why.title];
        detail.extend(why.detail);
        Err(fail(why.kind, "ซ้อมสองวินาทีแล้วไม่ผ่าน จึงไม่แปลงทั้งเรื่อง", detail))
    })
}

/// งานเดียวกันแต่ทำแค่สองวินาทีที่จุดนี้ · None คือไม่ต้องซ้อมหรือซ้อมแทนของจริงไม่ได้
fn trial(job: &EncodeJob, src: &SourceInfo, at: f64) -> Option<EncodeJob> {
    let copies = codecs::find(&job.spec.video.encoder).is_none_or(codecs::Codec::is_copy);
    let secs = out_secs(src, job.cut);
    if job.scene.is_some() || copies || secs < WORTH {
        return None;
    }
    let mut trial = side_files::for_trial(job);
    let from = job.cut.map_or(0.0, |[from, _]| from) + secs * at;
    trial.cut = Some([from, from + SPAN]);
    trial.name = "ซ้อม".into();
    trial.spec.split_mb = 0;
    // ขนาดที่ตั้งเป็นของทั้งเรื่อง สองวินาทีใช้บิตเรตที่จะได้จริง
    if trial.spec.video.rate.mode == RateMode::Size {
        let container = containers::find(&job.spec.container)?;
        let kept = tracks::resolve(job, src, container);
        trial.spec.video.rate.kbps = planned_kbps(job, src, &kept).ok()?;
        trial.spec.video.rate.mode = RateMode::Bitrate;
    }
    // ขัดกันเพราะตัดช่วง ไม่ใช่เพราะค่าที่ตั้ง ของจริงตรวจไปแล้วตอนกดเริ่ม
    let blocked = problems(&trial, src).iter().any(|p| p.block);
    (!blocked).then_some(trial)
}

fn play(trial: &EncodeJob, round: usize, cx: &Ctx) -> Result<(), ApplyProblem> {
    let other = |why: String| fail(Trouble::Other, "ซ้อมไม่ได้", vec![why]);
    let room = Scratch::new(cx.work, "rehearsal", cx.work).map_err(other)?;
    let phase = if round > 1 {
        "กำลังซ้อมอีกจุดหนึ่ง"
    } else {
        "กำลังซ้อมสองวินาทีก่อนแปลงจริง"
    };
    // แถบของเรื่องเริ่มเดินตอนแปลงจริง ระหว่างซ้อมบอกแค่ว่ากำลังซ้อม
    let show = |_| {
        (cx.emit)(Step {
            phase: phase.into(),
            ..Step::default()
        });
    };
    show(Step::default());
    let quiet = Ctx {
        emit: &show,
        expect: None,
        ..*cx
    };
    let mut trial = trial.clone();
    trial.out_dir = room.dir().to_string_lossy().into();
    run::encode(&trial, &quiet).map(|_| ())
}

#[cfg(test)]
#[path = "rehearsal_tests.rs"]
mod tests;
