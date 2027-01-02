//! รวมฉากแบบเข้ารหัสใหม่ งานในคิว encode เรียกแทนการแปลงทั้งเรื่อง (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.13.4)
//! เข้ารหัสภาพทีละฉากด้วยระบบ encode เดิม ต่อภาพโดยไม่บีบซ้ำ ใส่เสียงที่ต่อแล้ว แล้วให้ระบบ encode รวมลงกล่องที่เลือกพร้อมตรวจ
//! ไม่ถอดทุกฉากมาพักเป็นไฟล์เดียวก่อน ภาพที่ไม่บีบของฉากรวมสิบนาทีใหญ่ราว 27 GB
use crate::app::finish::Trouble;
use crate::vencode::args::words;
use crate::vencode::choice::SoundMode;
use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use super::super::cut::check::{times, wrong};
use super::super::cut::copy::{Grumbles, attach, ffmpeg, text};
use super::super::cut::film::parts_of;
use super::super::cut::{source_of, told};
use super::super::shots::Miss;
use super::Seam;
use super::even::{self, Take};
use super::paste::{self, Piece};
use super::sound::{self, Voice};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::outfile::{drive_letter, fmt_gb, free_space};
use crate::vencode::args::head;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{EncodeJob, EncodeResult, EncodeSpec, VideoSpec};
use crate::vencode::{Ctx, Step, containers, problems, run};

/// ฉากหนึ่งในไฟล์รวม วินาทีนับจากต้นไฟล์หนัง
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Part {
    pub src: String,
    pub from: f64,
    pub to: f64,
}

/// งานรวมฉากที่ฝากไว้ในคิว encode · ขนาด เฟรมเรต และค่าเข้ารหัสอยู่ใน EncodeJob
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct JoinJob {
    pub parts: Vec<Part>,
    pub joins: Vec<Seam>,
    /// หน้าปกของฉากแรก
    pub cover: Option<String>,
}

/// เข้ารหัสภาพเป็นส่วนเท่านี้ของงาน
const CODING: f64 = 90.0;
const UNTOUCHED: &str = "ไฟล์หนังต้นฉบับไม่ถูกแตะ";

/// ที่ว่างที่ต้องมีก่อนเริ่มต่อ · เสียงที่ตัดแล้วกับไฟล์ที่ต่อ แล้วลบชิ้นทิ้ง แล้วไฟล์ใหม่กับสำเนาของมัน ช่วงหลังใช้มากกว่า (BUGS ข้อ 1526)
fn room_to_join(pictures: u64, sound: u64) -> u64 {
    (pictures + sound) * 2 + (64 << 20)
}

fn bad(why: impl Into<String>) -> ApplyProblem {
    fail(
        Trouble::Tool,
        "รวมฉากไม่สำเร็จ",
        vec![why.into(), UNTOUCHED.into()],
    )
}

fn missed(miss: Miss) -> ApplyProblem {
    match miss {
        Miss::Stopped => cancelled(UNTOUCHED, None),
        miss => bad(told(miss)),
    }
}

/// หนังของทุกฉาก
fn films(join: &JoinJob, cx: &Ctx) -> Result<Vec<Arc<SourceInfo>>, ApplyProblem> {
    let read = |part: &Part| {
        if !Path::new(&part.src).is_file() {
            return Err(fail(
                Trouble::Missing,
                "หาไฟล์หนังไม่เจอ",
                vec![part.src.clone(), "ไดรฟ์อาจถอดออกอยู่ หรือไฟล์ถูกย้ายไปแล้ว".into()],
            ));
        }
        source_of(cx.tools, &part.src).map_err(bad)
    };
    join.parts.iter().map(read).collect()
}

fn takes<'a>(join: &JoinJob, films: &'a [Arc<SourceInfo>]) -> Vec<Take<'a>> {
    let pairs = join.parts.iter().zip(films);
    pairs
        .map(|(part, film)| Take {
            film,
            from: part.from,
            to: part.to,
        })
        .collect()
}

