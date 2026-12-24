//! ขนาดไฟล์ คิดบิตเรตจากขนาดที่ตั้ง และคาดขนาดจากการลองเข้ารหัสจริง (BUGS ข้อ 1068 · รายงานข้อ 7.1.5 7.14.5 18.5.5)
use std::ffi::OsString;

use serde::{Deserialize, Serialize};

use super::args::{Pass, VideoJob};
use super::codecs::Quality;
use super::filters::Pace;
use super::proc::{self, End};
use super::rest::Rest;
use super::run::Work;
use super::scratch::Scratch;
use super::source::SourceInfo;
use super::spec::EncodeJob;
use super::tracks::{self, Tracks, converted_codec};
use super::{Ctx, Step, card_turn, exe, look, setup, source};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::scene::{SceneJob, coded};

/// ภาพต่ำกว่านี้ไม่มีตัวเข้ารหัสไหนให้ภาพที่ดูรู้เรื่อง
const MIN_KBPS: f64 = 24.0;
/// เล็งต่ำกว่าเพดานเล็กน้อย ตัวเข้ารหัสสองรอบคลาดได้ราวหนึ่งในร้อย
const AIM: f64 = 0.985;

/// ความยาวของไฟล์ใหม่ วินาที
pub fn out_secs(src: &SourceInfo, cut: Option<[f64; 2]>) -> f64 {
    match cut {
        Some([a, b]) if src.duration > 0.0 => (b.min(src.duration) - a).max(0.0),
        Some([a, b]) => (b - a).max(0.0),
        None => src.duration,
    }
}

/// ไบต์ของเสียงกับซับที่รู้ก่อนลงมือ · เสียงที่แปลงคิดจากบิตเรตที่ตั้ง ไม่รู้ถือว่าเท่าเสียงดิบครึ่งหนึ่ง
pub fn known_bytes(src: &SourceInfo, t: &Tracks, cut: Option<[f64; 2]>) -> u64 {
    let secs = out_secs(src, cut);
    let rate: f64 = t
        .audio
        .iter()
        .map(|a| match &a.convert {
            None => a.src.bitrate.map_or(192_000.0, |b| b as f64),
            Some(spec) => {
                let set = spec.p.get("bitrate").and_then(|v| {
                    v.as_f64()
                        .or_else(|| v.as_str().and_then(|s| s.parse().ok()))
                });
                let ch = f64::from(spec.channels.unwrap_or(a.src.channels).max(1));
                let hz = f64::from(spec.rate.unwrap_or(a.src.rate));
                match converted_codec(spec, a.src) {
                    "pcm_s16le" => ch * hz * 16.0,
                    "pcm_s24le" => ch * hz * 24.0,
                    "aac" | "opus" | "mp3" | "ac3" | "eac3" => {
                        set.map_or(ch * 96_000.0, |k| k * 1000.0)
                    }
                    _ => ch * hz * f64::from(a.src.bits.unwrap_or(24)) * 0.6,
                }
            }
        })
        .sum();
    // ซับข้อความเล็กจนไม่นับ ซับภาพราว 30 kbps
    let subs = t.subs.iter().filter(|s| !s.src.text).count() as f64 * 30_000.0;
    ((rate + subs) * secs / 8.0) as u64
}

/// ส่วนที่กล่องไฟล์ใช้เอง · TS ห่อทุก 184 ไบต์ด้วยหัว 4 ไบต์ และเติมท้ายเฟรมให้เต็มห่อ
fn box_bytes(container: &str, frames: f64, payload: f64) -> f64 {
    match container {
        "ts" | "m2ts" => payload * 0.04 + frames * 110.0,
        "mxf" => frames * 600.0 + 60_000.0,
        "raw" => 0.0,
        _ => frames * 18.0 + 12_000.0,
    }
}

