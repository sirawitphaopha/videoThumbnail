//! งาน encode หนึ่งงาน ตั้งแต่อ่านต้นทางจนได้ไฟล์ที่ตรวจแล้ว (BUGS ข้อ 1068)
//! ลำดับ อ่านและไล่ค่า → แยกเสียงกับซับ (เฉพาะที่ต้องแยก) → แปลงเสียง → เข้ารหัสภาพ → รวมไฟล์ → ตรวจ → ตั้งชื่อจริง
//! ภาพกับการรวมไฟล์แยกขั้นกัน ชั้นหลังเปลี่ยนตัวเข้ารหัสเป็น exe ต้นฉบับหรือแบ่งท่อนได้โดยไม่แตะขั้นอื่น
//! 🔴 ต้นทางอ่านอย่างเดียว · ไม่เขียนทับไฟล์ใด · หยุดหรือล้มตรงไหนก็ไม่เหลือไฟล์ทำค้าง (scratch.rs)
use crate::app::finish::Trouble;
use crate::vencode::choice::RateMode;
use std::cell::{Cell, RefCell};
use std::ops::RangeInclusive;
use std::path::{Path, PathBuf};
use std::time::Instant;

use super::args::VideoJob;
use super::count::Miss;
use super::dynamic::Pulled;
use super::meter::Meter;
use super::mux::{self, Extras, Parts};
use super::proc::Log;
use super::rest::Rest;
use super::scratch::Scratch;
use super::segment::{self, Split};
use super::source::{self, SourceInfo};
use super::spec::{EncodeJob, EncodeResult, EncodeSpec, MadeFile};
use super::tracks::{self, Tracks};
use super::verify::{self, Expected};
use super::{Ctx, dynamic, exe, look, problems, setup, size, sound, split, video_stage, view};
use crate::app::finish::{ApplyProblem, cancelled, fail, free_name};
use crate::app::outfile::{drive_letter, fmt_gb, free_space};
use crate::scene::{SceneJob, coded};
use crate::vencode::text::size_of;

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
    /// แบ่งท่อนได้ มีเฉพาะเรื่องในคิว
    pub split: Option<&'a Split<'a>>,
    pub notes: &'a RefCell<Vec<String>>,
    /// เวลาที่รอบก่อน ๆ ใช้ไปแล้วกับเรื่องที่ทำต่อ วินาที
    pub before: &'a Cell<f64>,
}

impl Work<'_> {
    pub fn note(&self, text: String) {
        self.notes.borrow_mut().push(text);
    }
    /// เครื่องมือจบแบบสำเร็จแต่บ่นไว้ระหว่างทาง · ไฟล์ที่ได้ครบไหมตัวตรวจเป็นคนบอก (proof.rs)
    pub fn note_errors(&self, step: &str, log: &Log) {
        if let Some(first) = log.errors.first() {
            let count = log.error_count;
            self.note(format!("ขั้น{step}มีข้อผิดพลาด {count} จุด จุดแรกคือ {first}"));
        }
    }
    pub fn stopped(&self) -> ApplyProblem {
        cancelled(self.untouched, Some(self.scratch.dir()))
    }
    /// นับเฟรมไม่ได้ · bad คือหัวเรื่องของขั้นที่นับ
    pub fn uncounted(&self, miss: Miss, bad: impl Fn(String) -> ApplyProblem) -> ApplyProblem {
        match miss {
            Miss::Stopped => self.stopped(),
            Miss::Failed(why) => bad(why),
        }
    }
    pub fn readable(&self, tool: &str, args: &[String]) -> String {
        self.scratch.readable(&super::command_text(tool, args))
    }
    /// ภาพไม่ถูกแก้ก่อนเข้ารหัส เทียบทุกจุดกับต้นฉบับได้ · ภาพที่ติดป้ายหมุนถูกหมุนตอนถอด เทียบได้เพราะต้นฉบับถอดแบบเดียวกัน
    pub fn compares_exactly(&self) -> bool {
        !self.video.picture().touched()
    }
}

pub fn encode(job: &EncodeJob, cx: &Ctx) -> Result<EncodeResult, ApplyProblem> {
    encode_as(job, cx, None)
}

/// เรื่องในคิว งานยาวแบ่งเป็นท่อนและทำต่อจากท่อนที่ค้างไว้ได้
pub fn encode_split(
    job: &EncodeJob,
    cx: &Ctx,
    split: &Split,
) -> Result<EncodeResult, ApplyProblem> {
    encode_as(job, cx, Some(split))
}

