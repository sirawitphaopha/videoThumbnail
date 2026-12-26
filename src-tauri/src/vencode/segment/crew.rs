//! เข้ารหัสหลายท่อนพร้อมกัน (BUGS ข้อ 1164) · หนึ่งช่องทำทีละท่อน ช่องแรกเปิดเสมอ ช่องที่เหลือเปิดเมื่อแรมพอ
//! ท่อนเสร็จเมื่อเฟรมครบทั้งที่ตัวเข้ารหัสบอกและที่นับจากไฟล์ แล้วลงดิสก์ เปลี่ยนชื่อ และจดลงสมุด
//! ต้นฉบับมีจุดเสียแต่เฟรมครบ รับท่อนนั้นแล้วจดจำนวนจุดไว้บอก เหมือนตอนทำรวดเดียว (BUGS ข้อ 1217)
//! ท่อนหนึ่งล้ม ทุกช่องหยุด ท่อนที่เสร็จแล้วยังอยู่ให้ทำต่อ · ไม่เหลือเครื่องมือค้างเพราะรอทุกช่องจบก่อนออกเสมอ
use std::collections::VecDeque;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};

use super::keep::{Made, Parts};
use super::{Halt, SegmentRow, SegmentState, SegmentsNow, command, room};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::lock::LockExt;
use crate::vencode::args::Pass;
use crate::vencode::codecs::Codec;
use crate::vencode::problems::count_text;
use crate::vencode::proc::{self, End, Failure, Log, Progress};
use crate::vencode::run::Work;
use crate::vencode::{Ctx, count, encoder_name, why};

/// ท่อนที่รอทำ
struct Task {
    n: usize,
    args: Vec<OsString>,
    draft: PathBuf,
    file: PathBuf,
    frames: u64,
    /// เริ่มถอดกลางเรื่อง
    jumped: bool,
}

/// ท่อนนี้ไม่เสร็จเพราะอะไร
enum Fault {
    Stopped,
    /// แรมไม่พอ ทำใหม่ได้เมื่อทำพร้อมกันน้อยลง
    Crowded,
    /// เฟรมไม่ครบ เรื่องนี้แบ่งไม่ได้
    Unfit(String),
    Failed(String),
}

/// ข่าวจากช่องที่ทำอยู่ ส่งมาให้เธรดหลักที่ถือสมุดกับแถบความคืบหน้า
enum News {
    Began(usize),
    Moved(usize, Progress),
    Ended(usize, Result<Made, Fault>),
}

/// ของที่ทุกช่องใช้ร่วมกัน
struct Bench<'a> {
    tools: &'a Path,
    work: &'a Path,
    user_encoders: &'a Path,
    priority: &'a str,
    stop: &'a (dyn Fn() -> bool + Sync),
    cwd: &'a Path,
    codec: &'static Codec,
    waiting: Mutex<VecDeque<Task>>,
    /// มีท่อนล้ม ทุกช่องหยุด
    halt: AtomicBool,
    /// แรมที่หนึ่งท่อนใช้
    each: u64,
}

/// ทำทุกท่อนที่ยังไม่เสร็จ
pub(super) fn work(w: &Work, parts: &mut Parts, lanes: usize) -> Result<(), Halt> {
    let mut board = Board::new(w, parts, lanes);
    w.meter.carry(w.meter.pass(Pass::Single) * board.part());
    board.show();
    if parts.next().is_some() {
        shift(w, parts, &mut board, lanes)?;
    }
    if parts.next().is_some() {
        // แรมไม่พอจนมีท่อนตกค้าง ทำทีละท่อน
        board.now.together = 1;
        shift(w, parts, &mut board, 1)?;
    }
    w.meter.finish(w.meter.pass(Pass::Single));
    Ok(())
}

/// ทำท่อนที่เหลือด้วยจำนวนช่องเท่านี้จนหมดหรือมีท่อนล้ม
fn shift(w: &Work, parts: &mut Parts, board: &mut Board, lanes: usize) -> Result<(), Halt> {
    let bench = Bench::new(w, parts);
    let mut ended = None;
    let mut unwritten = None;
    std::thread::scope(|s| {
        let (tell, news) = mpsc::channel();
        for lane in 0..lanes {
            let (tell, bench) = (tell.clone(), &bench);
            s.spawn(move || bench.lane(lane, lanes, &tell));
        }
        // ทุกช่องจบแล้วข่าวหมดเอง
        drop(tell);
        for item in news {
            match item {
                News::Began(n) => board.set(n, SegmentState::Run, 0),
                News::Moved(n, p) => board.moved(n, &p),
                News::Ended(n, Ok(made)) => {
                    board.done(n, made.bytes);
                    if let Err(why) = parts.finish(n, made) {
                        bench.halt.store(true, Ordering::SeqCst);
                        unwritten = Some(why);
                    }
                }
                News::Ended(n, Err(fault)) => {
                    let state = match &fault {
                        Fault::Stopped | Fault::Crowded => SegmentState::Wait,
                        Fault::Unfit(_) | Fault::Failed(_) => SegmentState::Bad,
                    };
                    board.set(n, state, 0);
                    // ท่อนแรกที่ล้มคือเหตุจริง ท่อนอื่นถูกหยุดตาม
                    if state == SegmentState::Bad && ended.is_none() {
                        ended = Some(fault);
                    }
                }
            }
            board.show();
        }
    });
    let bad = |why: String| {
        let title = "เข้ารหัสภาพไม่สำเร็จ";
        Halt::Problem(fail("tool", title, vec![why, w.untouched.into()]))
    };
    match ended {
        Some(Fault::Unfit(why)) => Err(Halt::Unfit(why)),
        Some(Fault::Failed(why)) => Err(bad(why)),
        _ if unwritten.is_some() => Err(bad(unwritten.unwrap_or_default())),
        _ if (w.cx.stop)() => Err(Halt::Problem(stopped(w, parts))),
        _ => Ok(()),
    }
}

