//! VMAF กับ XPSNR ของ ffmpeg (แผน encode ชั้น 4.2) · ทั้งคู่ดูเฟรมก่อนหน้าด้วย จึงหยิบเฟรมเดี่ยว ๆ มาวัดไม่ได้
//! อยากวัดห่าง ๆ ป้อน VMAF ครบแล้วให้ข้ามเอง · XPSNR ข้ามเองไม่เป็น จึงป้อนเป็นชุดเฟรมติดกัน แล้วไม่นับเฟรมแรกของชุด
//! 🔴 เฟรมแรกไม่มีเฟรมก่อนหน้า VMAF ถือว่าภาพนิ่งแล้วให้ต่ำผิดจริงทุกครั้ง (วัดแล้ว 88.8 เฟรมถัดไป 100) จึงไม่นับเฟรมแรก
//! คะแนนของ XPSNR อ่านจากช่องผลปกติพร้อมเวลา ของ VMAF อยู่ในไฟล์ที่มันเขียนตอนจบ เรียงตามลำดับเฟรมที่ออกมา
use std::ffi::OsString;

use super::super::small::field;
use super::level::Which;
use super::side::{Take, time_of};
use super::{Bout, Measured, Miss, ScoreKind, Side, Spot, share};
use crate::app::tools::words;
use crate::vencode::Ctx;
use crate::vencode::proc::{self, End};

/// ไฟล์ผลของ VMAF ในโฟลเดอร์ทำงาน
const LOG: &str = "partial-vmaf.csv";
/// ภาพเหมือนกันทุกจุด XPSNR เป็นอนันต์ ซึ่งส่งให้หน้าจอไม่ได้
const SAME: f64 = 100.0;
/// XPSNR อ่านภาพ 10 บิตถูกเฉพาะภาพที่กว้างลงตัวเท่านี้ กว้าง 854 ได้ 5 เดซิเบลทั้งที่จริงได้ 45
const STRIDE: u32 = 64;
/// เวลาของทุกเฟรมต้นฉบับที่เข้าตัววัด
const BASE_TIMES: &str = "base-times.txt";
/// เฟรมติดกันต่อชุดของ XPSNR
const RUN: usize = 8;
/// กว้างตั้งแต่เท่านี้ใช้แบบจำลองของจอ 4K
const FOUR_K: u32 = 2600;

/// VMAF ของภาพใหญ่ใช้แบบจำลองคนละตัว เลขเอาไปเทียบกับที่วัดจาก 1080p ไม่ได้ ต้องบอกทุกครั้ง (AUDIT encode ข้อ 94)
pub fn model_note(kind: ScoreKind, wide: u32) -> Option<String> {
    let large = kind == ScoreKind::Vmaf && wide >= FOUR_K;
    large.then(|| "ใช้แบบจำลอง VMAF ของจอ 4K เทียบเลขกับที่วัดจากภาพ 1080p ไม่ได้".into())
}

pub fn measure(
    kind: ScoreKind,
    bout: &Bout,
    cx: &Ctx,
    on: &mut dyn FnMut(f64),
) -> Result<Measured, Miss> {
    let args = args(kind, bout);
    let mut heard = Heard::of(bout.level.size.width);
    let mut listen = |line: &str| {
        if let Some(at) = heard.line(line) {
            on(at);
        }
    };
    match proc::run(cx, bout.cwd, "ffmpeg", &args, &mut listen)? {
        // เฟรมที่ถอดไม่ได้ไม่มีคู่ให้วัด (paired)
        End::Clean(_) | End::Flawed(_) => {}
        End::Cancelled => return Err(Miss::Stopped),
        End::Failed(why) => {
            return Err(Miss::Broken(format!(
                "{} วัดไม่ได้ {}",
                kind.title(),
                why.line()
            )));
        }
    }
    let read = |name: &str| {
        let file = bout.cwd.join(name);
        let text = std::fs::read_to_string(&file);
        let _ = std::fs::remove_file(&file);
        text.map_err(|e| format!("อ่านผลของ {} ไม่ได้ {e}", kind.title()))
    };
    let originals: Vec<f64> = read(BASE_TIMES)?.lines().filter_map(frame_time).collect();
    let reach = bout.film.reach(bout.base);
    let missing = missing(&originals, &heard.times, reach);
    let spots = if kind == ScoreKind::Xpsnr {
        heard.after_a_neighbour(bout.base.beat.max(bout.film.beat))
    } else {
        vmaf_table(&read(LOG)?, &heard.times)?
    };
    Ok(Measured {
        spots: paired(spots, &originals, reach),
        missing,
    })
}

