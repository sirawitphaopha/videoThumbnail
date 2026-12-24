//! แบ่งเฟรมให้หลายเธรดให้คะแนนพร้อมกัน (แผน encode ชั้น 4.2) · ถอดภาพสองข้างด้วย ffmpeg ข้างละตัว จับคู่ที่เธรดนี้ แล้วส่งให้คนที่ว่าง
//! 🔴 คู่ที่รออยู่มีไม่เกินหนึ่งคู่ คนให้คะแนนช้ากว่าคนถอดภาพเสมอ ไม่จำกัดแล้วหนังทั้งเรื่องมากองในแรม
use std::ffi::OsString;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};

use super::eyes::Sight;
use super::feed::{Feed, Frame};
use super::level::Which;
use super::pairs::Pairs;
use super::side::Take;
use super::{Bout, Miss, ScoreKind, Side, Spot};
use crate::app::lock::LockExt;
use crate::vencode::Ctx;

/// จุดภาพที่ให้คะแนนพร้อมกันได้ สี่ภาพของ 1080p หรือหนึ่งภาพของ 4K · ระหว่างคิดภาพ 1080p คู่หนึ่งกินแรมราว 480 MB (วัดจากเครื่องจริง)
/// 🔴 รวมแล้วราว 2 GB คอมที่แรม 8 GB ยังใช้งานอย่างอื่นได้
const DOTS_AT_ONCE: usize = 4 * 1920 * 1080;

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
) -> Result<Vec<Spot>, Miss> {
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
        Feed::open(cx.tools, bout.cwd, &args, sight.bytes())
    };
    let mut feeds = (
        open(base, film, 0.0, Which::Base)?,
        open(film, base, lag, Which::Film)?,
    );
    let judge = Judge {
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
    let fed = std::thread::scope(|s| {
        for _ in 0..hands(&sight) {
            s.spawn(|| judge.work(&take));
        }
        deal(&mut pairs, send, on)
    });
    if let Some(why) = judge.failed.lock_or_recover().take() {
        return Err(Miss::Broken(why));
    }
    fed?;
    let mut spots = std::mem::take(&mut *judge.scored.lock_or_recover());
    spots.sort_by(|a, b| a.at.total_cmp(&b.at));
    Ok(spots)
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
    let words = |text: &str| -> Vec<OsString> { text.split(' ').map(OsString::from).collect() };
    let mut args = words("-nostdin -hide_banner -nostats -v info");
    args.extend(side.input.iter().cloned());
    args.extend(["-filter_complex".into(), graph.into()]);
    args.extend(words("-map [out] -an -fps_mode passthrough -f rawvideo -"));
    args
}

#[cfg(test)]
#[path = "crew_tests.rs"]
mod tests;
