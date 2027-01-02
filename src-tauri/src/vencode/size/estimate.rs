//! คาดขนาดกับเวลาจากการลองเข้ารหัสจริงหลายช่วง แล้วคูณขยายตามความยาว (BUGS ข้อ 1068 1162)
use crate::app::finish::Trouble;
use crate::vencode::choice::RateMode;
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::{known_bytes, need_bytes, out_secs, planned_kbps, source_extras};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::tools::run_tool_timeout;
use crate::scene::{SceneJob, coded};
use crate::vencode::args::{Pass, VideoJob, words};
use crate::vencode::codecs::Quality;
use crate::vencode::proc::End;
use crate::vencode::run::{Work, check_space};
use crate::vencode::scratch::Scratch;
use crate::vencode::source::{PROBE_TIMEOUT, SourceInfo};
use crate::vencode::spec::{EncodeJob, Rate};
use crate::vencode::text::{UNTOUCHED, size_of};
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

/// ตั้งบิตเรตแล้วตัวเข้ารหัสเกินได้ราวหนึ่งในยี่สิบ
const LOOSE: u64 = 20;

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

/// เสียงแทร็กหนึ่งในทุกช่วงที่ดู · TrueHD ไม่บอกว่าแพ็กเก็ตยาวเท่าไหร่ จึงนับจากเวลาของแพ็กเก็ตถัดไป
#[derive(Default)]
struct Heard {
    last: Option<(f64, f64)>,
    secs: f64,
    bytes: f64,
}

impl Heard {
    fn add(&mut self, at: f64, bytes: f64) {
        // ห่างกว่านี้คือขึ้นช่วงใหม่
        if let Some((from, size)) = self
            .last
            .filter(|(from, _)| (0.0..1.0).contains(&(at - from)))
        {
            self.secs += at - from;
            self.bytes += size;
        }
        self.last = Some((at, bytes));
    }

    fn rate(&self) -> Option<u64> {
        (self.secs > 0.5).then(|| (self.bytes * 8.0 / self.secs) as u64)
    }
}

/// บิตเรตของเสียงที่หัวไฟล์ไม่จด วัดจากแพ็กเก็ตในช่วงเดียวกับที่ลองภาพ ไม่ต้องถอดเสียง (AUDIT encode ข้อ 32)
/// อ่านไม่ได้ปล่อยว่างไว้ ตัวคิดขนาดเดาตามชนิดเสียงเอง (copied_rate)
fn weigh_sound(src: &mut SourceInfo, tools: &Path, spots: &[[f64; 2]]) {
    if src.audio.iter().all(|a| a.bitrate.is_some()) {
        return;
    }
    let span = |[from, to]: &[f64; 2]| format!("{:.3}%+{:.3}", src.start + from, to - from);
    let spans: Vec<String> = spots.iter().map(span).collect();
    let mut args: Vec<OsString> = words("-v error -select_streams a -read_intervals")
        .into_iter()
        .map(OsString::from)
        .collect();
    args.push(spans.join(",").into());
    args.extend(
        words("-show_entries packet=stream_index,pts_time,size -of csv=p=0")
            .into_iter()
            .map(OsString::from),
    );
    args.push(src.path.clone().into());
    let Ok(said) = run_tool_timeout(tools, "ffprobe", &args, PROBE_TIMEOUT) else {
        return;
    };
    let mut heard: HashMap<u64, Heard> = HashMap::new();
    for line in String::from_utf8_lossy(&said.stdout).lines() {
        let mut cells = line.trim_end_matches(',').split(',');
        let mut number = || cells.next()?.parse::<f64>().ok();
        if let (Some(stream), Some(at), Some(bytes)) = (number(), number(), number()) {
            heard.entry(stream as u64).or_default().add(at, bytes);
        }
    }
    for track in src.audio.iter_mut().filter(|a| a.bitrate.is_none()) {
        track.bitrate = heard.get(&track.stream).and_then(Heard::rate);
    }
}