/// เวลาของเฟรมจากบรรทัดหัวที่ตัวพิมพ์ของ ffmpeg เขียน
fn frame_time(line: &str) -> Option<f64> {
    let line = line.strip_prefix("frame:")?;
    field(line, "pts:").and_then(time_of)
}

/// ในรายการที่เรียงตามเวลา มีเฟรมเดียวกับเฟรมที่เวลานี้ไหม
fn has(times: &[f64], wanted: f64, reach: f64) -> bool {
    let next = times.partition_point(|at| *at < wanted - reach);
    times.get(next).is_some_and(|at| *at <= wanted + reach)
}

/// เหลือเฉพาะเฟรมที่ต้นฉบับมีเฟรมเดียวกันจริง กฎเดียวกับ pairs.rs · originals เรียงตามเวลา (AUDIT encode ข้อ 93)
fn paired(mut spots: Vec<Spot>, originals: &[f64], reach: f64) -> Vec<Spot> {
    spots.retain(|spot| has(originals, spot.at, reach));
    spots
}

/// ส่วนของเฟรมต้นฉบับระหว่างคู่แรกกับคู่สุดท้ายที่อีกไฟล์ไม่มี นับแบบเดียวกับ pairs.rs · ทั้งสองรายการเรียงตามเวลา
fn missing(originals: &[f64], others: &[f64], reach: f64) -> f64 {
    let found: Vec<bool> = originals.iter().map(|at| has(others, *at, reach)).collect();
    let first = found.iter().position(|hit| *hit);
    let last = found.iter().rposition(|hit| *hit);
    let Some(shared) = first.zip(last).and_then(|(a, b)| found.get(a..=b)) else {
        return 0.0;
    };
    let alone = shared.iter().filter(|hit| !**hit).count();
    share(alone, shared.len() - alone)
}

fn args(kind: ScoreKind, bout: &Bout) -> Vec<OsString> {
    let Bout {
        base,
        film,
        level,
        every,
        ..
    } = *bout;
    let lag = film.lag(base);
    let take = match kind {
        ScoreKind::Xpsnr => Take { every, run: RUN },
        _ => Take::ALL,
    };
    // ขอบที่เติมดำเหมือนกันทั้งสองข้าง ไม่มีความต่าง ตัวฟังคูณกลับให้เป็นของภาพจริง
    let wide = level.size.width;
    let edge = if kind == ScoreKind::Xpsnr && !wide.is_multiple_of(STRIDE) {
        format!(",pad=w={}:h=ih", wide.next_multiple_of(STRIDE))
    } else {
        String::new()
    };
    let ready = |side: &Side, other: &Side, lag: f64, which: Which| {
        format!(
            "{},{},{}{edge}",
            side.clock(other, lag, take),
            side.snap(other),
            level.yuv(base, side, which)
        )
    };
    let base_line = base.chain(0, &ready(base, film, 0.0, Which::Base));
    // ตัวจับคู่ของ ffmpeg เอาเฟรมข้างเคียงมาแทนเฟรมที่ขาด จดเวลาของต้นฉบับไว้คัดคู่ปลอมออก
    let base_line = format!(
        "{base_line},metadata=mode=add:key=base:value=1,metadata=mode=print:file={BASE_TIMES}"
    );
    let film_line = film.chain(base.files(), &ready(film, base, lag, Which::Film));
    let sync = "ts_sync_mode=nearest:shortest=1";
    let meter = if kind == ScoreKind::Vmaf {
        let model = if level.size.width >= FOUR_K {
            "vmaf_4k_v0.6.1"
        } else {
            "vmaf_v0.6.1"
        };
        let threads = std::thread::available_parallelism().map_or(4, usize::from);
        // ตัวพิมพ์พิมพ์เฉพาะเฟรมที่มีป้าย VMAF ไม่ติดป้ายให้เอง
        format!(
            "libvmaf=model=version={model}:n_threads={threads}:n_subsample={every}:log_fmt=csv:log_path={LOG}:{sync},metadata=mode=add:key=seen:value=1"
        )
    } else {
        format!("xpsnr={sync}")
    };
    let graph = format!(
        "{base_line}[base];{film_line}[film];[film][base]{meter},metadata=mode=print:file=-[out]"
    );
    let mut args = words("-nostdin -hide_banner -nostats -loglevel level+error");
    args.extend(base.input.iter().chain(&film.input).cloned());
    args.extend(["-filter_complex".into(), graph.into()]);
    args.extend(words("-map [out] -an -fps_mode passthrough -f null -"));
    args
}

