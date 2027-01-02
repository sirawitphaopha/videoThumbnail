//! ลองเข้ารหัสฉากสั้นทั่วเรื่องทีละรอบ วัดคะแนน จนได้เลขคุณภาพที่ถึงคะแนนที่ตั้ง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
//! ลองกับวัดด้วยของห้องลองค่า (lab/trial.rs compare/score) กราฟตัวกรองกับคำสั่งเดียวกับตอนแปลงจริง คะแนนจึงเป็นของภาพที่จะได้
//! 🔴 ขนาดทั้งเรื่องใช้ตัวคาดเดิม (size.rs) ไม่คูณขยายจากฉากที่ลอง ฉากสองวินาทีมีเฟรมหลักถี่กว่าหนังจริงจะได้ขนาดเกิน
//! ไฟล์ลองลบทันทีที่วัดเสร็จ หกรอบของหนัง 4K ที่เลขชัดสุดรวมกันได้หลายสิบ GB
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};
use std::time::Instant;

use super::super::args::VideoJob;
use super::super::codecs::{self, Codec};
use super::super::lab::trial;
use super::super::lab::{LabScene, SceneWhy, stumbled};
use super::super::proc::Progress;
use super::super::scratch::Scratch;
use super::super::source::{self, SourceInfo};
use super::super::spec::{EncodeJob, ScoreAim};
use super::super::{Ctx, Step, exe, look, problems, side_files, size};
use super::search::{MOST, Search};
use super::{CrfFound, CrfRound, Span, scenes, short_of};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::outfile::{drive_letter, eta, fmt_gb, free_space};
use crate::compare::score::{Film, Miss, Score, Spot, unmeasurable};
use crate::vencode::text::UNTOUCHED;

/// ส่วนของแถบที่การลองใช้ ที่เหลือคาดขนาด
const TRYING: f64 = 90.0;
/// เข้ารหัสเป็นส่วนเท่านี้ของหนึ่งฉาก ที่เหลือวัดคะแนน
const CODING: f64 = 0.5;
/// ให้คะแนนไม่เกินกี่เฟรมต่อรอบ รวมทุกฉาก · หกรอบของ 1080p วัดเสร็จในไม่กี่นาที
const ROUND_FRAMES: f64 = 192.0;
/// ที่ว่างที่ต้องมีก่อนเริ่ม มีไฟล์ลองพร้อมกันไฟล์เดียว สองวินาทีของ 4K ที่ชัดสุดไม่ถึงเท่านี้
const ROOM: u64 = 1 << 30;

/// บอกทุกรอบที่เสร็จแล้ว ส่งทั้งรายการทุกครั้ง
pub type Tell<'a> = &'a dyn Fn(&[CrfRound]);

