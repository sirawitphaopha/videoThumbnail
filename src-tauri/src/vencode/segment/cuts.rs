//! วางจุดตัดของแต่ละท่อน (BUGS ข้อ 1164) · เฟรมสุดท้ายของท่อนมักได้คุณภาพต่ำกว่าเพื่อน ตัดตรงฉากเปลี่ยนจึงมองไม่เห็น
//! แบ่งเรื่องเท่า ๆ กันก่อน แล้วเลื่อนแต่ละจุดไปฉากเปลี่ยนที่ใกล้สุด ไม่มีใช้เฟรมหลักของต้นฉบับ ไม่มีอีกตัดตรงนั้นเลย
//! ถอดดูแค่ช่วงสั้นรอบแต่ละจุด หาฉากเปลี่ยนทั้งเรื่องต้องถอดทั้งเรื่อง หนัง 4K ใช้เวลาเป็นสิบนาที
//! นับเฟรมจากหัวแพ็กเก็ตทั้งไฟล์ (video/vidframes) รู้จำนวนเฟรมของทุกท่อนก่อนลงมือ
use std::ffi::OsString;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

use super::keep::Piece;
use super::{Halt, able};
use crate::app::lock::LockExt;
use crate::vencode::Ctx;
use crate::vencode::args::{head, words};
use crate::vencode::proc::{self, End, Progress};
use crate::vencode::run::Work;
use crate::vencode::source::SourceInfo;
use crate::video::seek::open_at;
use crate::video::vidframes;

const PHASE: &str = "กำลังวางจุดแบ่งท่อน";
/// ถอดหาฉากเปลี่ยนข้างละเท่านี้ เทียบกับความยาวของท่อน · ท่อนสามนาทีคือแปดวินาที ฉากหนึ่งยาวเฉลี่ยราวห้าวินาที
const SEARCH: f64 = 8.0 / 180.0;
/// หาเฟรมหลักของต้นฉบับข้างละเท่านี้ เทียบกับความยาวของท่อน
const REACH: f64 = 30.0 / 180.0;
/// ค่าตั้งต้นของตัวหาฉากเปลี่ยนใน ffmpeg ใช้ค่าเดียวกับหน้าแก้ซับ
const CHANGE: f64 = 10.0;
/// ถอดพร้อมกันกี่จุด
const HANDS: usize = 3;
/// ถอดดูท้ายเรื่องกี่วินาทีว่าไฟล์จบสมบูรณ์
const TAIL: f64 = 3.0;

/// เฟรมทั้งหมดที่งานนี้เอา
pub(super) struct Film {
    /// เวลาของทุกเฟรม วินาทีนับจากต้นไฟล์
    times: Vec<f64>,
    /// ลำดับของเฟรมที่เป็นเฟรมหลัก
    keys: Vec<usize>,
    fps: f64,
}

impl Film {
    pub fn read(w: &Work) -> Result<Self, Halt> {
        let path = Path::new(&w.src.path);
        let mut on = |read: f64, all: f64| {
            // ขั้นนี้ไม่มีน้ำหนักบนแถบ แต่ต้องเห็นว่ายังเดิน
            let part = (read / all.max(0.1)).clamp(0.0, 1.0) * 100.0;
            w.meter
                .show(&format!("{PHASE} {part:.0}%"), 0.0, 0.0, None, 0);
        };
        let table = vidframes::scan(w.cx.tools, path, &|| (w.cx.stop)(), &mut on)
            .map_err(Halt::Unfit)?
            .ok_or_else(|| Halt::Problem(w.stopped()))?;
        if table.partial {
            return Err(Halt::Unfit("อ่านเวลาของเฟรมไม่ครบทั้งเรื่อง".into()));
        }
        let at = |ms: i32| (i64::from(ms) + table.base) as f64 / 1000.0 - table.start;
        let times: Vec<f64> = table.times.iter().map(|ms| at(*ms)).collect();
        let film = Self::of(&times, &table.keys, w.src, w.video.cut);
        film.steady().map_err(|why| Halt::Unfit(why.into()))?;
        if w.video.cut.is_none() {
            film.whole_tail(w)?;
        }
        Ok(film)
    }

    /// ตัดเหลือเฟรมที่ทำรวดเดียวจะได้ ขอบเดียวกับที่ใช้ตัดช่วง (timing.rs)
    fn of(times: &[f64], keys: &[u32], src: &SourceInfo, cut: Option<[f64; 2]>) -> Self {
        let fps = src.video.fps.max(1.0);
        let [from, to] = match cut {
            // เฟรมต้นไฟล์ TS ที่ถอดไม่ได้ไม่เคยไปถึงตัวเข้ารหัส
            None => [src.video.first - src.start - 0.002, f64::INFINITY],
            Some([from, to]) => [from - 0.25 / fps, to - 0.5 / fps],
        };
        let first = times.partition_point(|t| *t < from);
        let last = times.partition_point(|t| *t < to);
        Self {
            keys: keys
                .iter()
                .map(|k| *k as usize)
                .filter(|k| (first..last).contains(k))
                .map(|k| k - first)
                .collect(),
            times: times.get(first..last).unwrap_or_default().to_vec(),
            fps,
        }
    }