/// สิ่งที่ตัวพิมพ์ของ ffmpeg บอกทีละบรรทัด
struct Heard {
    /// ภาพที่วัดกว้างกว่าภาพจริงกี่เท่า เพราะเติมขอบ
    grown: f64,
    /// เวลาของทุกเฟรมที่ออกมา
    times: Vec<f64>,
    /// ความต่างเฉลี่ยของสามแผ่นสีที่ได้แล้วของเฟรมนี้ ความสว่างหนักสี่เท่า
    error: f64,
    spots: Vec<Spot>,
}

impl Heard {
    fn of(wide: u32) -> Self {
        Self {
            grown: f64::from(wide.next_multiple_of(STRIDE)) / f64::from(wide.max(1)),
            times: vec![],
            error: 0.0,
            spots: vec![],
        }
    }

    /// เวลาของเฟรมที่เพิ่งถึง
    fn line(&mut self, line: &str) -> Option<f64> {
        if line.starts_with("frame:") {
            let at = frame_time(line).unwrap_or(f64::NAN);
            self.times.push(at);
            self.error = 0.0;
            return Some(at).filter(|at| at.is_finite());
        }
        let (plane, value) = line.strip_prefix("lavfi.xpsnr.xpsnr.")?.split_once('=')?;
        let value: f64 = value.trim().parse().ok()?;
        let weight = if plane == "y" { 4.0 } else { 1.0 };
        self.error += weight / 6.0 * 10f64.powf(-value / 10.0);
        if plane == "v" {
            let at = self.times.last().copied()?;
            let value = (-10.0 * (self.error * self.grown).log10()).min(SAME);
            if at.is_finite() {
                self.spots.push(Spot { at, value });
            }
        }
        None
    }
}

impl Heard {
    /// เฟรมที่เฟรมก่อนหน้าถูกข้ามไปเทียบการเคลื่อนไหวกับคนละช่วง คะแนนเพี้ยน · เฟรมแรกของทั้งหมดไม่มีอะไรให้เทียบ ใช้ได้
    fn after_a_neighbour(self, beat: f64) -> Vec<Spot> {
        let mut before = f64::NEG_INFINITY;
        let mut spots = self.spots;
        spots.retain(|spot| {
            let gap = spot.at - before;
            before = spot.at;
            gap < beat * 1.5 || gap.is_infinite()
        });
        spots
    }
}

/// ตารางของ VMAF ช่องแรกคือลำดับเฟรม มีเฉพาะเฟรมที่วัด
fn vmaf_table(table: &str, times: &[f64]) -> Result<Vec<Spot>, String> {
    let mut lines = table.lines();
    let head = lines.next().unwrap_or_default();
    let column = head.split(',').position(|name| name == "vmaf");
    let column = column.ok_or("ผลของ VMAF ไม่มีช่องคะแนน")?;
    let spots = lines.filter_map(|line| {
        let mut cells = line.split(',');
        let frame: usize = cells.next()?.parse().ok()?;
        let value: f64 = cells.nth(column.checked_sub(1)?)?.parse().ok()?;
        let at = times.get(frame).copied().filter(|at| at.is_finite())?;
        (frame > 0).then_some(Spot { at, value })
    });
    Ok(spots.collect())
}

#[cfg(test)]
#[path = "meters_tests.rs"]
mod tests;