pub fn encode(job: &EncodeJob, join: &JoinJob, cx: &Ctx) -> Result<EncodeResult, ApplyProblem> {
    let started = Instant::now();
    Seam::check(&join.joins, join.parts.len()).map_err(bad)?;
    let films = films(join, cx)?;
    let takes = takes(join, &films);
    let first = takes.first().ok_or_else(|| bad("ไม่มีฉากให้รวม"))?.film;
    refuse(job, first)?;
    let (jobs, mut notes) = even::jobs(job, &takes).map_err(bad)?;
    if job.spec.subs && films.iter().any(|film| !film.subs.is_empty()) {
        notes.push("ไฟล์รวมแบบเข้ารหัสใหม่ไม่มีซับ ซับของแต่ละเรื่องต่อเป็นแทร็กเดียวกันไม่ได้เสมอไป".into());
    }
    // รูปที่เลือกไว้ตอนส่งเข้าคิวอาจถูกลบไปแล้ว (BUGS ข้อ 1534)
    if join
        .cover
        .as_deref()
        .is_some_and(|file| !Path::new(file).is_file())
    {
        notes.push("หารูปหน้าปกที่เลือกไว้ไม่เจอ ไฟล์รวมจึงไม่มีปก".into());
    }
    let dir = PathBuf::from(job.out_dir.trim());
    if !dir.is_absolute() {
        return Err(bad("ยังไม่ได้เลือกโฟลเดอร์เก็บไฟล์"));
    }
    std::fs::create_dir_all(&dir)
        .map_err(|e| bad(format!("เปิดโฟลเดอร์เก็บไฟล์ {} ไม่ได้ {e}", dir.display())))?;
    let scratch = Scratch::new(&dir, &job.name, cx.work).map_err(bad)?;
    let desk = Desk {
        cx,
        scratch: &scratch,
        takes: &takes,
        notes: RefCell::default(),
    };
    let mut made = desk.code_all(jobs)?;
    let pieces = desk.pieces(&made)?;
    let voices = if job.spec.audio.mode == SoundMode::Mute {
        vec![]
    } else {
        sound::voices(&takes, &job.tracks)
    };
    desk.room(&pieces, &voices)?;
    let (joined, sounds) = desk.paste(&pieces, (&voices, &join.joins), join, job)?;
    // ต่อและตรวจผ่านแล้ว ชิ้นพวกนี้โปรแกรมทำเอง เหลือไว้ก็กินที่ตอนลงกล่อง
    for piece in pieces.iter().chain(&sounds) {
        let _ = std::fs::remove_file(&piece.file);
    }
    let mut end = desk.finish(job, &joined)?;
    let frames: u64 = made.iter().map(|m| m.frames).sum();
    if end.frames != frames {
        // ไฟล์นี้เพิ่งทำเองและยังไม่มีใครรู้จัก
        let _ = std::fs::remove_file(&end.path);
        return Err(bad(format!(
            "ไฟล์รวมมี {} เฟรม ต้องมี {frames} เฟรม",
            end.frames
        )));
    }
    for one in &mut made {
        notes.append(&mut one.notes);
    }
    notes.append(&mut end.notes);
    let mut sound = desk.notes.take();
    let hurt = !sound.is_empty();
    notes.append(&mut sound);
    let mut seen = std::collections::HashSet::new();
    notes.retain(|note| seen.insert(note.clone()));
    // เสียงที่ถอดแล้วแปลงใหม่ จุดเสียหายไปจากไฟล์ ดูจากไฟล์ใหม่อย่างเดียวไม่มีทางรู้
    let damaged = made.iter().any(|m| m.damaged) || hurt;
    let mut commands: Vec<String> = made.iter().flat_map(|m| m.commands.clone()).collect();
    commands.append(&mut end.commands);
    Ok(EncodeResult {
        src_size: first.size,
        damaged,
        ram: made.iter().map(|m| m.ram).max().unwrap_or(0),
        took: started.elapsed().as_secs_f64(),
        encoder: made.first().map(|m| m.encoder.clone()).unwrap_or_default(),
        commands,
        notes,
        // เทียบกับไฟล์กลางทาง ไม่ใช่กับหนังของแต่ละฉาก
        proof: vec![],
        ..end
    })
}

