//! แบ่งหนังยาวเป็นท่อน เข้ารหัสพร้อมกันหลายท่อน และทำต่อจากท่อนที่เสร็จหลังหยุดหรือปิดเครื่อง (BUGS ข้อ 1164 · แผน encode ชั้น 5.1)
//! แทนเฉพาะขั้นเข้ารหัสภาพของเรื่องในคิว ได้ไฟล์ภาพไฟล์เดียวเหมือนเดิม ขั้นเสียง รวมไฟล์ ตรวจ ตั้งชื่อ ไม่ต้องรู้ว่าแบ่งมา
//! 🔴 แบ่งต่อไม่ได้ไม่ว่าเพราะอะไร ทำรวดเดียวแทนพร้อมบอกเหตุผล ห้ามส่งไฟล์ที่เฟรมไม่ครบ
//!
//! able.rs แบ่งได้ไหม ควรแบ่งไหม พร้อมกันกี่ท่อน · cuts.rs วางจุดตัด · keep.rs โฟลเดอร์กับสมุดจดที่อยู่ข้ามการปิดเครื่อง
//! crew.rs ทำพร้อมกันหลายท่อน room.rs แรมที่เหลือ · join.rs นับเฟรมกับต่อท่อน · cmds.rs คำสั่งของหน้าจอ · คิวดูแลท่อนที่เก็บไว้ที่ queue/parts.rs
use crate::app::finish::Trouble;
use std::ffi::OsString;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::args::{Pass, VideoJob};
use super::run::Work;
use super::spec::EncodeJob;
use super::timing::Timing;
use super::video_stage::{Picture, note_flaws};
use super::{setup, size};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::outfile::{fmt_gb, free_space};
use crate::video::seek::same_work;
use keep::{Basis, Parts};

mod able;
pub mod cmds;
mod crew;
mod cuts;
mod join;
mod keep;
pub(super) mod room;

pub use able::{Known, LONG};
pub use keep::{discard, doubt, kept};
use keep::{held, set_aside};

/// ช่อง segments ของงาน แบ่งท่อนเมื่อไหร่
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SegmentRule {
    /// แบ่งเมื่อคาดว่าใช้เวลาเกินหนึ่งชั่วโมง
    #[default]
    Auto,
    On,
    Off,
}

/// คิวยอมให้งานนี้แบ่งท่อน · ทางอื่นที่เรียกเครื่องยนต์ไม่มีก้อนนี้จึงทำรวดเดียวเสมอ เพราะไม่มีใครดูแลท่อนที่ค้าง
#[derive(Clone, Copy, Debug)]
pub struct Split<'a> {
    /// เลขเรื่องในคิว ชื่อโฟลเดอร์ที่เก็บท่อนมาจากเลขนี้
    pub id: &'a str,
    /// เวลาทั้งงานที่คาดไว้แล้ว วินาที
    pub seconds: Option<f64>,
    /// คิวทำพร้อมกันกี่เรื่อง
    pub jobs: u8,
    /// ท่อนละราวกี่วินาที
    pub long: f64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SegmentState {
    #[default]
    Wait,
    Run,
    Done,
    Bad,
}

/// ท่อนหนึ่งบนแถบความคืบหน้า
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
pub struct SegmentRow {
    pub state: SegmentState,
    pub frames: u64,
    /// ทำไปแล้วกี่เฟรม
    pub at: u64,
}

/// ทุกท่อนของงานที่กำลังทำ ส่งไปกับความคืบหน้า
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct SegmentsNow {
    /// ทำพร้อมกันกี่ท่อน
    pub together: usize,
    pub rows: Vec<SegmentRow>,
}

/// ท่อนที่เก็บไว้ของเรื่องในคิว
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SegmentsKept {
    pub done: usize,
    pub total: usize,
    /// ท่อนแรกที่ยังไม่เสร็จ นับจากหนึ่ง · ทำพร้อมกันหลายท่อน ท่อนหลังเสร็จก่อนได้ จึงไม่ใช่จำนวนที่เสร็จบวกหนึ่ง
    pub next: Option<usize>,
    pub bytes: u64,
    /// ทำต่อไม่ได้เพราะอะไร ไม่มีคือทำต่อได้ · เก็บไว้จนไฟล์ใหม่ผ่าน (AUDIT encode ข้อ 106)
    pub stale: Option<String>,
    /// ชุดก่อนหน้าที่ยังเก็บไว้อีก ไบต์
    pub old: u64,
}

impl SegmentsKept {
    pub fn goes_on(&self) -> bool {
        self.stale.is_none()
    }
}

