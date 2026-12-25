//! คาดขนาดกับเวลาจากการลองเข้ารหัสจริงหลายช่วง แล้วคูณขยายตามความยาว (BUGS ข้อ 1068 1162)
use std::ffi::OsString;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::{known_bytes, out_secs, planned_kbps};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::tools::run_tool_timeout;
use crate::scene::{SceneJob, coded};
use crate::vencode::args::{Pass, VideoJob, words};
use crate::vencode::codecs::Quality;
use crate::vencode::proc::End;
use crate::vencode::run::Work;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::PROBE_TIMEOUT;
use crate::vencode::spec::EncodeJob;
use crate::vencode::{Ctx, Step, card_turn, exe, look, setup, side_files, source, tracks};

/// ขนาดกับเวลาที่คาดจากการลองจริง · คิวจำไว้ในไฟล์ (queue/)
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(default)]
pub struct Estimate {
    pub bytes: u64,
    /// ช่วงที่น่าจะเป็น คิดจากความต่างของแต่ละช่วงที่ลอง
    pub low: u64,
    pub high: u64,
    /// เฟรมต่อวินาทีของรอบที่ช้าสุด
    pub fps: f64,
    /// เวลาทั้งงานที่คาด วินาที
    pub seconds: f64,
}

/// ลองกี่ช่วง ช่วงละกี่วินาที · เวลารวมเท่ากัน หลายช่วงสั้นแม่นกว่า วัดกับหนังจริงแปดเรื่อง สี่ช่วงช่วงละ 5 วินาที
/// คลาดเฉลี่ย 9% มากสุด 18% แปดช่วงช่วงละ 2.5 วินาทีคลาดเฉลี่ย 5% มากสุด 13% (BUGS ข้อ 1162)
const SPOTS: u32 = 8;
const SPOT: f64 = 2.5;

/// ช่วงที่ลอง เวลาเริ่มกับเวลาจบ · กลางของแต่ละส่วนที่ยาวเท่ากัน เรื่องสั้นลองทั้งเรื่อง
fn windows(from: f64, secs: f64) -> Vec<[f64; 2]> {
    let n = f64::from(SPOTS);
    if secs <= n * SPOT {
        return vec![[from, from + secs]];
    }
    (0..SPOTS)
        .map(|i| {
            let mid = from + secs * (f64::from(i) + 0.5) / n;
            [mid - SPOT / 2.0, mid + SPOT / 2.0]
        })
        .collect()
}

/// ค่าจริงน่าจะห่างจากที่คาดไม่เกินเท่านี้ · สองเท่าของความคลาดของค่าเฉลี่ย ลองหลายช่วงแล้วแคบลง
fn margin(rates: &[f64], mean: f64) -> f64 {
    // ลองทั้งเรื่องแล้วไม่ต้องเผื่อ
    if rates.len() < 2 {
        return 0.02 * mean;
    }
    let n = rates.len() as f64;
    let squares: f64 = rates.iter().map(|r| (r - mean).powi(2)).sum();
    2.0 * (squares / (n - 1.0) / n).sqrt()
}

/// เฟรมหลักของหนังจริงห่างกันได้ถึงเท่านี้ ค่าตั้งต้นของ x264 กับ x265 · ที่มาก่อนเพราะฉากเปลี่ยนอยู่ในช่วงที่ลองแล้ว
const KEY_EVERY: f64 = 250.0;

struct Tried {
    bytes: f64,
    /// ขนาดของเฟรมแรก เป็นเฟรมหลักเสมอ อ่านไม่ได้คือศูนย์
    first: f64,
    frames: f64,
    took: f64,
    secs: f64,
}

impl Tried {
    /// ไบต์ต่อวินาทีถ้าช่วงนี้อยู่กลางเรื่อง · ทุกช่วงที่ลองเริ่มด้วยเฟรมหลักซึ่งใหญ่กว่าเฟรมอื่นสิบเท่า ในหนังจริงมาห่างกว่านั้นมาก
    /// นับตรง ๆ แล้วคาดใหญ่เกินไปหนึ่งถึงสองในสิบ เทียบกับช่วงเดียวกันของไฟล์เต็มทีละเฟรม (BUGS ข้อ 1162)
    fn rate(&self) -> f64 {
        let secs = self.secs.max(0.01);
        if self.first <= 0.0 || self.frames < 2.0 {
            return self.bytes / secs;
        }
        let rest = (self.bytes - self.first).max(0.0) / (self.frames - 1.0);
        (rest + self.first / KEY_EVERY) * self.frames / secs
    }
}