/// หยุดกลางทาง บอกว่าเก็บอะไรไว้
fn stopped(w: &Work, parts: &Parts) -> ApplyProblem {
    let kept = parts.kept();
    if kept.done == 0 {
        return w.stopped();
    }
    let told = format!(
        "เก็บท่อนที่เสร็จไว้ {} จาก {} ท่อน เริ่มเรื่องนี้อีกครั้งแล้วทำต่อจากท่อนที่เหลือ",
        kept.done, kept.total
    );
    fail("cancelled", "หยุดแล้ว", vec![told, w.untouched.into()])
}

impl<'a> Bench<'a> {
    fn new(w: &Work<'a>, parts: &Parts) -> Self {
        let Ctx {
            tools,
            work,
            user_encoders,
            priority,
            stop,
            ..
        } = *w.cx;
        let todo = (0..parts.len()).filter(|n| !parts.is_done(*n));
        let task = |n: usize| Task {
            n,
            args: command(w, parts, n).1,
            draft: parts.draft(n),
            file: parts.file(n),
            frames: parts.piece(n).frames,
            jumped: n > 0 || w.video.cut.is_some(),
        };
        Self {
            tools,
            work,
            user_encoders,
            priority,
            stop,
            cwd: w.scratch.cwd(),
            codec: w.video.codec,
            waiting: Mutex::new(todo.map(task).collect()),
            halt: AtomicBool::new(false),
            each: room::each(w.video),
        }
    }

    fn halted(&self) -> bool {
        self.halt.load(Ordering::SeqCst) || (self.stop)()
    }

    /// หยิบทีละท่อนจนหมด · lanes คือจำนวนช่องทั้งหมด
    fn lane(&self, lane: usize, lanes: usize, tell: &Sender<News>) {
        // ตอนเริ่มทุกช่องถามแรมพร้อมกัน ช่องหลังจึงนับช่องก่อนหน้าที่ยังไม่ทันใช้แรมด้วย
        let mut more = lane + 1;
        while lane == 0 || room::fits(room::free(), more, self.each) {
            more = 1;
            if self.halted() {
                return;
            }
            let Some(task) = self.waiting.lock_or_recover().pop_front() else {
                return;
            };
            let _ = tell.send(News::Began(task.n));
            let made = self.one(&task, tell);
            let crowded = matches!(made, Err(Fault::Crowded)) && lanes > 1;
            let made = match made {
                Err(Fault::Crowded) if !crowded => {
                    Err(Fault::Failed("แรมไม่พอ ปิดโปรแกรมอื่นก่อน หรือลดขนาดภาพ".into()))
                }
                made => made,
            };
            if made.is_err() && !crowded {
                self.halt.store(true, Ordering::SeqCst);
            }
            let _ = tell.send(News::Ended(task.n, made));
            if crowded {
                // ช่องนี้เลิก ท่อนนี้เหลือไว้ทำรอบหลังเมื่อช่องอื่นคืนแรมแล้ว
                return;
            }
        }
    }

    fn one(&self, task: &Task, tell: &Sender<News>) -> Result<Made, Fault> {
        // คำสั่งไม่เขียนทับไฟล์ใด ท่อนที่เขียนค้างจากรอบก่อนต้องเอาออกเอง
        let _ = std::fs::remove_file(&task.draft);
        let ran = self.encode(task, tell);
        if ran.is_err() {
            let _ = std::fs::remove_file(&task.draft);
        }
        let log = ran?;
        let bytes = settle(&task.draft, &task.file)
            .map_err(|e| Fault::Failed(format!("เก็บท่อนที่เสร็จไม่ได้ {e}")))?;
        Ok(Made {
            bytes,
            flaws: log.flaws(task.jumped),
            encoder: encoder_name::of(self.codec, &log, &task.file),
        })
    }