/// ค่าที่ใช้ด้วยกันไม่ได้ รู้ตั้งแต่ก่อนเข้ารหัสฉากแรก · เสียงของไฟล์รวมไม่ใช่ชนิดของหนัง จึงดูแยก
fn refuse(job: &EncodeJob, first: &SourceInfo) -> Result<(), ApplyProblem> {
    let mut quiet = job.clone();
    quiet.spec.audio.mode = SoundMode::Mute;
    let found = problems::problems(&quiet, first).into_iter();
    let mut stop: Vec<String> = found.filter(|p| p.block).map(|p| p.text).collect();
    if job.spec.audio.mode == SoundMode::Copy && plain_sound(&job.spec, 24).is_none() {
        stop.push(
            "กล่องไฟล์ที่เลือกเก็บเสียงแบบไม่เสียคุณภาพไม่ได้ เสียงของไฟล์รวมต้องต่อใหม่ ตั้งให้แปลงเสียงหรือเลือกกล่อง MKV".into(),
        );
    }
    if stop.is_empty() {
        return Ok(());
    }
    stop.push(UNTOUCHED.into());
    Err(fail(Trouble::Settings, "ค่าที่ตั้งใช้ด้วยกันไม่ได้", stop))
}

/// ชนิดเสียงของไฟล์ที่ต่อแล้ว ไม่เสียคุณภาพทั้งสองแบบ · FLAC ก่อนเพราะเล็กกว่า
fn plain_sound(spec: &EncodeSpec, bits: u32) -> Option<&'static str> {
    let container = containers::find(&spec.container)?;
    let pcm = if bits == 16 { "pcm_s16le" } else { "pcm_s24le" };
    if spec.audio.mode != SoundMode::Copy || container.takes_audio("flac") {
        return Some("flac");
    }
    container.takes_audio(pcm).then_some(pcm)
}

struct Desk<'a> {
    cx: &'a Ctx<'a>,
    scratch: &'a Scratch,
    takes: &'a [Take<'a>],
    /// เรื่องที่ต้องบอกผู้ใช้ซึ่งเจอระหว่างต่อเสียง
    notes: RefCell<Vec<String>>,
}

