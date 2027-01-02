//! แบ่งเฟรมให้หลายเธรดให้คะแนนพร้อมกัน (แผน encode ชั้น 4.2) · ถอดภาพสองข้างด้วย ffmpeg ข้างละตัว จับคู่ที่เธรดนี้ แล้วส่งให้คนที่ว่าง
//! 🔴 คู่ที่รออยู่มีไม่เกินหนึ่งคู่ คนให้คะแนนช้ากว่าคนถอดภาพเสมอ ไม่จำกัดแล้วหนังทั้งเรื่องมากองในแรม
use std::ffi::OsString;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::sync::{Condvar, Mutex, PoisonError};

use super::eyes::Sight;
use super::feed::{Feed, Frame};
use super::level::Which;
use super::pairs::Pairs;
use super::side::Take;
use super::{Bout, Measured, Miss, ScoreKind, Side, Spot, share};
use crate::app::lock::LockExt;
use crate::app::tools::words;
use crate::app::winutil::lower_this_thread;
use crate::vencode::Ctx;

/// จุดภาพที่ให้คะแนนพร้อมกันได้ สี่ภาพของ 1080p หรือหนึ่งภาพของ 4K · ระหว่างคิดภาพ 1080p คู่หนึ่งกินแรมราว 480 MB (วัดจากเครื่องจริง)
/// 🔴 รวมแล้วราว 2 GB คอมที่แรม 8 GB ยังใช้งานอย่างอื่นได้
const DOTS_AT_ONCE: usize = 4 * 1920 * 1080;

/// โควตาจุดภาพก้อนเดียวของทั้งโปรแกรม · หลายเรื่องหา crf พร้อมกัน ห้องลองค่ากับปุ่มวัดคะแนนใช้ก้อนเดียวกัน (BUGS ข้อ 1235)
struct Quota {
    used: Mutex<usize>,
    freed: Condvar,
}

static QUOTA: Quota = Quota {
    used: Mutex::new(0),
    freed: Condvar::new(),
};

/// ที่ว่างของภาพหนึ่งคู่ คืนเองเมื่อให้คะแนนเสร็จหรือล้ม
struct Seat<'a>(&'a Quota, usize);

impl Quota {
    /// รอจนมีที่ว่าง · ภาพใหญ่กว่าโควตาได้คิดทีละภาพ
    fn seat(&self, dots: usize) -> Seat<'_> {
        let mut used = self.used.lock_or_recover();
        while *used > 0 && *used + dots > DOTS_AT_ONCE {
            used = self
                .freed
                .wait(used)
                .unwrap_or_else(PoisonError::into_inner);
        }
        *used += dots;
        Seat(self, dots)
    }
}

impl Drop for Seat<'_> {
    fn drop(&mut self) {
        *self.0.used.lock_or_recover() -= self.1;
        self.0.freed.notify_all();
    }
}

/// กี่เธรด · เว้นไว้ให้ตัวถอดภาพกับหน้าจอ
fn hands(sight: &Sight) -> usize {
    let cores = std::thread::available_parallelism().map_or(4, usize::from);
    let dots = (sight.size.width as usize * sight.size.height as usize).max(1);
    (DOTS_AT_ONCE / dots).clamp(1, cores.saturating_sub(2).max(1))
}

