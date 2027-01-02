//! ขั้นเข้ารหัสภาพของงานหนึ่งงาน ทุกรอบที่ต้องทำ ลดบิตเรตเมื่อเกินขนาด และทำใหม่เมื่อเฟรมหาย (BUGS ข้อ 1068 1074)
//! แยกจาก run.rs ที่เรียงลำดับทั้งงาน · ใช้ ffmpeg หรือตัวต้นฉบับ order.rs เป็นคนแยก ที่นี่ไม่ต้องรู้
use crate::app::finish::Trouble;
use crate::vencode::choice::RateMode;
use std::path::{Path, PathBuf};

use super::args::{Pass, VideoJob};
use super::proc::{End, Log, Progress};
use super::run::Work;
use super::spec::EncodeJob;
use super::timing::Timing;
use super::{card_turn, count, encoder_name, segment, size};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::text::{count_text, fps_text, size_of};

/// ภาพที่เข้ารหัสเสร็จ ยังไม่ได้รวมกับเสียงและซับ
pub struct Picture {
    pub path: PathBuf,
    pub frames: u64,
    pub secs: f64,
    /// มีเฟรมซ้ำหรือถูกตัดเพื่อให้เฟรมเรตคงที่
    pub reframed: bool,
    pub encoder: String,
    pub damaged: bool,
    /// แรมสูงสุดของตัวเข้ารหัส ไบต์ · แบ่งท่อนแล้วคือท่อนที่ใช้มากสุด · ศูนย์คือไม่รู้
    pub ram: u64,
}

/// เฟรมหายเพราะเฟรมเรตไม่คงที่จริง ทำใหม่แบบคงเวลาเดิม · สุ่มดูแปดจุดก่อนเริ่มไม่ได้เห็นทั้งเรื่อง
pub fn encode(
    w: &Work,
    job: &EncodeJob,
    other: u64,
    commands: &mut Vec<String>,
) -> Result<Picture, ApplyProblem> {
    if let Some(p) = segment::encode(w, job, commands)? {
        return Ok(p);
    }
    if let Some(p) = picture(w, w.video, job, other, commands)? {
        return Ok(p);
    }
    let v = &w.src.video;
    let peak = match count::peak(w.cx, Path::new(&w.src.path)) {
        Err(count::Miss::Stopped) => return Err(w.stopped()),
        seen => seen.ok().flatten(),
    };
    let peak = peak.unwrap_or(v.peak_fps.max(v.avg_fps));
    let timing = w.video.uneven(peak);
    w.note(match timing {
        Timing::Constant(rate) => format!(
            "ต้นฉบับเฟรมเรตไม่คงที่ตลอดเรื่อง เข้ารหัสใหม่เป็น {} เฟรมต่อวินาทีเท่ากันทั้งเรื่อง",
            fps_text(rate.fps())
        ),
        _ => "ต้นฉบับเฟรมเรตไม่คงที่ตลอดเรื่อง เข้ารหัสใหม่แบบคงเวลาเดิมของทุกเฟรม".into(),
    });
    w.meter.again(w.meter.rounds);
    let again = VideoJob {
        timing,
        ..w.video.clone()
    };
    picture(w, &again, job, other, commands)?.ok_or_else(|| {
        fail(
            Trouble::Tool,
            "เข้ารหัสภาพไม่สำเร็จ",
            vec!["เฟรมหายระหว่างเข้ารหัส".into(), w.untouched.into()],
        )
    })
}

/// เข้ารหัสภาพทุกรอบ · โหมดตั้งขนาดถ้าเกินจะลดบิตเรตแล้วทำรอบสุดท้ายใหม่ · None คือเฟรมหายเพราะเฟรมเรตไม่คงที่
fn picture(
    w: &Work,
    v: &VideoJob,
    job: &EncodeJob,
    other: u64,
    commands: &mut Vec<String>,
) -> Result<Option<Picture>, ApplyProblem> {
    let bad = |e: String| {
        fail(
            Trouble::Tool,
            "เข้ารหัสภาพไม่สำเร็จ",
            vec![e, w.untouched.into()],
        )
    };
    let sized = w.spec.video.rate.mode == RateMode::Size;
    let mut kbps = if sized {
        size::video_kbps(job, w.src, other).map_err(bad)?
    } else {
        w.spec.video.rate.kbps
    };
    let mut todo = v.plan();
    if todo.len() > 1 {
        w.scratch.expect_stats().map_err(bad)?;
    }
    let ext = v.stage_box().0;
    for attempt in 0..4 {
        let out = w
            .scratch
            .file(&format!("partial-video{attempt}.{ext}"))
            .map_err(bad)?;
        let (p, log) = rounds(w, v, &todo, kbps, &out, commands)?;
        if v.timing == Timing::Grid && p.dropped > 0 {
            let _ = std::fs::remove_file(&out);
            return Ok(None);
        }
        let bytes = size_of(&out);
        let limit = (w.spec.video.rate.size_mb * 1e6) as u64;
        let less = size::over_by(w.video.container.id, bytes, p.frame, other, limit, kbps);
        if let Some(less) = less.filter(|_| sized) {
            let _ = std::fs::remove_file(&out);
            kbps = less;
            // สถิติของรอบก่อน ๆ ยังใช้ได้ ทำแค่รอบสุดท้าย
            todo.drain(..todo.len() - 1);
            w.meter.again(1.0);
            continue;
        }
        let damaged = source_notes(w, &log, &p)? && !w.video.codec.is_copy();
        return Ok(Some(Picture {
            damaged,
            encoder: match &w.video.engine {
                Some(engine) => engine.exe.title(),
                None => encoder_name::of(w.video.codec, &log, &out),
            },
            path: out,
            frames: p.frame,
            secs: p.secs,
            reframed: p.repeated + p.dropped > 0,
            ram: if w.video.codec.is_copy() { 0 } else { log.ram },
        }));
    }
    Err(bad(format!(
        "ลดบิตเรตแล้วหลายรอบ ไฟล์ยังเกิน {} MB ควรย่อขนาดภาพ",
        w.spec.video.rate.size_mb
    )))
}