    /// เริ่มเฟรมแรกถึงจบเฟรมสุดท้าย
    fn span(&self) -> [f64; 2] {
        let edge = |t: Option<&f64>| t.copied().unwrap_or(0.0);
        [
            edge(self.times.first()),
            edge(self.times.last()) + 1.0 / self.fps,
        ]
    }

    /// จำนวนเฟรมต้องตรงกับเฟรมเรต · ไฟล์ทีวีเก็บทีละครึ่งภาพนับได้สองเท่า เวลากระโดดกลางเรื่องนับได้มั่ว
    fn steady(&self) -> Result<(), &'static str> {
        let [first, end] = self.span();
        let ideal = (end - first) * self.fps;
        let off = (self.times.len() as f64 - ideal).abs();
        // เฟรมขาดได้บ้าง ไฟล์อัดทีวีหลุดเป็นช่วงสั้น
        if self.times.len() < 2 || off > (ideal * 0.01).max(2.0) {
            return Err("จำนวนเฟรมของต้นฉบับไม่ตรงกับเฟรมเรต");
        }
        Ok(())
    }

    /// ไฟล์ที่โหลดไม่ครบถอดเฟรมท้ายไม่ได้ รู้ก่อนลงมือดีกว่ารู้ตอนทำท่อนสุดท้าย
    fn whole_tail(&self, w: &Work) -> Result<(), Halt> {
        let end = self.span()[1];
        let from = self.times.partition_point(|t| *t < end - TAIL);
        let Some(start) = self.times.get(from) else {
            return Ok(());
        };
        let mut args = head();
        let at = start - 0.5 / self.fps;
        args.extend(open_at(w.cx.tools, Path::new(&w.src.path), at));
        args.extend(["-i".into(), w.src.path.clone()]);
        args.extend(["-map".into(), format!("0:{}", w.src.video.stream)]);
        args.extend(words("-an -sn -dn -fps_mode passthrough -f null -"));
        let mut got = Progress::default();
        finish(w, args, &mut |l| {
            got.read(l);
        })?;
        let want = (self.times.len() - from) as u64;
        // เฟรมครบแต่ถอดแล้วบ่น ท่อนสุดท้ายนับจุดเสียให้เอง
        if got.frame != want {
            return Err(Halt::Unfit("ต้นฉบับเสียหรือขาดตรงท้ายเรื่อง".into()));
        }
        Ok(())
    }

    /// ลำดับของเฟรมที่เวลาใกล้สุด
    fn near(&self, at: f64) -> usize {
        let after = self.times.partition_point(|t| *t < at);
        let gap = |n: usize| self.times.get(n).map_or(f64::INFINITY, |t| (t - at).abs());
        let before = after.saturating_sub(1);
        if gap(before) <= gap(after) {
            before
        } else {
            after
        }
    }

    /// ตัดก่อนเฟรมนี้ได้ · ตรงที่เฟรมขาด เวลาที่หายไปจะไม่อยู่ในท่อนไหนเลย เสียงหลังจากนั้นเลื่อนทั้งเรื่อง
    fn smooth(&self, n: usize) -> bool {
        let gap = n
            .checked_sub(1)
            .and_then(|before| Some(self.times.get(n)? - self.times.get(before)?));
        gap.is_some_and(|gap| gap <= 1.5 / self.fps)
    }

    /// จุดที่ตัดจริงของจุดที่ตั้งใจไว้ · changes คือเวลาที่ฉากเปลี่ยนรอบจุดนี้
    fn settle(&self, aim: f64, changes: &[f64], reach: f64) -> Option<usize> {
        let closest = |all: &mut dyn Iterator<Item = usize>| {
            let off = |n: &usize| {
                self.times
                    .get(*n)
                    .map_or(f64::INFINITY, |t| (t - aim).abs())
            };
            all.filter(|n| self.smooth(*n))
                .min_by(|a, b| off(a).total_cmp(&off(b)))
        };
        let within = |n: &usize| self.times.get(*n).is_some_and(|t| (t - aim).abs() <= reach);
        closest(&mut changes.iter().map(|t| self.near(*t)))
            .or_else(|| closest(&mut self.keys.iter().copied().filter(within)))
            .or_else(|| closest(&mut (0..self.times.len()).filter(within)))
    }
}