impl Desk<'_> {
    fn stopped(&self) -> Result<(), ApplyProblem> {
        if (self.cx.stop)() {
            return Err(missed(Miss::Stopped));
        }
        Ok(())
    }

    /// ภาพของทุกฉาก ทีละฉากตามลำดับ
    fn code_all(&self, jobs: Vec<EncodeJob>) -> Result<Vec<EncodeResult>, ApplyProblem> {
        let whole: f64 = self.takes.iter().map(Take::seconds).sum();
        let (mut passed, count) = (0.0, jobs.len());
        let mut made = vec![];
        for (n, (mut job, take)) in jobs.into_iter().zip(self.takes).enumerate() {
            let share = take.seconds() / whole.max(0.001);
            job.name = format!("partial-part{n}");
            job.out_dir = text(self.scratch.dir());
            // ให้ตัวกวาดหลังไฟดับรู้จักชื่อนี้
            self.scratch
                .file(&format!("{}.mkv", job.name))
                .map_err(bad)?;
            let emit = |step: Step| {
                (self.cx.emit)(Step {
                    phase: format!("ฉากที่ {} จาก {count} {}", n + 1, step.phase),
                    pct: (passed + share * step.pct / 100.0) * CODING,
                    eta: None,
                    ..step
                });
            };
            let cx = Ctx {
                emit: &emit,
                expect: None,
                ..*self.cx
            };
            made.push(run::encode(&job, &cx)?);
            passed += share;
        }
        Ok(made)
    }

    /// ความยาวของภาพแต่ละชิ้นวัดจากไฟล์ที่ได้จริง · ค่าหัวต้องเหมือนกัน ไฟล์หนึ่งมีได้ชุดเดียว
    fn pieces(&self, made: &[EncodeResult]) -> Result<Vec<Piece>, ApplyProblem> {
        let tools = self.cx.tools;
        let mut heads = vec![];
        let mut pieces = vec![];
        for one in made {
            let file = PathBuf::from(&one.path);
            let times = times(tools, &file).map_err(missed)?;
            let info = source_of(tools, &one.path).map_err(bad)?;
            let step = 1.0 / info.video.fps.max(1.0);
            heads.push(
                parts_of(tools, &file)
                    .map_err(bad)?
                    .heads
                    .get(&info.video.stream)
                    .cloned(),
            );
            pieces.push(Piece {
                file,
                seconds: times.last().map_or(0.0, |last| last + step),
            });
        }
        if heads.windows(2).any(|pair| pair[0] != pair[1]) {
            return Err(bad(
                "ตัวเข้ารหัสให้ค่าหัวของแต่ละฉากไม่เหมือนกัน จึงต่อเป็นไฟล์เดียวไม่ได้ ลองตัวเข้ารหัสอื่น",
            ));
        }
        Ok(pieces)
    }

    /// ไดรฟ์เต็มกลางทางเสียเวลากว่าบอกตั้งแต่ตอนนี้ · ขนาดจริงของภาพรู้แล้ว เสียงคิดจากความยาว
    fn room(&self, pieces: &[Piece], voices: &[Voice]) -> Result<(), ApplyProblem> {
        let size = |piece: &Piece| std::fs::metadata(&piece.file).map_or(0, |m| m.len());
        let pictures = pieces.iter().map(size).sum();
        let seconds: f64 = pieces.iter().map(|p| p.seconds).sum();
        let sound: u64 = voices.iter().map(Voice::weight).sum();
        let need = room_to_join(pictures, (sound as f64 * seconds) as u64);
        let free = free_space(self.scratch.dir());
        if free >= need {
            return Ok(());
        }
        Err(fail(
            Trouble::Space,
            format!("ที่ว่างในไดรฟ์ {} ไม่พอต่อฉาก", drive_letter(self.scratch.dir())),
            vec![
                format!("ต้องใช้ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
                "ลบของในไดรฟ์นี้ หรือเลือกโฟลเดอร์ในไดรฟ์อื่น แล้วเริ่มงานนี้ใหม่".into(),
                UNTOUCHED.into(),
            ],
        ))
    }

    /// ต่อภาพกับเสียงเป็นไฟล์เดียว ภาพไม่ถูกบีบซ้ำ · คืนไฟล์ที่ต่อกับชิ้นเสียงที่ทำไว้
    fn paste(
        &self,
        pieces: &[Piece],
        (voices, seams): (&[Voice], &[Seam]),
        join: &JoinJob,
        job: &EncodeJob,
    ) -> Result<(PathBuf, Vec<Piece>), ApplyProblem> {
        let at = (self.cx, self.scratch);
        let mut sounds = vec![];
        if !voices.is_empty() {
            for (n, (take, piece)) in self.takes.iter().zip(pieces).enumerate() {
                self.stopped()?;
                self.show("กำลังต่อเสียง", n as f64 / pieces.len() as f64 * 4.0);
                let (file, Grumbles(flaws)) =
                    sound::cut(voices, (n, take, piece.seconds), seams, at).map_err(missed)?;
                if flaws > 0 {
                    self.notes.borrow_mut().push(format!(
                        "เสียงของฉากที่ {} มีจุดเสียตั้งแต่ต้นฉบับ {flaws} จุด ช่วงนั้นอาจเงียบหรือเพี้ยน",
                        n + 1
                    ));
                }
                let seconds = piece.seconds;
                sounds.push(Piece { file, seconds });
            }
        }
        self.show("กำลังต่อฉาก", 4.0);
        let out = self.scratch.file("partial-joined.mkv").map_err(bad)?;
        let mut a = head();
        for (name, list) in [
            ("partial-video.txt", pieces),
            ("partial-sound.txt", &sounds),
        ] {
            if list.is_empty() {
                continue;
            }
            let file = self.scratch.file(name).map_err(bad)?;
            std::fs::write(&file, paste::list(list))
                .map_err(|e| bad(format!("เขียนไฟล์ชั่วคราวไม่ได้ {e}")))?;
            a.extend(words("-f concat -safe 0 -i"));
            a.push(text(&file));
        }
        a.extend(words("-map 0:V"));
        for (n, voice) in voices.iter().enumerate() {
            let codec = plain_sound(&job.spec, voice.bits).unwrap_or("flac");
            a.extend(["-map".into(), format!("1:a:{n}")]);
            a.extend([format!("-c:a:{n}"), codec.into()]);
            let tag = format!("-metadata:s:a:{n}");
            a.extend([tag.clone(), format!("language={}", voice.tag.lang)]);
            a.extend([tag, format!("title={}", voice.tag.title)]);
            let main = if voice.tag.default { "default" } else { "0" };
            a.extend([format!("-disposition:a:{n}"), main.into()]);
        }
        a.extend(words("-map_metadata -1:g -map_chapters -1 -c:v copy"));
        let cover = join.cover.as_deref().map(Path::new);
        if let Some(cover) = cover.filter(|file| file.is_file()) {
            a.extend(attach(cover, "cover.jpg", "image/jpeg", 0));
        }
        a.extend(words("-f matroska"));
        a.push(text(&out));
        let seconds = pieces.iter().map(|p| p.seconds).sum();
        // จุดเสียของเสียงนับไปแล้วทีละฉาก ที่ต่อตรวจทุกรอยต่อในบรรทัดถัดไป
        let Grumbles(_) = ffmpeg(&a, seconds, at, &|_| {}).map_err(missed)?;
        paste::check(self.cx.tools, pieces, &out).map_err(missed)?;
        Ok((out, sounds))
    }

    fn show(&self, phase: &str, more: f64) {
        (self.cx.emit)(Step {
            phase: phase.into(),
            pct: CODING + more,
            ..Step::default()
        });
    }

    /// ลงกล่องที่เลือก แปลงเสียงตามชุด ถอดตรวจทั้งไฟล์ และตั้งชื่อจริง
    fn finish(&self, job: &EncodeJob, joined: &Path) -> Result<EncodeResult, ApplyProblem> {
        self.stopped()?;
        let spec = EncodeSpec {
            container: job.spec.container.clone(),
            audio: job.spec.audio.clone(),
            video: VideoSpec {
                encoder: "copy".into(),
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        };
        let last = EncodeJob {
            src: text(joined),
            out_dir: job.out_dir.clone(),
            name: job.name.clone(),
            spec,
            ..EncodeJob::default()
        };
        let from = CODING + 5.0;
        let emit = |step: Step| {
            (self.cx.emit)(Step {
                pct: from + step.pct / 100.0 * (100.0 - from),
                ..step
            });
        };
        let cx = Ctx {
            emit: &emit,
            expect: None,
            ..*self.cx
        };
        let end = run::encode(&last, &cx)?;
        if end.frames == 0 {
            return Err(missed(wrong("ไฟล์รวมไม่มีภาพ")));
        }
        Ok(end)
    }
}

/// ขนาดที่คาดของไฟล์รวม ลองทีละฉากแล้วบวกกัน ยังไม่รวมเสียง
pub fn estimate(
    job: &EncodeJob,
    join: &JoinJob,
    cx: &Ctx,
) -> Result<crate::vencode::size::Estimate, ApplyProblem> {
    let films = films(join, cx)?;
    let takes = takes(join, &films);
    let (jobs, _) = even::jobs(job, &takes).map_err(bad)?;
    let mut all = crate::vencode::size::Estimate::default();
    let count = jobs.len() as f64;
    for (n, one) in jobs.iter().enumerate() {
        let emit = |step: Step| {
            (cx.emit)(Step {
                pct: (n as f64 * 100.0 + step.pct) / count,
                eta: None,
                ..step
            });
        };
        let cx = Ctx { emit: &emit, ..*cx };
        let got = crate::vencode::size::estimate(one, &cx)?;
        all.bytes += got.bytes;
        all.low += got.low;
        all.high += got.high;
        all.seconds += got.seconds;
        all.fps = if n == 0 {
            got.fps
        } else {
            all.fps.min(got.fps)
        };
    }
    Ok(all)
}

#[cfg(test)]
#[path = "coded_tests.rs"]
mod tests;
