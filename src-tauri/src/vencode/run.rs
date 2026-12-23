//! งาน encode หนึ่งงาน ตั้งแต่อ่านต้นทางจนได้ไฟล์ที่ตรวจแล้ว (BUGS ข้อ 1068)
//! ลำดับ อ่านและไล่ค่า → แยกเสียงกับซับ (เฉพาะที่ต้องแยก) → แปลงเสียง → เข้ารหัสภาพ → รวมไฟล์ → ตรวจ → ตั้งชื่อจริง
//! ภาพกับการรวมไฟล์แยกขั้นกัน ชั้นหลังเปลี่ยนตัวเข้ารหัสเป็น exe ต้นฉบับหรือแบ่งท่อนได้โดยไม่แตะขั้นอื่น
//! 🔴 ต้นทางอ่านอย่างเดียว · ไม่เขียนทับไฟล์ใด · หยุดหรือล้มตรงไหนก็ไม่เหลือไฟล์ทำค้าง (scratch.rs)
use std::cell::RefCell;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Instant;

use super::args::{Pass, VideoJob};
use super::meter::Meter;
use super::mux::{self, Extras, Parts};
use super::proc::{self, End, Log, Progress};
use super::rest::Rest;
use super::scratch::Scratch;
use super::source::{self, SourceInfo};
use super::spec::{EncodeJob, EncodeResult, EncodeSpec};
use super::timing::{self, Timing};
use super::tracks::{self, Tracks};
use super::verify::{self, Expected};
use super::{Ctx, encoder_name, filters, problems, size, sound, why};
use crate::app::finish::{ApplyProblem, cancelled, fail, free_name};
use crate::app::outfile::{drive_letter, fmt_gb, free_space};

/// ของที่ทุกขั้นใช้ร่วมกัน
pub struct Work<'a> {
    pub cx: &'a Ctx<'a>,
    pub src: &'a SourceInfo,
    pub spec: &'a EncodeSpec,
    pub video: &'a VideoJob<'a>,
    pub tracks: &'a Tracks<'a>,
    pub scratch: &'a Scratch,
    pub meter: &'a Meter<'a>,
    /// ความยาวของไฟล์ใหม่ วินาที
    pub secs: f64,
    pub untouched: &'a str,
    pub notes: &'a RefCell<Vec<String>>,
}

impl Work<'_> {
    pub fn note(&self, text: String) {
        self.notes.borrow_mut().push(text);
    }
    pub fn stopped(&self) -> ApplyProblem {
        cancelled(self.untouched, Some(self.scratch.dir()))
    }
    pub fn readable(&self, tool: &str, args: &[String]) -> String {
        self.scratch.readable(&super::command_text(tool, args))
    }
    /// ภาพไม่ถูกแก้ก่อนเข้ารหัส เทียบทุกจุดกับต้นฉบับได้ · ภาพที่ติดป้ายหมุนถูกหมุนตอนถอด เทียบได้เพราะต้นฉบับถอดแบบเดียวกัน
    pub fn compares_exactly(&self) -> bool {
        !filters::makes_sdr(&self.spec.video, &self.src.video)
            && !filters::reshapes(&self.spec.picture, &self.src.video, &self.video.format)
    }
}