const CHANGED: &str = "ค่าที่ตั้งไว้เปลี่ยนไปจากตอนที่ทำค้าง";

/// แบ่งท่อนต่อไปไม่ได้
enum Halt {
    /// ทำรวดเดียวแทน พร้อมเหตุผลให้คนอ่าน
    Unfit(String),
    /// งานนี้จบตรงนี้ ผู้ใช้หยุดหรือเครื่องมือล้ม
    Problem(ApplyProblem),
}

impl From<ApplyProblem> for Halt {
    fn from(why: ApplyProblem) -> Self {
        Self::Problem(why)
    }
}

/// เข้ารหัสภาพแบบแบ่งท่อน · None คืองานนี้ทำรวดเดียว
pub fn encode(
    w: &Work,
    job: &EncodeJob,
    commands: &mut Vec<String>,
) -> Result<Option<Picture>, ApplyProblem> {
    let Some(split) = w.split else {
        return Ok(None);
    };
    let (before, mark) = (commands.len(), w.meter.mark());
    match divided(w, job, split, commands) {
        Ok(made) => Ok(made),
        Err(Halt::Problem(why)) => Err(why),
        Err(Halt::Unfit(why)) => {
            w.note(format!("{why} จึงทำรวดเดียวโดยไม่แบ่งท่อน"));
            commands.truncate(before);
            w.meter.undivided(mark);
            room_in_one_go(w, job, split.id)?;
            Ok(None)
        }
    }
}

fn divided(
    w: &Work,
    job: &EncodeJob,
    split: &Split,
    commands: &mut Vec<String>,
) -> Result<Option<Picture>, Halt> {
    let Some(mut parts) = ready(w, job, split)? else {
        return Ok(None);
    };
    commands.extend(parts.commands());
    let lanes = able::together(w.video, split.jobs);
    let joined =
        crew::work(w, &mut parts, lanes).and_then(|()| join::join(w, &mut parts, commands));
    let path = joined.inspect_err(|halt| {
        // จำไว้ในสมุด เริ่มครั้งหน้าไม่ต้องแบ่งแล้วไปเจอที่เดิมอีก
        if let Halt::Unfit(why) = halt {
            parts.bar(why);
        }
    })?;
    note_flaws(w, parts.flaws());
    w.before.set(parts.before());
    Ok(Some(Picture {
        path,
        frames: parts.frames(),
        secs: parts.seconds(w.src.video.fps),
        reframed: false,
        encoder: parts.encoder().into(),
        damaged: parts.flaws() > 0,
        ram: parts.ram(),
    }))
}

/// ท่อนที่พร้อมทำ ต่อจากของเดิมหรือวางใหม่ · None คือไม่ควรแบ่ง
fn ready(w: &Work, job: &EncodeJob, split: &Split) -> Result<Option<Parts>, Halt> {
    if job.segments == SegmentRule::Off {
        return Ok(None);
    }
    let asked = job.segments == SegmentRule::On;
    if let Some(why) = able::why_not(job, w.src, split.long).or_else(|| uneven(w.video)) {
        // ตั้งเป็นอัตโนมัติไว้ ไม่ต้องบอกทุกเรื่องว่าแบ่งไม่ได้
        return if asked {
            Err(Halt::Unfit(why))
        } else {
            Ok(None)
        };
    }
    let out = Path::new(job.out_dir.trim());
    let basis = Basis::of(w, job).map_err(Halt::Unfit)?;
    let old = Parts::open(out, split.id).map_err(|why| {
        let title = "เปิดท่อนที่ทำค้างไว้ไม่ได้";
        let next = "ท่อนที่ทำไว้ยังอยู่ ลองใหม่อีกครั้งเมื่อโปรแกรมอื่นเลิกใช้ไฟล์นี้";
        fail(
            Trouble::Other,
            title,
            vec![why, next.into(), w.untouched.into()],
        )
    })?;
    if let Some(old) = usable(w, old, &basis, (split.id, out))? {
        return go_on(w, job, old, out).map(Some);
    }
    if !asked && !worthwhile(w, job, split)? {
        return Ok(None);
    }
    enough_room(w, job, split.id, out)?;
    let film = cuts::Film::read(w)?;
    let pieces = cuts::place(w, &film, split.long)?;
    let mut parts = Parts::new(out, split.id, w, basis, pieces);
    let commands = (0..parts.len()).map(|n| command(w, &parts, n).0).collect();
    parts.begin(commands).map_err(Halt::Unfit)?;
    Ok(Some(parts))
}