/// ขนาดของเฟรมแรกในไฟล์ที่ลอง
fn first_frame(tools: &Path, file: &Path) -> Option<f64> {
    let mut args: Vec<OsString> = words(
        "-v error -select_streams v:0 -read_intervals %+#1 -show_entries packet=size -of csv=p=0",
    )
    .into_iter()
    .map(OsString::from)
    .collect();
    args.push(file.into());
    let said = run_tool_timeout(tools, "ffprobe", &args, PROBE_TIMEOUT).ok()?;
    let text = String::from_utf8_lossy(&said.stdout);
    text.lines()
        .next()?
        .trim_end_matches(',')
        .trim()
        .parse()
        .ok()
}

/// ลองเข้ารหัสหลายช่วงด้วยค่าเดียวกับงานจริง แล้วคูณขยายตามความยาว · ไม่เขียนอะไรข้างหนัง
pub fn estimate(job: &EncodeJob, cx: &Ctx) -> Result<Estimate, ApplyProblem> {
    if let Some(SceneJob::Join(join)) = &job.scene {
        return coded::estimate(job, join, cx);
    }
    let job = &side_files::for_trial(job);
    let tool = |e: String| fail("other", "คาดขนาดไม่ได้", vec![e]);
    let mut src = source::read(cx.tools, std::path::Path::new(&job.src)).map_err(tool)?;
    look::settle_field(&mut src, &job.spec.picture.filters, cx);
    let v = VideoJob::new(job, &src).map_err(tool)?;
    exe::confirm(&v, cx, "ไฟล์ต้นฉบับไม่ถูกแตะ")?;
    let secs = out_secs(&src, job.cut);
    let t = tracks::resolve(job, &src, v.container);
    let other = known_bytes(&src, &t, job.cut);
    if v.codec.is_copy() {
        let video = src
            .video
            .bitrate
            .map_or(src.size, |b| (b as f64 * secs / 8.0) as u64);
        let bytes = video + other;
        return Ok(Estimate {
            bytes,
            low: bytes,
            high: bytes,
            fps: 0.0,
            seconds: 0.0,
        });
    }
    let kbps = planned_kbps(job, &src, &t).map_err(tool)?;
    let scratch = Scratch::new(cx.work, "estimate", cx.work).map_err(tool)?;
    let spots = windows(job.cut.map_or(0.0, |c| c[0]), secs);
    let mut tried = vec![];
    for (i, spot) in spots.iter().enumerate() {
        let turn = (i, spots.len());
        tried.push(try_spot(&v, job, cx, &scratch, turn, *spot, kbps)?);
    }
    Ok(sum_up(&tried, &v, v.plan().len(), secs, other))
}

/// เวลาทั้งงานที่คาดจากการลองช่วงเดียวกลางเรื่อง วินาที · บอกได้แค่ว่างานยาวหรือสั้น ใช้เวลาหนึ่งในแปดของการคาดขนาด
pub fn quick_seconds(w: &Work, job: &EncodeJob) -> Result<f64, ApplyProblem> {
    let tool = |e: String| fail("other", "คาดเวลาไม่ได้", vec![e]);
    let start = job.cut.map_or(0.0, |c| c[0]);
    let middle = start + (w.secs - SPOT).max(0.0) / 2.0;
    let spot = [middle, middle + SPOT.min(w.secs)];
    let quiet = Ctx {
        emit: &|_| {},
        ..*w.cx
    };
    // โฟลเดอร์แยก ซับของช่วงที่ลองต้องไม่ทับซับที่เตรียมไว้ทั้งเรื่อง
    let scratch = Scratch::new(w.cx.work, "estimate", w.cx.work).map_err(tool)?;
    let kbps = w.spec.video.rate.kbps;
    let tried = try_spot(w.video, job, &quiet, &scratch, (0, 1), spot, kbps)?;
    Ok(sum_up(&[tried], w.video, w.video.plan().len(), w.secs, 0).seconds)
}