fn encode_as(
    job: &EncodeJob,
    cx: &Ctx,
    split: Option<&Split>,
) -> Result<EncodeResult, ApplyProblem> {
    // รวมหลายฉากเรียกกลับมาที่นี่ทีละฉาก งานย่อยไม่มีช่อง scene
    if let Some(SceneJob::Join(join)) = &job.scene {
        return coded::encode(job, join, cx);
    }
    let t0 = Instant::now();
    let path = Path::new(&job.src);
    let file = path.file_name().unwrap_or_default().to_string_lossy();
    let untouched = format!("ไฟล์ต้นฉบับ {file} ไม่ถูกแตะ");
    let other = |e: String| fail(Trouble::Other, "เข้ารหัสไม่สำเร็จ", vec![e, untouched.clone()]);
    if !path.is_file() {
        return Err(fail(
            Trouble::Missing,
            "หาไฟล์ไม่เจอ",
            vec!["ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
        ));
    }
    let mut src = source::read(cx.tools, path).map_err(|e| {
        fail(
            Trouble::BadSource,
            "อ่านไฟล์นี้ไม่ได้",
            vec![e, untouched.clone()],
        )
    })?;
    refuse(job, &src, &untouched)?;
    look::settle_field(&mut src, &job.spec.picture.filters, cx);
    let mut video = VideoJob::new(job, &src).map_err(other)?;
    exe::confirm(&video, cx, &untouched)?;
    let tracks = tracks::resolve(job, &src, video.container);
    let (dir, stem) = place(job, &src).map_err(other)?;
    let need = size::need_bytes(&video, job, &tracks, cx.expect);
    check_space(need, &dir, &untouched).map_err(|mut p| {
        p.detail
            .extend(split.and_then(|s| segment::holding(&dir, s.id)));
        p
    })?;
    let scratch = Scratch::new(&dir, &stem, cx.work).map_err(other)?;
    setup::ready(&mut video, job, cx, &scratch, job.cut)?;
    let video = video;
    let (notes, before) = (RefCell::new(vec![]), Cell::new(0.0));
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
        split,
        notes: &notes,
        before: &before,
    };
    let done = stages(&w, job, &mut commands).inspect_err(|why| {
        // ไฟล์ที่ต่อจากท่อนตรวจไม่ผ่าน ครั้งหน้าต้องไม่ใช้ท่อนเดิมโดยไม่ดู
        if let Some(split) = split.filter(|_| why.kind == Trouble::Verify) {
            segment::doubt(&dir, split.id);
        }
    })?;
    let took = |w: &Work| w.before.get() + t0.elapsed().as_secs_f64();
    deliver(&w, job, done, (&dir, &stem), commands, &took)
}