pub fn encode(job: &EncodeJob, cx: &Ctx) -> Result<EncodeResult, ApplyProblem> {
    let t0 = Instant::now();
    let path = Path::new(&job.src);
    let file = path.file_name().unwrap_or_default().to_string_lossy();
    let untouched = format!("ไฟล์ต้นฉบับ {file} ไม่ถูกแตะ");
    let other = |e: String| fail("other", "เข้ารหัสไม่สำเร็จ", vec![e, untouched.clone()]);
    if !path.is_file() {
        return Err(fail(
            "missing",
            "หาไฟล์ไม่เจอ",
            vec!["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
        ));
    }
    let src = source::read(cx.tools, path)
        .map_err(|e| fail("badsource", "อ่านไฟล์นี้ไม่ได้", vec![e, untouched.clone()]))?;
    refuse(job, &src, &untouched)?;
    let video = VideoJob::new(job, &src).map_err(other)?;
    let tracks = tracks::resolve(job, &src, video.container);
    let (dir, stem) = place(job, &src).map_err(other)?;
    let need = size::need_bytes(&video, job, &tracks, cx.expect);
    check_space(need, &dir, &untouched)?;
    let scratch = Scratch::new(&dir, &stem, cx.work).map_err(other)?;
    let notes = RefCell::new(vec![]);
    let meter = Meter::new(cx.emit, &video, &tracks);
    let mut commands = vec![];

    let w = Work {
        cx,
        src: &src,
        spec: &job.spec,
        video: &video,
        tracks: &tracks,
        scratch: &scratch,
        meter: &meter,
        secs: size::out_secs(&src, job.cut),
        untouched: &untouched,
        notes: &notes,
    };
    let done = stages(&w, job, &mut commands)?;
    let ext = if video.container.id == "raw" {
        video.raw().0
    } else {
        video.container.ext
    };
    let dest = settle(&done.path, &dir, &stem, ext).map_err(other)?;
    let size = std::fs::metadata(&dest).map_or(0, |m| m.len());
    compare_sizes(&w, size, job);
    meter.complete();
    Ok(EncodeResult {
        path: dest.to_string_lossy().to_string(),
        size,
        src_size: src.size,
        duration: done.checked.duration,
        frames: done.checked.frames,
        damaged: done.damaged,
        took: t0.elapsed().as_secs_f64(),
        commands,
        encoder: done.encoder,
        notes: notes.into_inner(),
    })
}

/// มีค่าที่ใช้ด้วยกันไม่ได้ ไม่เริ่ม
fn refuse(job: &EncodeJob, src: &SourceInfo, untouched: &str) -> Result<(), ApplyProblem> {
    let mut stop: Vec<String> = problems::problems(job, src)
        .into_iter()
        .filter(|p| p.block)
        .map(|p| p.text)
        .collect();
    if stop.is_empty() {
        return Ok(());
    }
    stop.push(untouched.into());
    Err(fail("settings", "ค่าที่ตั้งใช้ด้วยกันไม่ได้", stop))
}

/// โฟลเดอร์กับชื่อของไฟล์ใหม่ · ไม่ได้ตั้งชื่อใช้ชื่อต้นทาง
fn place(job: &EncodeJob, src: &SourceInfo) -> Result<(PathBuf, String), String> {
    let dir = PathBuf::from(job.out_dir.trim());
    if !dir.is_absolute() {
        return Err("ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์".into());
    }
    std::fs::create_dir_all(&dir).map_err(|_| format!("เปิดโฟลเดอร์เก็บไฟล์ไม่ได้ {}", dir.display()))?;
    let own = Path::new(&src.name)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let stem = match job.name.trim() {
        "" => own,
        n => n.to_string(),
    };
    // ใช้ตัวเช็กชื่อเดียวกับหน้าเปลี่ยนชื่อ · เทียบกับชื่อที่ไม่มีจริง ชื่อซ้ำไม่นับเป็นข้อผิด เพราะต่อท้าย (2) เอง
    let probe = dir.join("partial-none.partial-none");
    crate::cover::rename::check_name(&probe, &stem).map_err(|p| {
        [Some(p.title), p.detail]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>()
            .join(" ")
    })?;
    Ok((dir, stem))
}

fn check_space(need: u64, dir: &Path, untouched: &str) -> Result<(), ApplyProblem> {
    let free = free_space(dir);
    if free >= need {
        return Ok(());
    }
    Err(fail(
        "space",
        format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(dir)),
        vec![
            format!("ต้องใช้ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
            untouched.into(),
        ],
    ))
}

struct Made {
    path: PathBuf,
    checked: verify::Checked,
    encoder: String,
    damaged: bool,
}

fn stages(w: &Work, job: &EncodeJob, commands: &mut Vec<String>) -> Result<Made, ApplyProblem> {
    let rest = Rest::prepare(w, commands)?;
    let sounds = sound::convert_all(w, &rest, commands)?;
    let extras = Extras::gather(w)?;
    let other = size::copied_bytes(w, &rest)?
        + sounds.iter().map(|s| s.bytes).sum::<u64>()
        + extras.bytes(w);
    let picture = steady_or_exact(w, job, other, commands)?;
    let path = if w.video.container.id == "raw" {
        picture.path
    } else {
        let parts = Parts {
            video: &picture.path,
            rest: &rest,
            sounds: &sounds,
            extras: &extras,
        };
        mux::run(w, &parts, commands)?
    };
    let want = Expected {
        frames: picture.frames,
        video_secs: picture.secs,
        reframed: picture.reframed,
    };
    let checked = verify::run(w, &path, &want)?;
    Ok(Made {
        path,
        checked,
        encoder: picture.encoder,
        damaged: picture.damaged,
    })
}

struct Picture {
    path: PathBuf,
    frames: u64,
    secs: f64,
    /// มีเฟรมซ้ำหรือถูกตัดเพื่อให้เฟรมเรตคงที่
    reframed: bool,
    encoder: String,
    damaged: bool,
}

/// เฟรมหายเพราะเฟรมเรตไม่คงที่จริง ทำใหม่แบบคงเวลาเดิม · สุ่มดูแปดจุดก่อนเริ่มไม่ได้เห็นทั้งเรื่อง
fn steady_or_exact(
    w: &Work,
    job: &EncodeJob,
    other: u64,
    commands: &mut Vec<String>,
) -> Result<Picture, ApplyProblem> {
    if let Some(p) = picture(w, w.video, job, other, commands)? {
        return Ok(p);
    }
    let v = &w.src.video;
    let peak = timing::peak_of(w.cx.tools, Path::new(&w.src.path))
        .ok()
        .flatten()
        .unwrap_or(v.peak_fps.max(v.avg_fps));
    let timing = w.video.uneven(peak);
    w.note(match timing {
        Timing::Constant(rate) => format!(
            "ต้นฉบับเฟรมเรตไม่คงที่ตลอดเรื่อง เข้ารหัสใหม่เป็น {} เฟรมต่อวินาทีเท่ากันทั้งเรื่อง",
            problems::fps_text(rate.fps())
        ),
        _ => "ต้นฉบับเฟรมเรตไม่คงที่ตลอดเรื่อง เข้ารหัสใหม่แบบคงเวลาเดิมของทุกเฟรม".into(),
    });
    w.meter.again(w.meter.rounds);
    let again = VideoJob {
        timing,
        format: w.video.format.clone(),
        ..*w.video
    };
    picture(w, &again, job, other, commands)?.ok_or_else(|| {
        fail(
            "tool",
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
    let bad = |e: String| fail("tool", "เข้ารหัสภาพไม่สำเร็จ", vec![e, w.untouched.into()]);
    let sized = w.spec.video.rate.mode == "size";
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
        let bytes = std::fs::metadata(&out).map_or(0, |m| m.len());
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
            encoder: encoder_name::of(w.video.codec, &log, &out),
            path: out,
            frames: p.frame,
            secs: p.secs,
            reframed: p.repeated + p.dropped > 0,
        }));
    }
    Err(bad(format!(
        "ลดบิตเรตแล้วหลายรอบ ไฟล์ยังเกิน {} MB ควรย่อขนาดภาพ",
        w.spec.video.rate.size_mb
    )))
}