/// หาเลขคุณภาพของงานที่ตั้งคะแนน · ทำคะแนนไม่ได้ไม่ใช่ข้อผิดพลาด บอกใน why · Err คือเริ่มไม่ได้ ล้ม หรือถูกสั่งหยุด
pub(crate) fn hunt(job: &EncodeJob, cx: &Ctx, tell: Tell) -> Result<CrfFound, ApplyProblem> {
    let mut src = source::read(cx.tools, Path::new(&job.src))
        .map_err(|e| fail(Trouble::BadSource, "อ่านไฟล์นี้ไม่ได้", vec![e, UNTOUCHED.into()]))?;
    let (aim, codec) = refuse(job, &src)?;
    look::settle_field(&mut src, &job.spec.picture.filters, cx);
    check_space(cx.work)?;
    let film = Film::new(src.clone().into());
    let scratch = Scratch::new(cx.work, "score", cx.work).map_err(bad)?;
    let hunt = Hunt {
        job,
        cx,
        aim,
        codec,
        src: &src,
        scenes: scenes::spread(&film, job.cut),
        film: scratch.file("partial-hunt.mkv").map_err(bad)?,
        started: Instant::now(),
    };
    exe::confirm(&VideoJob::new(job, &src).map_err(bad)?, cx, UNTOUCHED)?;
    let mut notes = vec![];
    if scenes::tries_all(&film, job.cut) {
        notes.push(if job.cut.is_some() {
            "ช่วงที่ตัดสั้นกว่า 12 วินาที จึงลองทั้งช่วง".to_string()
        } else {
            "เรื่องสั้นกว่า 12 วินาที จึงลองทั้งเรื่อง".into()
        });
    }
    let mut search = Search::new(codec.crf, aim.value);
    let mut rounds: Vec<CrfRound> = vec![];
    while let Some(crf) = search.ask() {
        let (round, told) = hunt.round(rounds.len() + 1, crf)?;
        search.learn(crf, round.got);
        rounds.push(round);
        if rounds.len() == 1 {
            // ปรับอะไรก่อนวัดเหมือนกันทุกรอบ
            notes.extend(told);
        }
        tell(&rounds);
    }
    let chosen = search.chosen().and_then(|at| rounds.get(at).copied());
    let best = chosen.or_else(|| rounds.get(search.best()?).copied());
    let best = best.ok_or_else(|| bad("ไม่ได้ลองสักรอบ".into()))?;
    let estimate = match chosen {
        Some(round) => Some(hunt.whole(round.crf)?),
        None => None,
    };
    Ok(CrfFound {
        kind: aim.kind,
        target: aim.value,
        crf: chosen.map(|round| round.crf),
        got: best.got,
        low1: best.low1,
        why: if chosen.is_some() {
            String::new()
        } else {
            short_of(codec, aim, &best)
        },
        rounds,
        scenes: hunt.scenes,
        estimate,
        notes,
    })
}

fn bad(why: String) -> ApplyProblem {
    fail(
        Trouble::Tool,
        "หาค่าคุณภาพไม่สำเร็จ",
        vec![why, UNTOUCHED.into()],
    )
}

/// ค่าที่ใช้ด้วยกันไม่ได้ ไม่เริ่ม
fn refuse(job: &EncodeJob, src: &SourceInfo) -> Result<(ScoreAim, &'static Codec), ApplyProblem> {
    let mut why: Vec<String> = problems::problems(job, src)
        .into_iter()
        .filter(|p| p.block)
        .map(|p| p.text)
        .collect();
    // คะแนนของภาพที่สีเพี้ยนเลือกค่าให้ผิด บอกก่อนเริ่ม ไม่ใช่หลังลองไปแล้วหนึ่งฉาก
    why.extend(unmeasurable(&src.video.dv));
    let codec = codecs::find(&job.spec.video.encoder);
    match (job.spec.video.rate.aim(), codec) {
        (Some(aim), Some(codec)) if why.is_empty() => return Ok((aim, codec)),
        (None, _) if why.is_empty() => why.push("ยังไม่ได้เลือกวิธีตั้งคะแนน".into()),
        _ => {}
    }
    why.push(UNTOUCHED.into());
    Err(fail(Trouble::Settings, "ค่าที่ตั้งใช้ด้วยกันไม่ได้", why))
}

fn check_space(work: &Path) -> Result<(), ApplyProblem> {
    let free = free_space(work);
    if free >= ROOM {
        return Ok(());
    }
    Err(fail(
        Trouble::Space,
        format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(work)),
        vec![
            format!("ไฟล์ลองต้องใช้ราว {} มีว่าง {}", fmt_gb(ROOM), fmt_gb(free)),
            UNTOUCHED.into(),
        ],
    ))
}

struct Hunt<'a> {
    job: &'a EncodeJob,
    cx: &'a Ctx<'a>,
    aim: ScoreAim,
    codec: &'static Codec,
    src: &'a SourceInfo,
    scenes: Vec<Span>,
    /// ไฟล์ลองของฉากที่ทำอยู่
    film: PathBuf,
    started: Instant,
}