/// บิตเรตของภาพที่ทำให้ทั้งไฟล์ไม่เกินขนาดที่ตั้ง · other คือไบต์ของเสียง ซับ และของแนบ
pub fn video_kbps(job: &EncodeJob, src: &SourceInfo, other: u64) -> Result<u32, String> {
    let secs = out_secs(src, job.cut);
    if secs <= 0.0 {
        return Err("ไม่รู้ความยาวของไฟล์ จึงคิดบิตเรตจากขนาดไม่ได้".into());
    }
    let limit = job.spec.video.rate.size_mb * 1e6;
    let frames = secs * Pace::of(&job.spec.picture.filters, &src.video).avg.max(1.0);
    let left = limit * AIM - other as f64 - box_bytes(&job.spec.container, frames, limit);
    let kbps = left * 8.0 / secs / 1000.0;
    if kbps < MIN_KBPS {
        let least = (other as f64
            + box_bytes(&job.spec.container, frames, limit)
            + MIN_KBPS * 125.0 * secs)
            / AIM
            / 1e6;
        return Err(format!(
            "ขนาดที่ตั้งเล็กเกินไป เสียงกับซับใช้ไปแล้ว {:.1} MB ต้องไม่ต่ำกว่า {:.0} MB หรือลดบิตเรตเสียง",
            other as f64 / 1e6,
            least.ceil()
        ));
    }
    Ok(kbps.floor() as u32)
}

/// ไบต์จริงของเสียงกับซับที่คัดลอก ใช้เฉพาะโหมดตั้งขนาด · บิตเรตในหัวไฟล์ไม่มีหรือไม่ตรงได้ จึงอ่านผ่านทั้งแทร็กหนึ่งรอบ
pub fn copied_bytes(w: &Work, rest: &Rest) -> Result<u64, ApplyProblem> {
    let bad = |e: String| fail("tool", "คิดขนาดไม่ได้", vec![e, w.untouched.into()]);
    let audio = w.tracks.audio.iter().filter(|a| a.convert.is_none());
    let picks: Vec<u64> = audio
        .map(|a| a.src.stream)
        .chain(w.tracks.subs.iter().map(|s| s.src.stream))
        .collect();
    if w.spec.video.rate.mode != "size" || picks.is_empty() {
        return Ok(0);
    }
    let mut args = super::args::head();
    args.extend(["-i".into(), rest.path.to_string_lossy().to_string()]);
    for stream in &picks {
        args.extend(["-map".into(), format!("0:{}", rest.input(*stream).1)]);
    }
    args.extend(super::args::words("-c copy -f null -"));
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    match proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, &mut |_| {}).map_err(bad)? {
        End::Done(log) => Ok(log
            .lines()
            .find(|l| l.contains("subtitle:") && l.contains("audio:"))
            .map_or(0, |l| streams_total(l))),
        End::Cancelled => Err(w.stopped()),
        End::Failed(why) => Err(bad(why.line())),
    }
}

/// บรรทัดสรุปของ ffmpeg เช่น video:0KiB audio:60KiB subtitle:1KiB other streams:0KiB
pub(super) fn streams_total(line: &str) -> u64 {
    line.split_whitespace()
        .filter_map(|w| {
            let (_, v) = w.split_once(':')?;
            v.strip_suffix("KiB")?.parse::<u64>().ok()
        })
        .map(|k| (k + 1) * 1024)
        .sum()
}

/// บิตเรตรอบถัดไปเมื่อไฟล์เกินขนาดที่ตั้ง · None คือไม่เกิน
pub fn over_by(
    container: &str,
    video: u64,
    frames: u64,
    other: u64,
    limit: u64,
    kbps: u32,
) -> Option<u32> {
    // ภาพพักใน MP4 แต่ปลายทางเป็น TS หัวห่อเพิ่มมาอีก
    let wrap = if matches!(container, "ts" | "m2ts") {
        box_bytes(container, frames as f64, video as f64)
    } else {
        4096.0
    };
    let total = video as f64 + other as f64 + wrap;
    if total <= limit as f64 {
        return None;
    }
    let room = (limit as f64 * AIM - other as f64 - wrap).max(0.0);
    let scale = (room / (video as f64).max(1.0)).min(0.98);
    Some(((f64::from(kbps) * scale) as u32).max(MIN_KBPS as u32))
}

/// บิตเรตของภาพก่อนรู้ขนาดเสียงจริง
pub fn planned_kbps(job: &EncodeJob, src: &SourceInfo, t: &Tracks) -> Result<u32, String> {
    if job.spec.video.rate.mode == "size" {
        video_kbps(job, src, known_bytes(src, t, job.cut))
    } else {
        Ok(job.spec.video.rate.kbps)
    }
}