/// ลองช่วงเดียว
fn try_spot(
    v: &VideoJob,
    job: &EncodeJob,
    cx: &Ctx,
    scratch: &Scratch,
    (i, n): (usize, usize),
    spot: [f64; 2],
    kbps: u32,
) -> Result<Tried, ApplyProblem> {
    let tool = |e: String| fail("tool", "ลองเข้ารหัสไม่สำเร็จ", vec![e]);
    // ช่วงที่ลองอยู่กลางเรื่อง ซับ เวลา และการเข้าออกจอดำต้องเหมือนตอนแปลงจริง
    let mut part = v.clone();
    setup::ready(&mut part, job, cx, scratch, Some(spot))?;
    part.cut = Some(spot);
    part.clock.lead = (spot[0] - part.clock.origin).max(0.0);
    let ext = part.stage_box().0;
    let out = scratch
        .file(&format!("partial-try{i}.{ext}"))
        .map_err(tool)?;
    let to = out.to_string_lossy();
    let order = part.order(Pass::Single, kbps, &to);
    let Some(_turn) = card_turn::wait(part.codec, cx) else {
        return Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None));
    };
    let t0 = std::time::Instant::now();
    let ran = order
        .run(cx, scratch, &mut |p| {
            let done = (p.secs / (spot[1] - spot[0]).max(0.1)).min(1.0);
            (cx.emit)(Step {
                phase: "กำลังลองคาดขนาด".into(),
                pct: (i as f64 + done) / n as f64 * 100.0,
                eta: None,
                fps: Some(p.fps),
                ..Step::default()
            });
        })
        .map_err(tool)?;
    let p = ran.progress;
    match ran.end {
        End::Cancelled => return Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None)),
        End::Failed(f) => {
            return Err(tool(order.why(f).line()));
        }
        End::Done(_) => {}
    }
    let bytes = std::fs::metadata(&out).map_or(0, |m| m.len());
    if p.frame == 0 {
        return Err(tool(format!("ลองที่ {:.0} วินาทีแล้วไม่ได้ภาพ", spot[0])));
    }
    let pace = part.pace();
    Ok(Tried {
        bytes: bytes as f64,
        first: first_frame(cx.tools, &out).unwrap_or(0.0),
        frames: p.frame as f64,
        took: t0.elapsed().as_secs_f64(),
        secs: if pace.full {
            p.frame as f64 / pace.avg.max(1.0)
        } else {
            // ลบเฟรมซ้ำแล้วนับจากเฟรมไม่ได้
            p.secs.max(spot[1] - spot[0])
        },
    })
}

fn sum_up(tried: &[Tried], v: &VideoJob, rounds: usize, secs: f64, other: u64) -> Estimate {
    let total = |f: fn(&Tried) -> f64| tried.iter().map(f).sum::<f64>();
    let length = total(|t| t.secs).max(0.01);
    // ลองมาทั้งเรื่องแล้ว ขนาดที่ได้คือขนาดจริง
    let whole = length >= secs * 0.98;
    let rate = |t: &Tried| {
        if whole {
            t.bytes / t.secs.max(0.01)
        } else {
            t.rate()
        }
    };
    let rates: Vec<f64> = tried.iter().map(rate).collect();
    let per_sec = tried.iter().map(|t| rate(t) * t.secs).sum::<f64>() / length;
    let spread = margin(&rates, per_sec);
    let size = |rate: f64| (rate.max(0.0) * secs) as u64 + other;
    let fps = total(|t| t.frames) / total(|t| t.took).max(0.01);
    let frames = secs * v.pace().avg.max(1.0);
    // รอบแรกของการทำหลายรอบเร็วกว่ารอบจริง · ตรวจไฟล์ใหม่กับรวมไฟล์ใช้อีกราวหนึ่งในสิบ
    let rounds = 1.0 + (rounds as f64 - 1.0) * 0.6;
    let checks = if v.codec.quality == Quality::None {
        1.4
    } else {
        1.1
    };
    let mut e = Estimate {
        bytes: size(per_sec),
        low: size(per_sec - spread),
        high: size(per_sec + spread),
        fps,
        seconds: frames / fps.max(0.01) * rounds * checks,
    };
    let rate = &v.spec.video.rate;
    if rate.mode == "size" {
        // ขนาดถูกล็อกไว้แล้ว ที่ลองบอกได้แค่ความเร็ว
        let limit = (rate.size_mb * 1e6) as u64;
        e.bytes = e.bytes.min(limit);
        e.low = e.low.min(e.bytes);
        e.high = limit;
    }
    e
}

#[cfg(test)]
#[path = "estimate_tests.rs"]
mod tests;