pub fn measure(
    kind: ScoreKind,
    bout: &Bout,
    cx: &Ctx,
    on: &mut dyn FnMut(f64),
) -> Result<Measured, Miss> {
    let Bout {
        base, film, level, ..
    } = *bout;
    let sight = Sight {
        size: level.size,
        light: level.light,
        deep: level.deep,
    };
    let lag = film.lag(base);
    let open = |side: &Side, other: &Side, lag: f64, which: Which| {
        let tail = format!(
            "{},{},showinfo=checksum=0[out]",
            side.clock(other, lag, Take::one_in(bout.every)),
            level.rgb(side, which)
        );
        let args = raw_args(side, &side.chain(0, &tail));
        Feed::open((cx.tools, cx.priority), bout.cwd, &args, sight.bytes())
    };
    let mut feeds = (
        open(base, film, 0.0, Which::Base)?,
        open(film, base, lag, Which::Film)?,
    );
    let judge = Judge {
        dots: sight.size.width as usize * sight.size.height as usize,
        score: |base: &[u8], film: &[u8]| sight.score(kind, base, film),
        scored: Mutex::default(),
        failed: Mutex::default(),
        quit: AtomicBool::new(false),
    };
    let stop = || (cx.stop)() || judge.quit.load(Ordering::SeqCst);
    let mut next_base = || feeds.0.next(&stop);
    let mut next_film = || feeds.1.next(&stop);
    let mut pairs = Pairs::new(&mut next_base, &mut next_film, film.reach(base));
    let (send, take) = sync_channel(1);
    let take = Mutex::new(take);
    let idle = cx.priority != "normal";
    let fed = std::thread::scope(|s| {
        for _ in 0..hands(&sight) {
            s.spawn(|| {
                lower_this_thread(idle);
                judge.work(&take);
            });
        }
        deal(&mut pairs, send, on)
    });
    if let Some(why) = judge.failed.lock_or_recover().take() {
        return Err(Miss::Broken(why));
    }
    fed?;
    let mut spots = std::mem::take(&mut *judge.scored.lock_or_recover());
    spots.sort_by(|a, b| a.at.total_cmp(&b.at));
    Ok(Measured {
        missing: share(pairs.alone, spots.len()),
        spots,
    })
}

type Pair = (Frame, Frame);

/// ส่งทีละคู่จนหมด · รับ send มาเป็นเจ้าของ จบแล้วช่องปิด คนที่รออยู่จึงเลิก
fn deal(pairs: &mut Pairs, send: SyncSender<Pair>, on: &mut dyn FnMut(f64)) -> Result<(), Miss> {
    while let Some(pair) = pairs.next()? {
        let at = pair.0.at;
        if send.send(pair).is_err() {
            break;
        }
        on(at);
    }
    drop(send);
    Ok(())
}

struct Judge<S> {
    /// จุดภาพของหนึ่งภาพ
    dots: usize,
    /// ให้คะแนนหนึ่งคู่ ต้นฉบับก่อน
    score: S,
    scored: Mutex<Vec<Spot>>,
    failed: Mutex<Option<String>>,
    /// มีคนล้มแล้ว ที่เหลือไม่ต้องทำต่อ
    quit: AtomicBool,
}

impl<S: Fn(&[u8], &[u8]) -> Result<f64, String> + Sync> Judge<S> {
    fn work(&self, take: &Mutex<Receiver<Pair>>) {
        loop {
            // ปล่อยกุญแจก่อนให้คะแนน ไม่งั้นคนอื่นรอทั้งที่มีงาน
            let got = take.lock_or_recover().recv();
            let Ok((base, film)) = got else {
                return;
            };
            if self.quit.load(Ordering::SeqCst) {
                continue;
            }
            // ห้องสมุดล้มกลางภาพต้องกลายเป็นข้อผิดพลาด เธรดตายครบทุกตัวแล้วคนส่งภาพรอช่องว่างไปตลอด
            let _seat = QUOTA.seat(self.dots);
            let score = catch_unwind(AssertUnwindSafe(|| (self.score)(&base.dots, &film.dots)))
                .unwrap_or_else(|_| Err("ตัวให้คะแนนหยุดทำงานกลางภาพ".into()));
            match score {
                Ok(value) => self
                    .scored
                    .lock_or_recover()
                    .push(Spot { at: base.at, value }),
                Err(why) => {
                    self.failed.lock_or_recover().get_or_insert(why);
                    self.quit.store(true, Ordering::SeqCst);
                }
            }
        }
    }
}

/// คำสั่งที่ส่งภาพดิบออกทางช่องผลปกติ
fn raw_args(side: &Side, graph: &str) -> Vec<OsString> {
    let mut args = words("-nostdin -hide_banner -nostats -v info");
    args.extend(side.input.iter().cloned());
    args.extend(["-filter_complex".into(), graph.into()]);
    args.extend(words("-map [out] -an -fps_mode passthrough -f rawvideo -"));
    args
}

#[cfg(test)]
#[path = "crew_tests.rs"]
mod tests;