/// ทำทุกรอบที่สั่ง คืนผลของรอบสุดท้าย เว้นแรมซึ่งเป็นของรอบที่ใช้มากสุด
fn rounds(
    w: &Work,
    v: &VideoJob,
    todo: &[Pass],
    kbps: u32,
    out: &Path,
    commands: &mut Vec<String>,
) -> Result<(Progress, Log), ApplyProblem> {
    let mut last = (Progress::default(), Log::default());
    for (i, pass) in todo.iter().enumerate() {
        let most = last.1.ram;
        last = one_pass(w, v, *pass, (i, todo.len()), kbps, (out, commands))?;
        last.1.ram = last.1.ram.max(most);
    }
    Ok(last)
}

fn one_pass(
    w: &Work,
    v: &VideoJob,
    pass: Pass,
    (i, n): (usize, usize),
    kbps: u32,
    (out, commands): (&Path, &mut Vec<String>),
) -> Result<(Progress, Log), ApplyProblem> {
    let bad = |why: Vec<String>| fail(Trouble::Tool, "เข้ารหัสภาพไม่สำเร็จ", why);
    let to = out.to_string_lossy();
    let order = v.order(pass, kbps, &to);
    commands.push(w.scratch.readable(&order.text()));
    let phase = if w.video.codec.is_copy() {
        "กำลังคัดลอกภาพ".to_string()
    } else if n > 1 {
        format!("กำลังเข้ารหัสภาพ รอบ {} จาก {n}", i + 1)
    } else {
        "กำลังเข้ารหัสภาพ".into()
    };
    let weight = w.meter.pass(pass);
    w.meter.show(&phase, weight, 0.0, None, 0);
    let Some(_turn) = card_turn::wait(w.video.codec, w.cx) else {
        return Err(w.stopped());
    };
    let ran = order
        .run(w.cx, w.scratch, &mut |p| {
            if let Some(part) = p.boxing {
                let phase = format!("กำลังห่อไฟล์ภาพ {:.0}%", part * 100.0);
                return w.meter.show(&phase, weight, 1.0, None, p.bytes);
            }
            let part = p.secs / w.secs.max(0.1);
            w.meter.show(&phase, weight, part, Some(p.fps), p.bytes);
        })
        .map_err(|e| bad(vec![e, w.untouched.into()]))?;
    commands.extend(ran.after);
    let p = ran.progress;
    match ran.end {
        End::Cancelled => Err(w.stopped()),
        End::Failed(f) => Err(bad(vec![order.why(f).line(), w.untouched.into()])),
        // จบแบบไม่มีภาพสักเฟรม บอกตามที่ ffmpeg พูด ไม่พูดอะไรเลยจึงเหลือแค่ต้นฉบับ
        End::Clean(log) | End::Flawed(log) if p.frame == 0 && pass.writes_video() => {
            let said = log.errors.into_iter().next();
            let why = said.unwrap_or_else(|| "ถอดภาพจากต้นฉบับไม่ได้เลย".into());
            Err(bad(vec![why, w.untouched.into()]))
        }
        // source_notes บอกว่าต้นฉบับเสียกี่จุด
        End::Clean(log) | End::Flawed(log) => {
            w.meter.finish(weight);
            Ok((p, log))
        }
    }
}

/// ต้นฉบับมีจุดเสียไหม · ขาดไปมากคือไฟล์เสียกลางเรื่อง ไม่ปล่อยให้ได้หนังครึ่งเรื่องแล้วบอกว่าเสร็จ
/// เสียเป็นช่วงสั้น ไม่ทิ้งงานที่ทำมาเป็นชั่วโมง แต่คืน true ให้หน้าจอบอกชัดและไม่ให้ทิ้งต้นฉบับ
fn source_notes(w: &Work, log: &Log, p: &Progress) -> Result<bool, ApplyProblem> {
    let short = w.secs - p.secs;
    if log.error_count > 0 && short > (w.secs * 0.02).max(2.0) {
        return Err(fail(
            Trouble::BadSource,
            "ต้นฉบับเสียกลางเรื่อง",
            vec![
                format!("ถอดภาพได้แค่ {:.0} จาก {:.0} วินาที", p.secs, w.secs),
                w.untouched.into(),
            ],
        ));
    }
    let flaws = log.flaws(w.video.cut.is_some());
    note_flaws(w, flaws);
    if let (Some(n), None, Timing::Grid | Timing::Exact) =
        (w.src.video.frames, w.video.cut, w.video.timing)
        && n > p.frame
        && !w.video.pace().changes()
    {
        let (all, got) = (count_text(n), count_text(p.frame));
        w.note(format!("ต้นฉบับจดไว้ว่ามี {all} เฟรม ถอดได้ {got} เฟรม"));
    }
    Ok(flaws > 0)
}

pub(super) fn note_flaws(w: &Work, flaws: u64) {
    if flaws > 0 {
        w.note(format!("ต้นฉบับมีจุดเสีย {flaws} จุด ภาพตรงนั้นอาจแตก"));
    }
}