    fn encode(&self, task: &Task, tell: &Sender<News>) -> Result<Log, Fault> {
        let quiet = Ctx {
            tools: self.tools,
            work: self.work,
            user_encoders: self.user_encoders,
            priority: self.priority,
            expect: None,
            stop: &|| self.halted(),
            emit: &|_| {},
        };
        let mut p = Progress::default();
        let end = proc::run(&quiet, self.cwd, "ffmpeg", &task.args, &mut |l| {
            if p.read(l) {
                let _ = tell.send(News::Moved(task.n, p.clone()));
            }
        });
        let log = match end.map_err(Fault::Failed)? {
            End::Done(log) => log,
            End::Cancelled => return Err(Fault::Stopped),
            End::Failed(f) if short_of_memory(&f) => return Err(Fault::Crowded),
            End::Failed(f) => {
                let why = why::of_failure(self.codec, &f).unwrap_or(f.why);
                return Err(Fault::Failed(why.line()));
            }
        };
        let counted = count::frames(&quiet, &task.draft).map_err(|miss| match miss {
            count::Miss::Stopped => Fault::Stopped,
            count::Miss::Failed(why) => Fault::Failed(why),
        })?;
        if (p.frame, p.dropped + p.repeated, counted) != (task.frames, 0, task.frames) {
            let [got, all] = [counted, task.frames].map(count_text);
            let hurt = if log.flaws(task.jumped) > 0 {
                "ต้นฉบับมีจุดเสีย "
            } else {
                ""
            };
            return Err(Fault::Unfit(format!(
                "{hurt}ท่อนที่ {} ได้ {got} เฟรม ต้นฉบับมี {all} เฟรม",
                task.n + 1
            )));
        }
        Ok(log)
    }
}

/// ลงดิสก์จริงก่อนเปลี่ยนชื่อ ไฟดับแล้วไม่เหลือไฟล์ชื่อจริงที่เนื้อว่าง
fn settle(draft: &Path, file: &Path) -> std::io::Result<u64> {
    let open = std::fs::File::options().write(true).open(draft)?;
    open.sync_all()?;
    let bytes = open.metadata()?.len();
    drop(open);
    std::fs::rename(draft, file)?;
    Ok(bytes)
}

fn short_of_memory(f: &Failure) -> bool {
    let words = [
        "Cannot allocate memory",
        "malloc",
        "Out of memory",
        "out of memory",
    ];
    f.lines.iter().any(|l| words.iter().any(|w| l.contains(w)))
}

/// แถบความคืบหน้าของทุกท่อน
struct Board<'a> {
    w: &'a Work<'a>,
    now: SegmentsNow,
    /// เฟรมต่อวินาทีกับขนาดของแต่ละท่อน
    pace: Vec<(f64, u64)>,
}

impl<'a> Board<'a> {
    fn new(w: &'a Work<'a>, parts: &Parts, together: usize) -> Self {
        let row = |n: usize| {
            let frames = parts.piece(n).frames;
            let (state, at) = if parts.is_done(n) {
                (SegmentState::Done, frames)
            } else {
                (SegmentState::Wait, 0)
            };
            SegmentRow { state, frames, at }
        };
        Self {
            w,
            now: SegmentsNow {
                together,
                rows: (0..parts.len()).map(row).collect(),
            },
            pace: vec![(0.0, 0); parts.len()],
        }
    }

    fn set(&mut self, n: usize, state: SegmentState, at: u64) {
        if let Some(row) = self.now.rows.get_mut(n) {
            row.state = state;
            row.at = at;
        }
        if let Some(pace) = self.pace.get_mut(n) {
            *pace = (0.0, 0);
        }
    }

    fn moved(&mut self, n: usize, p: &Progress) {
        let frames = self.now.rows.get(n).map_or(0, |row| row.frames);
        self.set(n, SegmentState::Run, p.frame.min(frames));
        if let Some(pace) = self.pace.get_mut(n) {
            *pace = (p.fps, p.bytes);
        }
    }

    fn done(&mut self, n: usize, bytes: u64) {
        let frames = self.now.rows.get(n).map_or(0, |row| row.frames);
        self.set(n, SegmentState::Done, frames);
        if let Some(pace) = self.pace.get_mut(n) {
            pace.1 = bytes;
        }
    }

    /// ส่วนที่เสร็จของทั้งเรื่อง 0 ถึง 1
    fn part(&self) -> f64 {
        let total = |of: fn(&SegmentRow) -> u64| self.now.rows.iter().map(of).sum::<u64>() as f64;
        total(|r| r.at) / total(|r| r.frames).max(1.0)
    }

    fn show(&self) {
        let rows = &self.now.rows;
        let done = rows.iter().filter(|r| r.state == SegmentState::Done);
        let phase = format!("กำลังเข้ารหัสภาพ เสร็จ {} จาก {} ท่อน", done.count(), rows.len());
        let fps: f64 = self.pace.iter().map(|p| p.0).sum();
        let bytes = self.pace.iter().map(|p| p.1).sum();
        let meter = self.w.meter;
        meter.divided(self.now.clone());
        let weight = meter.pass(Pass::Single);
        meter.show(&phase, weight, self.part(), Some(fps), bytes);
    }
}

#[cfg(test)]
#[path = "crew_tests.rs"]
mod tests;