/// ที่ว่างที่ต้องมีก่อนเริ่ม · มีไฟล์ภาพชั่วคราวกับไฟล์ที่รวมแล้วอยู่พร้อมกัน จึงคิดสองเท่า วิดีโอล้วนไฟล์เดียว
/// expect คือขนาดที่คาดจากการลองจริง มีแล้วไม่ต้องเดา ที่เดาเผื่อไว้มากจนไดรฟ์ที่พอใส่ได้กลับเริ่มไม่ได้
pub fn need_bytes(v: &VideoJob, job: &EncodeJob, t: &Tracks, expect: Option<u64>) -> u64 {
    let copies = if v.container.id == "raw" { 1 } else { 2 };
    let size = expect.unwrap_or_else(|| guess_bytes(v, job, t));
    size.saturating_mul(copies).saturating_add(64 << 20)
}

fn guess_bytes(v: &VideoJob, job: &EncodeJob, t: &Tracks) -> u64 {
    let src = v.src;
    let secs = out_secs(src, job.cut);
    let size = v.picture().size();
    let pixels = f64::from(size.w) * f64::from(size.h) * v.pace().avg.max(1.0) * secs;
    let share = if src.duration > 0.0 {
        (secs / src.duration).min(1.0)
    } else {
        1.0
    };
    let whole = src.size as f64 * share;
    let r = &job.spec.video.rate;
    let deep = f64::from(v.format.bits) / 8.0;
    let video = if v.codec.is_copy() {
        whole
    } else {
        match r.mode.as_str() {
            "size" => r.size_mb * 1e6,
            "bitrate" => f64::from(r.kbps) * 125.0 * secs,
            // ภาพมีเกรนบีบแบบไม่เสียได้ราวครึ่งเดียว
            "lossless" => pixels * 1.5 * deep * 0.55,
            "fixed" => pixels * 0.45,
            // crf เดาไม่ได้ ใช้ราว 0.12 บิตต่อจุด แต่ไม่เกินต้นฉบับมากนัก
            _ => (pixels * 0.12 / 8.0)
                .min(whole * 1.5)
                .max(pixels * 0.02 / 8.0),
        }
    };
    video as u64 + known_bytes(src, t, job.cut)
}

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
pub(super) fn windows(from: f64, secs: f64) -> Vec<[f64; 2]> {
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

struct Tried {
    bytes: f64,
    frames: f64,
    took: f64,
    secs: f64,
}

/// ลองเข้ารหัสหลายช่วงด้วยค่าเดียวกับงานจริง แล้วคูณขยายตามความยาว · ไม่เขียนอะไรข้างหนัง
pub fn estimate(job: &EncodeJob, cx: &Ctx) -> Result<Estimate, ApplyProblem> {
    if let Some(SceneJob::Join(join)) = &job.scene {
        return coded::estimate(job, join, cx);
    }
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
        // ช่วงที่ลองอยู่กลางเรื่อง ซับ เวลา และการเข้าออกจอดำต้องเหมือนตอนแปลงจริง
        let mut part = v.clone();
        setup::ready(&mut part, job, cx, &scratch, Some(*spot))?;
        part.cut = Some(*spot);
        part.clock.lead = (spot[0] - part.clock.origin).max(0.0);
        tried.push(try_spot(
            &part,
            cx,
            &scratch,
            (i, spots.len()),
            *spot,
            kbps,
        )?);
    }
    Ok(sum_up(&tried, &v, v.plan().len(), secs, other))
}

fn try_spot(
    part: &VideoJob,
    cx: &Ctx,
    scratch: &Scratch,
    (i, n): (usize, usize),
    spot: [f64; 2],
    kbps: u32,
) -> Result<Tried, ApplyProblem> {
    let tool = |e: String| fail("tool", "ลองเข้ารหัสไม่สำเร็จ", vec![e]);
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
                bytes: 0,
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
    let per_sec = total(|t| t.bytes) / total(|t| t.secs).max(0.01);
    let rates: Vec<f64> = tried.iter().map(|t| t.bytes / t.secs.max(0.01)).collect();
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
#[path = "size_tests.rs"]
mod tests;