fn uneven(v: &VideoJob) -> Option<String> {
    (v.timing != Timing::Grid).then(|| able::UNEVEN.into())
}

/// ค่า ต้นฉบับ หรือตัวเข้ารหัสเปลี่ยนไปจากตอนที่ทำท่อนชุดนี้ไหม
fn changed(w: &Work, old: &Parts, basis: &Basis) -> Option<&'static str> {
    old.differs(basis).or_else(|| {
        let same = (0..old.len()).all(|n| same_work(old.command(n), &command(w, old, n).0));
        (!same).then_some(CHANGED)
    })
}

/// ชุดที่ทำต่อได้ · ชุดล่าสุดใช้ไม่ได้ ดูชุดที่เก็บไว้ก่อนหน้า ผู้ใช้เปลี่ยนค่าแล้วเปลี่ยนกลับได้งานเดิมคืน
/// ไม่มีเลย เก็บชุดล่าสุดไว้ข้าง ๆ แล้วบอกว่าเริ่มใหม่เพราะอะไร
fn usable(
    w: &Work,
    main: Option<Parts>,
    basis: &Basis,
    (id, out): (&str, &Path),
) -> Result<Option<Parts>, Halt> {
    let why = match &main {
        Some(old) => match changed(w, old, basis) {
            None => return Ok(main),
            why => why,
        },
        None => None,
    };
    let earlier = set_aside(out, id)
        .into_iter()
        .find(|old| changed(w, old, basis).is_none());
    if let Some((old, what)) = main.zip(why) {
        if old.kept().done == 0 {
            old.remove().map_err(Halt::Unfit)?;
        } else {
            if earlier.is_none() {
                w.note(format!("เริ่มทำใหม่ทั้งเรื่อง เพราะ{what}"));
            }
            old.put_aside(out, what).map_err(Halt::Unfit)?;
        }
    }
    earlier
        .map(|old| old.bring_back(out).map_err(Halt::Unfit))
        .transpose()
}

fn go_on(w: &Work, job: &EncodeJob, mut old: Parts, out: &Path) -> Result<Parts, Halt> {
    if let Some(why) = old.barred() {
        return Err(Halt::Unfit(why.into()));
    }
    old.take_up();
    join::recheck(w, &mut old)?;
    room_to_go_on(w, job, &old, out)?;
    Ok(old)
}

/// ตั้งเป็นอัตโนมัติ แบ่งเฉพาะงานยาว · ยังไม่เคยคาดเวลา ลองเข้ารหัสสองวินาทีครึ่งกลางเรื่อง งานสั้นเสียเวลาไม่ถึงหนึ่งในร้อย
fn worthwhile(w: &Work, job: &EncodeJob, split: &Split) -> Result<bool, ApplyProblem> {
    let seconds = match split.seconds {
        Some(known) => known,
        None => {
            w.meter.show("กำลังดูว่าควรแบ่งท่อนหรือไม่", 0.0, 0.0, None, 0);
            size::quick_seconds(w, job)?
        }
    };
    Ok(able::long_enough(seconds))
}

/// ที่ต้องใช้ ไบต์ · ท่อน ไฟล์ที่ต่อแล้ว และไฟล์ที่รวมเสียงแล้ว อยู่พร้อมกันจนตรวจผ่าน จึงใช้ที่สามเท่า ทำรวดเดียวใช้สองเท่า
/// ท่อนที่เสร็จแล้วกินที่ไปแล้ว ไม่ต้องมีที่ให้อีก
fn room_for(one: u64, kept: u64) -> u64 {
    one.saturating_mul(3).saturating_sub(kept)
}

fn guessed(w: &Work, job: &EncodeJob) -> u64 {
    size::need_bytes(w.video, job, w.tracks, None) / 2
}