/// ทำทุกรอบที่สั่ง คืนผลของรอบสุดท้าย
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
        last = one_pass(w, v, *pass, (i, todo.len()), kbps, (out, commands))?;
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
    let bad = |why: Vec<String>| fail("tool", "เข้ารหัสภาพไม่สำเร็จ", why);
    let args = v.args(pass, kbps, &out.to_string_lossy());
    commands.push(w.readable("ffmpeg", &args));
    let phase = if w.video.codec.is_copy() {
        "กำลังคัดลอกภาพ".to_string()
    } else if n > 1 {
        format!("กำลังเข้ารหัสภาพ รอบ {} จาก {n}", i + 1)
    } else {
        "กำลังเข้ารหัสภาพ".into()
    };
    let weight = w.meter.pass(pass);
    w.meter.show(&phase, weight, 0.0, None, 0);
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let mut p = Progress::default();
    let end = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, &mut |l| {
        if p.read(l) {
            let part = p.secs / w.secs.max(0.1);
            w.meter.show(&phase, weight, part, Some(p.fps), p.bytes);
        }
    })
    .map_err(|e| bad(vec![e, w.untouched.into()]))?;
    match end {
        End::Cancelled => Err(w.stopped()),
        End::Failed(f) => {
            let own = why::of(w.video.codec, &f.lines).unwrap_or(f.why);
            Err(bad(vec![own.line(), w.untouched.into()]))
        }
        End::Done(_) if p.frame == 0 && pass.writes_video() => Err(bad(vec![
            "ถอดภาพจากต้นฉบับไม่ได้เลย".into(),
            w.untouched.into(),
        ])),
        End::Done(log) => {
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
            "badsource",
            "ต้นฉบับเสียกลางเรื่อง",
            vec![
                format!("ถอดภาพได้แค่ {:.0} จาก {:.0} วินาที", p.secs, w.secs),
                w.untouched.into(),
            ],
        ));
    }
    let damaged = log.error_count > 0;
    if damaged {
        w.note(format!("ต้นฉบับมีจุดเสีย {} จุด ภาพตรงนั้นอาจแตก", log.error_count));
    }
    if let (Some(n), None, Timing::Grid | Timing::Exact) =
        (w.src.video.frames, w.video.cut, w.video.timing)
        && n > p.frame
    {
        let (all, got) = (problems::count_text(n), problems::count_text(p.frame));
        w.note(format!("ต้นฉบับจดไว้ว่ามี {all} เฟรม ถอดได้ {got} เฟรม"));
    }
    Ok(damaged)
}