/// ตั้งชื่อไฟล์ที่ตรวจผ่านแล้ว แบ่งไฟล์ถ้าตั้งไว้ และสรุปผล
fn deliver(
    w: &Work,
    job: &EncodeJob,
    done: Made,
    (dir, stem): (&Path, &str),
    mut commands: Vec<String>,
    took: &dyn Fn(&Work) -> f64,
) -> Result<EncodeResult, ApplyProblem> {
    let ext = if w.video.container.id == "raw" {
        w.video.raw().0
    } else {
        w.video.container.ext
    };
    let made = split::deliver(
        w,
        &done.path,
        done.checked.frames,
        (dir, stem, ext),
        &mut commands,
    )?;
    let mut made = made.into_iter().map(|path| MadeFile {
        size: size_of(&path),
        path: path.to_string_lossy().to_string(),
    });
    let first = made.next().unwrap_or_default();
    let rest: Vec<MadeFile> = made.collect();
    let total = first.size + rest.iter().map(|f| f.size).sum::<u64>();
    compare_sizes(w, total, job);
    w.meter.complete();
    Ok(EncodeResult {
        path: first.path,
        size: first.size,
        rest,
        src_size: w.src.size,
        duration: done.checked.duration,
        frames: done.checked.frames,
        damaged: done.damaged,
        ram: done.ram,
        took: took(w),
        commands,
        encoder: done.encoder,
        notes: w.notes.take(),
        found: None,
        proof: done.checked.proof,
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
    Err(fail(Trouble::Settings, "ค่าที่ตั้งใช้ด้วยกันไม่ได้", stop))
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
        // ชื่อต้นทางยาวเกินย่อให้ ชื่อที่ผู้ใช้พิมพ์เองบอกแทนแก้ (BUGS ข้อ 1377)
        "" => crate::cover::rename::fit_stem(&dir, &own, 20),
        n => n.to_string(),
    };
    good_name(&dir, &stem)?;
    Ok((dir, stem))
}

/// ชื่อที่ Windows รับ · ใช้ตัวเช็กเดียวกับหน้าเปลี่ยนชื่อ เทียบกับชื่อที่ไม่มีจริง ชื่อซ้ำไม่นับเป็นข้อผิด เพราะต่อท้าย (2) เอง
pub(super) fn good_name(dir: &Path, stem: &str) -> Result<(), String> {
    let probe = dir.join("partial-none.partial-none");
    let made = crate::cover::rename::check_name(&probe, stem);
    made.map(drop).map_err(|p| {
        let said = [Some(p.title), p.detail];
        said.into_iter().flatten().collect::<Vec<_>>().join(" ")
    })
}

/// ที่ว่างของไดรฟ์ที่โฟลเดอร์นี้อยู่ต้องพอ
pub(super) fn check_space(need: u64, dir: &Path, untouched: &str) -> Result<(), ApplyProblem> {
    let free = free_space(dir);
    if free >= need {
        return Ok(());
    }
    Err(fail(
        Trouble::Space,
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
    ram: u64,
}

fn stages(w: &Work, job: &EncodeJob, commands: &mut Vec<String>) -> Result<Made, ApplyProblem> {
    let rest = Rest::prepare(w, commands)?;
    let sounds = sound::convert_all(w, &rest, commands)?;
    let extras = Extras::gather(w)?;
    let light = dynamic::pull(w)?;
    let other = size::copied_bytes(w, &rest)?
        + sounds.iter().map(|s| s.bytes).sum::<u64>()
        + extras.bytes(w)
        + light.as_ref().map_or(0, Pulled::bytes);
    let picture = video_stage::encode(w, job, other, commands)?;
    let (picture, put) = match &light {
        Some(light) => dynamic::put(w, picture, light)?,
        None => (picture, None),
    };
    let picture = view::pin(w, picture)?;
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
        range: expected_frames(w, picture.damaged),
        lags: lags(w, &sounds),
    };
    let checked = verify::run(w, &path, &want)?;
    if let Some((light, from)) = light.as_ref().zip(put) {
        dynamic::check(w, &path, light, &from)?;
    }
    Ok(Made {
        path,
        checked,
        encoder: picture.encoder,
        ram: picture.ram,
        damaged: picture.damaged || sounds.iter().any(|s| s.damaged),
    })
}

/// ทุกแทร็กเสียงของไฟล์ใหม่เริ่มช้ากว่าที่หัวไฟล์ต้นฉบับบอกกี่วินาที · แทร็กที่คัดลอกคือศูนย์
fn lags(w: &Work, sounds: &[sound::Sound]) -> Vec<f64> {
    let mut made = sounds.iter();
    let audio = w.tracks.audio.iter();
    audio
        .map(|a| a.convert.as_ref().and_then(|_| made.next()))
        .map(|s| s.map_or(0.0, |s| s.lag))
        .collect()
}

/// ช่วงจำนวนเฟรมที่ควรได้เมื่อตัวกรองเปลี่ยนจำนวนเฟรม · ไม่ได้เปลี่ยนได้ None เทียบกับที่ตัวเข้ารหัสรายงานพอ
/// ต้นฉบับเสียเป็นช่วง เฟรมหายได้แต่เกินไม่ได้
fn expected_frames(w: &Work, damaged: bool) -> Option<RangeInclusive<u64>> {
    let (pace, v) = (w.video.pace(), &w.src.video);
    if !pace.changes() || w.video.codec.is_copy() {
        return None;
    }
    let noted = v.frames.filter(|_| w.video.cut.is_none());
    let range = pace.frame_range(v, noted, w.video.clock.secs);
    Some(if damaged { 1..=*range.end() } else { range })
}

/// ตั้งชื่อจริงแบบไม่เขียนทับ สองงานที่เสร็จพร้อมกันได้คนละชื่อ
pub(super) fn settle(from: &Path, dir: &Path, stem: &str, ext: &str) -> Result<PathBuf, String> {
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
    if rate.mode == RateMode::Size && size as f64 > rate.size_mb * 1e6 {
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
