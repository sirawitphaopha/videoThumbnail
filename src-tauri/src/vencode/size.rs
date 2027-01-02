//! ขนาดไฟล์ คิดบิตเรตจากขนาดที่ตั้ง และคาดขนาดจากการลองเข้ารหัสจริง (BUGS ข้อ 1068 · รายงานข้อ 7.1.5 7.14.5 18.5.5)

use super::args::VideoJob;
use super::filters::Pace;
use super::proc::{self, End};
use super::rest::Rest;
use super::run::Work;
use super::source::{AudioTrack, SourceInfo};
use super::spec::EncodeJob;
use super::tracks::{Tracks, converted_codec};
use crate::app::finish::Trouble;
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::choice::RateMode;

mod estimate;
pub use estimate::{Estimate, estimate, quick_seconds};

/// ภาพต่ำกว่านี้ไม่มีตัวเข้ารหัสไหนให้ภาพที่ดูรู้เรื่อง
const MIN_KBPS: f64 = 24.0;
/// เล็งต่ำกว่าเพดานเล็กน้อย ตัวเข้ารหัสสองรอบคลาดได้ราวหนึ่งในร้อย
const AIM: f64 = 0.985;

/// ซับภาพหนึ่งแทร็ก บิตต่อวินาที · ซับข้อความเล็กจนไม่นับ
const IMAGE_SUBS: f64 = 30_000.0;

/// DTS บนแผ่นใช้บิตเรตนี้แทบทุกแผ่น
const DTS: f64 = 1_509_000.0;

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
            None => copied_rate(a.src),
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
                    _ => squeezed(ch * hz * f64::from(a.src.bits.unwrap_or(24))),
                }
            }
        })
        .sum();
    let subs = t.subs.iter().filter(|s| !s.src.text).count() as f64 * IMAGE_SUBS;
    ((rate + subs) * secs / 8.0) as u64
}

/// ไบต์ของเสียงกับซับทุกแทร็กในต้นฉบับ ไม่ว่าจะเอาไปด้วยไหม
fn source_extras(src: &SourceInfo) -> u64 {
    let sound: f64 = src.audio.iter().map(copied_rate).sum();
    let pictures = src.subs.iter().filter(|s| !s.text).count() as f64;
    ((sound + pictures * IMAGE_SUBS) * src.duration / 8.0) as u64
}

/// เสียงไม่เสียคุณภาพบีบได้ราวหกในสิบของเสียงดิบ
fn squeezed(raw: f64) -> f64 {
    raw * 0.6
}

/// บิตเรตของเสียงที่คัดลอก · ไฟล์ที่ไม่ได้ทำด้วย mkvmerge มักไม่จดของ TrueHD FLAC กับ DTS-HD ไว้ จึงเดาตามชนิด
/// เดิมเดาเท่ากันหมดที่ 192 kbps TrueHD สองชั่วโมงขาดไปกว่า 3 GB (AUDIT encode ข้อ 32)
fn copied_rate(a: &AudioTrack) -> f64 {
    if let Some(told) = a.bitrate {
        return told as f64;
    }
    let ch = f64::from(a.channels.max(1));
    let hz = f64::from(if a.rate > 0 { a.rate } else { 48_000 });
    let raw = ch * hz * f64::from(a.bits.unwrap_or(24));
    match a.codec.as_str() {
        "truehd" | "mlp" | "flac" | "alac" | "wavpack" | "tta" | "ape" => squeezed(raw),
        "dts" if a.profile.contains("MA") => squeezed(raw).max(DTS),
        "dts" => DTS,
        "ac3" | "eac3" if a.channels > 2 => 640_000.0,
        codec if codec.starts_with("pcm") => raw,
        _ => ch * 96_000.0,
    }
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
    let bad = |e: String| fail(Trouble::Tool, "คิดขนาดไม่ได้", vec![e, w.untouched.into()]);
    let audio = w.tracks.audio.iter().filter(|a| a.convert.is_none());
    let picks: Vec<u64> = audio
        .map(|a| a.src.stream)
        .chain(w.tracks.subs.iter().map(|s| s.src.stream))
        .collect();
    if w.spec.video.rate.mode != RateMode::Size || picks.is_empty() {
        return Ok(0);
    }
    let mut args = super::args::head();
    args.extend(["-i".into(), rest.path.to_string_lossy().to_string()]);
    for stream in &picks {
        args.extend(["-map".into(), format!("0:{}", rest.input(*stream).1)]);
    }
    args.extend(super::args::words("-c copy -f null -"));
    match proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &args, &mut |_| {}).map_err(bad)? {
        // ถามแค่ขนาด ขั้นรวมไฟล์อ่านก้อนชุดเดียวกันและบอกจุดเสียเอง
        End::Clean(log) | End::Flawed(log) => Ok(log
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
    if job.spec.video.rate.mode == RateMode::Size {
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
        match &r.mode {
            RateMode::Size => r.size_mb * 1e6,
            RateMode::Bitrate => f64::from(r.kbps) * 125.0 * secs,
            // ภาพมีเกรนบีบแบบไม่เสียได้ราวครึ่งเดียว
            RateMode::Lossless => pixels * 1.5 * deep * 0.55,
            RateMode::Fixed => pixels * 0.45,
            // crf เดาไม่ได้ ใช้ราว 0.12 บิตต่อจุด แต่ไม่เกินต้นฉบับมากนัก
            _ => (pixels * 0.12 / 8.0)
                .min(whole * 1.5)
                .max(pixels * 0.02 / 8.0),
        }
    };
    video as u64 + known_bytes(src, t, job.cut)
}

#[cfg(test)]
#[path = "size_tests.rs"]
mod tests;