impl Hunt<'_> {
    /// งานเดียวกันที่ใช้เลขนี้
    fn at(&self, crf: f64) -> EncodeJob {
        let mut job = self.job.clone();
        job.spec.video.rate.crf = crf;
        job
    }

    fn say(&self, phase: &str, pct: f64, coding: Option<&Progress>) {
        (self.cx.emit)(Step {
            phase: phase.into(),
            pct,
            eta: eta(self.started, pct),
            fps: coding.map(|p| p.fps),
            ..Step::default()
        });
    }

    /// ลองทุกฉากด้วยเลขนี้ คืนคะแนนรวมกับที่ปรับก่อนวัด · n นับจาก 1
    fn round(&self, n: usize, crf: f64) -> Result<(CrfRound, Vec<String>), ApplyProblem> {
        let name = self.codec.quality_name();
        let phase = format!("กำลังหา {name} รอบที่ {n} ลอง {name} {crf}");
        let mut job = side_files::for_trial(&self.at(crf));
        // MKV เก็บได้ทุกชนิดภาพและเปิดวัดได้ทันที กล่องที่ผู้ใช้เลือกไม่เปลี่ยนภาพ
        job.spec.container = "mkv".into();
        let v = VideoJob::new(&job, self.src).map_err(bad)?;
        // ความคืบหน้าของขั้นเตรียมเริ่มนับใหม่ทุกฉาก ปล่อยขึ้นจอแล้วแถบเดินถอยหลัง
        let quiet = Ctx {
            emit: &|_| {},
            ..*self.cx
        };
        let (mut spots, mut notes): (Vec<Spot>, Vec<String>) = (vec![], vec![]);
        for (i, scene) in self.scenes.iter().enumerate() {
            let pct = |part: f64| {
                let round = (i as f64 + part) / self.scenes.len() as f64;
                (n as f64 - 1.0 + round) / MOST as f64 * TRYING
            };
            self.say(&phase, pct(0.0), None);
            let coded = |part: f64, p: &Progress| self.say(&phase, pct(part * CODING), Some(p));
            let trial = trial::encode(&v, &job, &plain(*scene), (0, &self.film), &quiet, &coded)?;
            let seconds = scene.to - scene.from;
            let mut seen = |at: f64| {
                let part = CODING + (at / seconds).clamp(0.0, 1.0) * (1.0 - CODING);
                self.say(&phase, pct(part), None);
            };
            let most = ROUND_FRAMES / self.scenes.len() as f64;
            let (found, told) = source::read(self.cx.tools, &trial.film)
                .map_err(Miss::Broken)
                .and_then(|info| {
                    let film = Film::new(info.into());
                    trial.score(self.aim.kind, &film, (seconds, most), self.cx, &mut seen)
                })
                .map_err(stumbled)?;
            // ลบไม่ได้โฟลเดอร์ชั่วคราวลบให้ตอนจบ
            let _ = std::fs::remove_file(&self.film);
            spots.extend(found);
            for note in told {
                if !notes.contains(&note) {
                    notes.push(note);
                }
            }
        }
        let score = Score::of(self.aim.kind, &spots, vec![]);
        let (Some(got), Some(low1)) = (score.mean, score.low1) else {
            return Err(stumbled(Miss::Broken(score.why)));
        };
        let round = CrfRound {
            round: n,
            crf,
            got,
            low1,
        };
        Ok((round, notes))
    }

    /// ขนาดกับเวลาของทั้งเรื่องที่เลขนี้
    fn whole(&self, crf: f64) -> Result<size::Estimate, ApplyProblem> {
        let phase = format!("กำลังคาดขนาดที่ {} {crf}", self.codec.quality_name());
        let emit = |step: Step| {
            let step = step.within([TRYING, 100.0]);
            (self.cx.emit)(Step {
                phase: phase.clone(),
                eta: eta(self.started, step.pct),
                ..step
            });
        };
        let cx = Ctx {
            emit: &emit,
            ..*self.cx
        };
        size::estimate(&self.at(crf), &cx)
    }
}

/// ฉากแบบที่ตัวลองของห้องลองค่ารับ
fn plain(span: Span) -> LabScene {
    LabScene {
        why: SceneWhy::Saved,
        from: span.from,
        to: span.to,
        name: String::new(),
        note: String::new(),
    }
}

#[cfg(test)]
#[path = "hunt_tests.rs"]
mod tests;