/// ท่อนทั้งหมดของเรื่อง เรียงตามเวลา ไม่มีเฟรมไหนขาดหรือซ้ำ
pub(super) fn place(w: &Work, film: &Film, long: f64) -> Result<Vec<Piece>, Halt> {
    let aims = aims(film.span(), long);
    let changes = look_around(w, film, &aims, long * SEARCH)?;
    let found = aims.iter().zip(&changes);
    let starts = found.filter_map(|(aim, changes)| film.settle(*aim, changes, long * REACH));
    let pieces = pieces(film, starts);
    if pieces.len() < 2 {
        return Err(Halt::Unfit("หาจุดตัดในเรื่องนี้ไม่ได้".into()));
    }
    Ok(pieces)
}

/// จุดตัดที่ตั้งใจไว้ แบ่งเรื่องเท่า ๆ กัน
fn aims([first, end]: [f64; 2], long: f64) -> Vec<f64> {
    let count = able::count(end - first, long);
    let each = (end - first) / count as f64;
    (1..count).map(|n| first + each * n as f64).collect()
}

fn pieces(film: &Film, starts: impl Iterator<Item = usize>) -> Vec<Piece> {
    let mut edges = vec![0];
    for start in starts {
        if edges.last().is_some_and(|last| start > *last) {
            edges.push(start);
        }
    }
    edges.push(film.times.len());
    edges
        .windows(2)
        .filter_map(|edge| {
            let from = film.times.get(edge[0])?;
            Some(Piece::new(*from, (edge[1] - edge[0]) as u64))
        })
        .collect()
}

/// เวลาที่ฉากเปลี่ยนรอบแต่ละจุด ข้างละ wide วินาที ถอดหลายจุดพร้อมกัน
fn look_around(w: &Work, film: &Film, aims: &[f64], wide: f64) -> Result<Vec<Vec<f64>>, Halt> {
    let next = AtomicUsize::new(0);
    let found: Mutex<Vec<Vec<f64>>> = Mutex::new(vec![vec![]; aims.len()]);
    let (src, cwd, first) = (w.src, w.scratch.cwd(), film.span()[0]);
    let Ctx {
        tools,
        work,
        user_encoders,
        priority,
        stop,
        ..
    } = *w.cx;
    w.meter.show(PHASE, 0.0, 0.0, None, 0);
    std::thread::scope(|s| {
        for _ in 0..HANDS.min(aims.len()) {
            s.spawn(|| {
                let quiet = Ctx {
                    tools,
                    work,
                    user_encoders,
                    priority,
                    expect: None,
                    stop,
                    emit: &|_| {},
                };
                loop {
                    let n = next.fetch_add(1, Ordering::SeqCst);
                    let Some(aim) = aims.get(n) else { break };
                    let from = (aim - wide).max(first);
                    let changes = changes(&quiet, cwd, src, [from, aim + wide]);
                    if let Some(slot) = found.lock_or_recover().get_mut(n) {
                        *slot = changes;
                    }
                }
            });
        }
    });
    if (w.cx.stop)() {
        return Err(Halt::Problem(w.stopped()));
    }
    let mut found = found.lock_or_recover();
    Ok(std::mem::take(&mut *found))
}

/// เวลาของเฟรมแรกของแต่ละฉากในช่วงนี้ · ถอดไม่ได้คือไม่เจอ ใช้เฟรมหลักแทน
fn changes(cx: &Ctx, cwd: &Path, src: &SourceInfo, [from, to]: [f64; 2]) -> Vec<f64> {
    let mut args = head();
    args.extend(open_at(cx.tools, Path::new(&src.path), from));
    args.extend(["-t".into(), format!("{:.3}", to - from)]);
    args.extend(["-i".into(), src.path.clone()]);
    args.extend(["-map".into(), format!("0:{}", src.video.stream)]);
    args.extend(words("-an -sn -dn -vf"));
    args.push(format!(
        "scale=320:-2,scdet=t={CHANGE},metadata=print:key=lavfi.scd.time:file=-"
    ));
    args.extend(words("-f null -"));
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let mut found = vec![];
    let ran = proc::run(cx, cwd, "ffmpeg", &os, &mut |line| {
        let time = line.strip_prefix("lavfi.scd.time=");
        found.extend(time.and_then(|t| t.trim().parse::<f64>().ok()));
    });
    // เวลาที่ ffmpeg บอกนับจากจุดที่เริ่มอ่าน
    match ran {
        Ok(End::Done(_)) => found.into_iter().map(|t| from + t).collect(),
        _ => vec![],
    }
}

/// เรียก ffmpeg จนจบ · ล้มแปลว่าแบ่งท่อนไม่ได้ ทำรวดเดียวจะบอกเหตุผลที่ตรงกว่า
fn finish(w: &Work, args: Vec<String>, on_line: &mut dyn FnMut(&str)) -> Result<(), Halt> {
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    match proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, on_line).map_err(Halt::Unfit)? {
        End::Done(_) => Ok(()),
        End::Cancelled => Err(Halt::Problem(w.stopped())),
        End::Failed(why) => Err(Halt::Unfit(why.line())),
    }
}

#[cfg(test)]
#[path = "cuts_tests.rs"]
mod tests;