/// ทำต่อก็ต้องมีที่พอสำหรับตอนต่อท่อน เดิมไม่ถาม ไดรฟ์เต็มตอนเกือบเสร็จ (AUDIT encode ข้อ 80)
/// 🔴 ที่ไม่พอแล้วหยุด ไม่กลับไปทำรวดเดียว ท่อนที่ทำไว้ต้องอยู่ครบ
fn room_to_go_on(w: &Work, job: &EncodeJob, parts: &Parts, out: &Path) -> Result<(), Halt> {
    let kept = parts.kept();
    // ท่อนที่เสร็จแล้วบอกขนาดทั้งเรื่องได้ใกล้กว่าการเดา เผื่อเสียงกับช่วงที่ภาพยาก
    let seen = parts.whole_bytes().map(|b| b.saturating_add(b / 4));
    let guess = || guessed(w, job).min(seen.unwrap_or(u64::MAX));
    let need = room_for(w.cx.expect.unwrap_or_else(guess), kept.bytes);
    let free = free_space(out);
    if free >= need {
        return Ok(());
    }
    let why = vec![
        format!("ทำต่อจนจบต้องใช้ที่ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
        format!("ท่อนที่เสร็จแล้ว {} ท่อนยังอยู่ เพิ่มที่ว่างแล้วทำต่อได้", kept.done),
        w.untouched.into(),
    ];
    Err(fail(Trouble::Space, "ที่ว่างไม่พอสำหรับทำต่อ", why).into())
}

/// ที่ไม่พอเพราะท่อนเก่ายังอยู่ ถามผู้ใช้ ไม่ลบเอง
fn held_back(w: &Work, need: u64, free: u64, held: u64) -> ApplyProblem {
    let why = vec![
        format!("ต้องใช้ที่ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
        let_go(held),
        w.untouched.into(),
    ];
    fail(Trouble::Space, "ที่ว่างไม่พอ ท่อนเก่าของเรื่องนี้ยังเก็บไว้", why)
}

fn let_go(held: u64) -> String {
    format!("ท่อนเก่าของเรื่องนี้ใช้ที่อยู่ {} กดลบท่อนแล้วลองใหม่ได้", fmt_gb(held))
}

/// ข้อความต่อท้ายเมื่อที่ว่างไม่พอ มีเฉพาะเรื่องที่มีท่อนเก็บไว้
pub fn holding(out: &Path, id: &str) -> Option<String> {
    Some(held(out, id)).filter(|b| *b > 0).map(let_go)
}

/// แบ่งต่อไม่ได้แล้วทำรวดเดียว ท่อนที่ทำมายังอยู่ ที่ต้องพอสำหรับไฟล์ใหม่ทั้งสองขั้น
fn room_in_one_go(w: &Work, job: &EncodeJob, id: &str) -> Result<(), ApplyProblem> {
    let out = Path::new(job.out_dir.trim());
    let held = held(out, id);
    let one = w.cx.expect.unwrap_or_else(|| guessed(w, job));
    let (need, free) = (one.saturating_mul(2), free_space(out));
    if held == 0 || free >= need {
        return Ok(());
    }
    Err(held_back(w, need, free, held))
}

fn enough_room(w: &Work, job: &EncodeJob, id: &str, out: &Path) -> Result<(), Halt> {
    let one = w.cx.expect.unwrap_or_else(|| guessed(w, job));
    let (need, free) = (room_for(one, 0), free_space(out));
    if free >= need {
        return Ok(());
    }
    let held = held(out, id);
    if free.saturating_add(held) >= need {
        return Err(held_back(w, need, free, held).into());
    }
    Err(Halt::Unfit(format!(
        "เก็บท่อนไว้ทำต่อต้องใช้ที่ราว {} มีว่าง {}",
        fmt_gb(need),
        fmt_gb(free)
    )))
}

/// งานของท่อนที่ n · ทุกอย่างเหมือนทั้งเรื่อง ต่างแค่เริ่มที่เฟรมไหน เอากี่เฟรม และเวลาของซับกับจอดำต้องนับต่อจากต้นเรื่อง
fn coded<'a>(w: &Work<'a>, parts: &Parts, n: usize) -> VideoJob<'a> {
    let mut v = w.video.clone();
    let [from, to] = parts.span(n, w.src.video.fps);
    v.cut = Some([from, to]);
    v.frames = Some(parts.piece(n).frames);
    if setup::needs_clock(&v) {
        // เวลาในตารางเฟรมตัดเศษเป็นมิลลิวินาที จัดกลับลงช่องของเฟรมเรตก่อน
        let fps = w.src.video.fps.max(1.0);
        v.clock.lead = ((from - v.clock.origin) * fps).round().max(0.0) / fps;
    }
    v
}

/// คำสั่งของท่อนที่ n ข้อความให้คนอ่านซึ่งใช้เทียบด้วยว่าค่ายังเหมือนเดิม กับอาร์กิวเมนต์ที่รันจริง
fn command(w: &Work, parts: &Parts, n: usize) -> (String, Vec<OsString>) {
    let to = parts.draft(n);
    let v = coded(w, parts, n);
    let kbps = w.spec.video.rate.kbps;
    let order = v.order(Pass::Single, kbps, &to.to_string_lossy());
    (parts.readable(&order.text()), order.ffmpeg_args())
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(super) mod testkit;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod trouble_tests;