/// ตั้งชื่อจริงแบบไม่เขียนทับ สองงานที่เสร็จพร้อมกันได้คนละชื่อ
fn settle(from: &Path, dir: &Path, stem: &str, ext: &str) -> Result<PathBuf, String> {
    let name = PathBuf::from(format!("{stem}.{ext}"));
    for _ in 0..20 {
        let to = free_name(dir, &name);
        match crate::cover::rename::move_no_replace(from, &to) {
            Ok(()) => return Ok(to),
            Err(p) if p.kind == "duplicate" => {}
            Err(p) => return Err(format!("ตั้งชื่อไฟล์ใหม่ไม่ได้ {}", p.title)),
        }
    }
    Err("ตั้งชื่อไฟล์ใหม่ไม่ได้ มีไฟล์ชื่อนี้เกิดขึ้นตลอด".into())
}

/// ใหญ่กว่าเดิมไม่ใช่งานพัง แต่ต้องบอก (รายงานข้อ 7.14.3)
fn compare_sizes(w: &Work, size: u64, job: &EncodeJob) {
    let rate = &job.spec.video.rate;
    if rate.mode == "size" && size as f64 > rate.size_mb * 1e6 {
        w.note(format!(
            "ไฟล์ออกมา {:.2} MB เกินที่ตั้งไว้ {} MB",
            size as f64 / 1e6,
            rate.size_mb
        ));
    }
    if job.cut.is_none() && size > w.src.size && w.src.size > 0 {
        let more = (size as f64 / w.src.size as f64 - 1.0) * 100.0;
        w.note(format!("ไฟล์ใหม่ใหญ่กว่าต้นฉบับ {more:.0}%"));
    }
}

#[cfg(test)]
#[path = "run_tests.rs"]
mod tests;