/// ลองเข้ารหัสหลายช่วงด้วยค่าเดียวกับงานจริง แล้วคูณขยายตามความยาว · ไม่เขียนอะไรข้างหนัง
pub fn estimate(job: &EncodeJob, cx: &Ctx) -> Result<Estimate, ApplyProblem> {
    if let Some(SceneJob::Join(join)) = &job.scene {
        return coded::estimate(job, join, cx);
    }
    let job = &side_files::for_trial(job);
    let tool = |e: String| fail(Trouble::Other, "คาดขนาดไม่ได้", vec![e]);
    let mut src = source::read(cx.tools, std::path::Path::new(&job.src)).map_err(tool)?;
    look::settle_field(&mut src, &job.spec.picture.filters, cx);
    let secs = out_secs(&src, job.cut);
    let spots = windows(job.cut.map_or(0.0, |c| c[0]), secs);
    weigh_sound(&mut src, cx.tools, &spots);
    let v = VideoJob::new(job, &src).map_err(tool)?;
    exe::confirm(&v, cx, UNTOUCHED)?;
    let t = tracks::resolve(job, &src, v.container);
    let other = known_bytes(&src, &t, job.cut);
    if v.codec.is_copy() {
        return Ok(copied(&src, secs, other));
    }
    let kbps = planned_kbps(job, &src, &t).map_err(tool)?;
    // ไฟล์ลองอยู่ในโฟลเดอร์ของโปรแกรมบนไดรฟ์ C มีได้ทีละช่วง
    let one = EncodeJob {
        cut: spots.first().copied(),
        ..job.clone()
    };
    check_space(need_bytes(&v, &one, &t, None), cx.work, UNTOUCHED)?;
    let scratch = Scratch::new(cx.work, "estimate", cx.work).map_err(tool)?;
    let mut tried = vec![];
    for (i, spot) in spots.iter().enumerate() {
        let turn = (i, spots.len());
        tried.push(try_spot(&v, job, cx, &scratch, turn, *spot, kbps)?);
    }
    let measured = sum_up(&tried, &v, v.plan().len(), secs, other);
    // เรื่องสั้นลองมาทั้งเรื่องแล้ว ขนาดที่ได้คือขนาดจริง
    if spots.len() == 1 {
        return Ok(measured);
    }
    let set = u64::from(kbps) * 125;
    Ok(as_set(
        measured,
        &job.spec.video.rate,
        (set as f64 * secs) as u64 + other,
    ))
}

/// คัดลอกภาพเดิมไม่ต้องลอง · หัวไฟล์ไม่จดบิตเรตของภาพ ภาพคือที่เหลือของไฟล์หลังหักเสียงกับซับทุกแทร็ก (AUDIT encode ข้อ 63)
/// เสียงที่หักมาจากการวัดบางช่วง จึงเผื่อหนึ่งในสิบของที่หัก
fn copied(src: &SourceInfo, secs: f64, other: u64) -> Estimate {
    let (video, doubt) = match src.video.bitrate {
        Some(rate) => ((rate as f64 * secs / 8.0) as u64, 0),
        None => {
            let extras = source_extras(src);
            (src.size.saturating_sub(extras), extras / 10)
        }
    };
    let bytes = video + other;
    Estimate {
        bytes,
        low: bytes.saturating_sub(doubt),
        high: bytes + doubt,
        ..Estimate::default()
    }
}

/// เวลาทั้งงานที่คาดจากการลองช่วงเดียวกลางเรื่อง วินาที · บอกได้แค่ว่างานยาวหรือสั้น ใช้เวลาหนึ่งในแปดของการคาดขนาด
pub fn quick_seconds(w: &Work, job: &EncodeJob) -> Result<f64, ApplyProblem> {
    let tool = |e: String| fail(Trouble::Other, "คาดเวลาไม่ได้", vec![e]);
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
    let tool = |e: String| fail(Trouble::Tool, "ลองเข้ารหัสไม่สำเร็จ", vec![e]);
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
        return Err(cancelled(UNTOUCHED, None));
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
        End::Cancelled => return Err(cancelled(UNTOUCHED, None)),
        End::Failed(f) => {
            return Err(tool(order.why(f).line()));
        }
        // ลองเพื่อคาดขนาด ไม่ได้เก็บไฟล์
        End::Clean(_) | End::Flawed(_) => {}
    }
    let bytes = size_of(&out);
    if p.frame == 0 {
        return Err(tool(format!("ลองที่ {:.0} วินาทีแล้วไม่ได้ภาพ", spot[0])));
    }
    let first = first_frame(cx.tools, &out).unwrap_or(0.0);
    // ไม่เสียคุณภาพที่ 4K ช่วงเดียวเกือบหนึ่ง GB เก็บไว้ครบแปดช่วงแล้วไดรฟ์ C เต็มได้ (AUDIT encode ข้อ 33)
    let _ = std::fs::remove_file(&out);
    let pace = part.pace();
    Ok(Tried {
        bytes: bytes as f64,
        first,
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
    Estimate {
        bytes: size(per_sec),
        low: size(per_sec - spread),
        high: size(per_sec + spread),
        fps,
        seconds: frames / fps.max(0.01) * rounds * checks,
    }
}

/// ตั้งบิตเรตหรือขนาดไว้แล้ว ขนาดรู้จากที่ตั้ง ที่ลองบอกได้แค่ความเร็ว · planned คือขนาดทั้งไฟล์ตามบิตเรตของภาพ
/// ที่ลองได้เล็กกว่ายังบอกเป็นช่วงต่ำ ภาพนิ่งหรือดำใช้ไม่ถึงที่ตั้งได้จริง (AUDIT encode ข้อ 31)
fn as_set(e: Estimate, rate: &Rate, planned: u64) -> Estimate {
    let (bytes, high) = match &rate.mode {
        RateMode::Bitrate => (planned, planned + planned / LOOSE),
        RateMode::Size => {
            let limit = (rate.size_mb * 1e6) as u64;
            (planned.min(limit), limit)
        }
        _ => return e,
    };
    Estimate {
        bytes,
        low: e.low.min(bytes),
        high,
        ..e
    }
}

#[cfg(test)]
#[path = "estimate_tests.rs"]
mod tests;
