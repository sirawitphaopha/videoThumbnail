//! เดินห้องลองค่าทีละระดับ เข้ารหัสทุกฉาก คาดขนาดทั้งเรื่อง ถอดภาพ แล้ววัดคะแนน (แผน encode ชั้น 4.2)
//! ส่งผลของระดับที่ทำทุกครั้งที่เปลี่ยนสภาพ · ระดับหนึ่งล้มทำระดับถัดไปต่อ · หยุดแล้วระดับที่เสร็จยังเปิดดูได้
//! 🔴 ขนาดทั้งเรื่องใช้ตัวคาดเดิมที่ลองหลายช่วงทั่วเรื่อง ไม่คูณขยายจากฉากที่เลือก ฉากมืดกับฉากเร็วไม่ใช่ตัวแทนของทั้งเรื่อง
use crate::app::finish::Trouble;
use std::path::Path;
use std::time::Instant;

use super::super::args::{VideoJob, known};
use super::super::source::{self, SourceInfo};
use super::super::spec::{EncodeJob, EncodeSpec, Problem};
use super::super::{Ctx, Step, exe, look, problems, side_files, size, tracks};
use super::home::{Home, TrialFile};
use super::trial::{self, Trial};
use super::vary::{Rung, rungs};
use super::{CellState, LabAsk, LabCell, LabScene, LabVary, SceneWhy, WholeSize, stumbled};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::app::outfile::{drive_letter, eta, fmt_gb, free_space};
use crate::compare::score::{Desk, Miss, ROOM, Score, ScoreKind, Spot};
use crate::compare::{CompareFile, CompareSet, CompareShot};
use crate::scene::SceneJob;
use crate::vencode::text::UNTOUCHED;

/// ส่วนของเวลาในหนึ่งระดับ เข้ารหัสฉาก แล้วคาดขนาด ที่เหลือวัดคะแนน
const TRY: f64 = 0.4;
const GUESS: f64 = 0.65;
/// ให้คะแนนไม่เกินกี่เฟรมต่อฉาก
const SCENE_FRAMES: f64 = 32.0;
/// ฉากที่ส่งมายาวเกินนี้ตัดให้ ลองห้าระดับแล้วไม่เสร็จสักที
const LONGEST: f64 = 10.0;

pub type Tell<'a> = &'a dyn Fn(&LabCell);

/// คืนทุกช่องตามลำดับ · Err คือเริ่มไม่ได้หรือถูกสั่งหยุด
pub fn run(ask: &LabAsk, home: &Home, cx: &Ctx, tell: Tell) -> Result<Vec<LabCell>, ApplyProblem> {
    let other = |why: String| fail(Trouble::Other, "ลองค่าไม่ได้", vec![why]);
    let rungs = rungs(&ask.spec, &ask.vary).map_err(other)?;
    let scenes = usable(&ask.scenes);
    if scenes.is_empty() {
        return Err(other("ยังไม่มีฉากให้ลอง".into()));
    }
    if let Some(n) = outside(&scenes, ask.job.as_ref().and_then(|job| job.cut)) {
        return Err(other(format!(
            "ฉากที่ {} อยู่นอกช่วงที่ตัดไว้ ไม่มีในไฟล์ใหม่ เลือกฉากอื่น",
            n + 1
        )));
    }
    let src = source::read(cx.tools, Path::new(&ask.path))
        .map_err(|e| fail(Trouble::BadSource, "อ่านไฟล์นี้ไม่ได้", vec![e, UNTOUCHED.into()]))?;
    let room = Room {
        ask,
        home,
        cx,
        tell,
        src: &src,
        scenes: &scenes,
        desk: Desk::new(
            cx.tools.to_path_buf(),
            home.pictures().to_path_buf(),
            home.pictures().join("compares.json"),
            ROOM,
        ),
        started: Instant::now(),
        levels: rungs.len(),
    };
    room.refuse(&rungs)?;
    let mut cells = vec![];
    for (n, rung) in rungs.iter().enumerate() {
        cells.push(room.level(n, rung)?);
    }
    room.say(rungs.len(), 0.0, "เสร็จ".into(), None);
    Ok(cells)
}

/// ฉากที่เวลาใช้ได้
fn usable(scenes: &[LabScene]) -> Vec<LabScene> {
    let fine = |s: &&LabScene| s.from.is_finite() && s.to.is_finite() && s.from < s.to;
    let short = |s: &LabScene| LabScene {
        from: s.from.max(0.0),
        to: s.to.min(s.from + LONGEST),
        ..s.clone()
    };
    scenes.iter().filter(fine).map(short).collect()
}

/// ฉากแรกที่ไม่ได้อยู่ในช่วงที่ตัดไว้ทั้งฉาก · เผื่อเวลาที่ปัดเศษ
fn outside(scenes: &[LabScene], cut: Option<[f64; 2]>) -> Option<usize> {
    const SPARE: f64 = 0.05;
    let [from, to] = cut?;
    let out = |s: &LabScene| s.from < from - SPARE || s.to > to + SPARE;
    scenes.iter().position(out)
}

struct Room<'a> {
    ask: &'a LabAsk,
    home: &'a Home,
    cx: &'a Ctx<'a>,
    tell: Tell<'a>,
    src: &'a SourceInfo,
    scenes: &'a [LabScene],
    /// ถอดภาพนิ่งแบบเดียวกับหน้าเทียบ
    desk: Desk,
    started: Instant,
    levels: usize,
}

impl Room<'_> {
    /// งานของทั้งเรื่องด้วยค่าชุดนี้
    fn job(&self, spec: &EncodeSpec) -> EncodeJob {
        EncodeJob {
            src: self.ask.path.clone(),
            spec: spec.clone(),
            ..self.ask.job.clone().unwrap_or_default()
        }
    }

    /// ค่าที่ใช้ด้วยกันไม่ได้
    fn blocks(&self, spec: &EncodeSpec) -> Vec<Problem> {
        let mut found = problems::problems(&self.job(spec), self.src);
        found.retain(|p| p.block);
        found
    }

    /// เริ่มไม่ได้ตั้งแต่ต้นเพราะอะไร · ข้อที่ทุกระดับเจอเหมือนกันและไม่ได้อยู่ที่ช่องที่ลอง เปลี่ยนค่าที่ลองแล้วก็ไม่หาย
    fn refuse(&self, rungs: &[Rung]) -> Result<(), ApplyProblem> {
        let settings = |mut why: Vec<String>| {
            why.push(UNTOUCHED.into());
            Err(fail(Trouble::Settings, "ค่าที่ตั้งใช้ด้วยกันไม่ได้", why))
        };
        if known(&self.ask.spec).is_ok_and(|(codec, _)| codec.is_copy()) {
            return settings(vec!["คัดลอกภาพมาทั้งดุ้น ไม่มีค่าให้ลอง".into()]);
        }
        let tried = match &self.ask.vary {
            LabVary::Field { field, .. } => field.as_str(),
            LabVary::Exe { .. } => "exe",
        };
        let mut shared: Option<Vec<String>> = None;
        for spec in rungs.iter().filter_map(|rung| rung.spec.as_ref().ok()) {
            let elsewhere = self.blocks(spec).into_iter().filter(|p| {
                let field = p.field.as_str();
                field.strip_prefix("video.").unwrap_or(field) != tried
            });
            let mut texts: Vec<String> = elsewhere.map(|p| p.text).collect();
            if let Some(before) = shared {
                texts.retain(|text| before.contains(text));
            }
            shared = Some(texts);
        }
        match shared {
            Some(shared) if !shared.is_empty() => settings(shared),
            _ => self.check_space(rungs),
        }
    }

    fn check_space(&self, rungs: &[Rung]) -> Result<(), ApplyProblem> {
        let seconds: f64 = self.scenes.iter().map(|s| s.to - s.from).sum();
        let need = |rung: &Rung| -> Option<u64> {
            let mut job = self.job(rung.spec.as_ref().ok()?);
            job.cut = Some([0.0, seconds]);
            let v = VideoJob::new(&job, self.src).ok()?;
            let t = tracks::resolve(&job, self.src, v.container);
            Some(size::need_bytes(&v, &job, &t, None))
        };
        let need: u64 = rungs.iter().filter_map(need).sum();
        let free = free_space(self.cx.work);
        if free >= need {
            return Ok(());
        }
        Err(fail(
            Trouble::Space,
            format!("ที่ว่างในไดรฟ์ {} ไม่พอ", drive_letter(self.cx.work)),
            vec![
                format!("ไฟล์ลองต้องใช้ราว {} มีว่าง {}", fmt_gb(need), fmt_gb(free)),
                UNTOUCHED.into(),
            ],
        ))
    }

    /// บอกความคืบหน้าของทั้งงาน · within ส่วนที่เสร็จของระดับที่ n
    fn say(&self, n: usize, within: f64, phase: String, step: Option<&Step>) {
        let pct = (n as f64 + within.clamp(0.0, 1.0)) / self.levels as f64 * 100.0;
        (self.cx.emit)(Step {
            phase,
            pct,
            eta: eta(self.started, pct),
            fps: step.and_then(|s| s.fps),
            bytes: step.map_or(0, |s| s.bytes),
            ..Step::default()
        });
    }

    fn level(&self, n: usize, rung: &Rung) -> Result<LabCell, ApplyProblem> {
        let mut cell = LabCell {
            value: rung.value.clone(),
            ..LabCell::default()
        };
        (self.tell)(&cell);
        let done = self.fill(n, rung, &mut cell);
        let stopped = match done {
            Ok(()) => {
                cell.state = CellState::Done;
                None
            }
            Err(problem) if problem.kind == Trouble::Cancelled => {
                cell.state = CellState::Stop;
                Some(problem)
            }
            Err(problem) => {
                cell = LabCell {
                    value: cell.value,
                    state: CellState::Fail,
                    why: problem.detail.into_iter().next().unwrap_or(problem.title),
                    ..LabCell::default()
                };
                None
            }
        };
        (self.tell)(&cell);
        stopped.map_or(Ok(cell), Err)
    }

    fn fill(&self, n: usize, rung: &Rung, cell: &mut LabCell) -> Result<(), ApplyProblem> {
        let bad = |why: String| fail(Trouble::Settings, "ลองค่านี้ไม่ได้", vec![why]);
        let spec = rung.spec.as_ref().map_err(|why| bad(why.clone()))?;
        if let Some(problem) = self.blocks(spec).into_iter().next() {
            return Err(bad(problem.text));
        }
        let job = self.job(spec);
        let trials = self.encode(n, rung, &job)?;
        cell.bytes = trials.iter().map(|t| t.bytes).sum();
        let emit = |step: Step| {
            let within = TRY + (GUESS - TRY) * step.pct / 100.0;
            self.say(
                n,
                within,
                format!("กำลังคาดขนาดของ {}", rung.label),
                Some(&step),
            );
        };
        let guess = size::estimate(
            &job,
            &Ctx {
                emit: &emit,
                ..*self.cx
            },
        )?;
        cell.whole = Some(WholeSize {
            bytes: guess.bytes,
            low: guess.low,
            high: guess.high,
        });
        (cell.seconds, cell.fps) = (guess.seconds, guess.fps);
        for (trial, scene) in trials.iter().zip(self.scenes) {
            cell.shots
                .push(self.shot(&trial.film, scene).map_err(stumbled)?);
        }
        (self.tell)(cell);
        let kinds = &self.ask.scores;
        for (i, kind) in kinds.iter().enumerate() {
            let phase = format!("กำลังวัด {} ของ {}", kind.title(), rung.label);
            let on = |part: f64| {
                let within = GUESS + (1.0 - GUESS) * (i as f64 + part) / kinds.len() as f64;
                self.say(n, within, phase.clone(), None);
            };
            cell.scores.push(self.score(*kind, &trials, &on)?);
        }
        Ok(())
    }

    fn encode(&self, n: usize, rung: &Rung, job: &EncodeJob) -> Result<Vec<Trial>, ApplyProblem> {
        let bad = |why: String| fail(Trouble::Tool, "ลองเข้ารหัสไม่สำเร็จ", vec![why]);
        // ไฟล์ลองเป็น MKV เสมอ เก็บได้ทุกชนิดภาพและหน้าเทียบเปิดได้ · บิตเรตของโหมดตั้งขนาดคิดจากทั้งเรื่อง
        let mut trying = side_files::for_trial(job);
        trying.spec.container = "mkv".into();
        trying.scene = trying.scene.filter(|s| !matches!(s, SceneJob::Join(_)));
        let mut src = self.src.clone();
        look::settle_field(&mut src, &job.spec.picture.filters, self.cx);
        let kbps = {
            let v = VideoJob::new(job, &src).map_err(bad)?;
            let t = tracks::resolve(job, &src, v.container);
            size::planned_kbps(job, &src, &t).map_err(bad)?
        };
        let v = VideoJob::new(&trying, &src).map_err(bad)?;
        exe::confirm(&v, self.cx, UNTOUCHED)?;
        let mut trials = vec![];
        for (i, scene) in self.scenes.iter().enumerate() {
            let phase = format!("กำลังลอง {} {}", rung.label, title(scene));
            let start = |part: f64| TRY * (i as f64 + part) / self.scenes.len() as f64;
            self.say(n, start(0.0), phase.clone(), None);
            let film = self.home.film(n, &rung.value, i);
            let on = |part: f64, p: &super::super::proc::Progress| {
                let step = Step {
                    fps: Some(p.fps),
                    bytes: p.bytes,
                    ..Step::default()
                };
                self.say(n, start(part), phase.clone(), Some(&step));
            };
            let trial = trial::encode(&v, &trying, scene, (kbps, &film), self.cx, &on)?;
            self.home.remember(TrialFile {
                path: film,
                src: self.ask.path.clone(),
                from: scene.from,
                label: rung.label.clone(),
            });
            trials.push(trial);
        }
        Ok(trials)
    }

    /// ภาพกลางฉาก ทุกระดับได้เฟรมเดียวกัน
    fn shot(&self, film: &Path, scene: &LabScene) -> Result<CompareShot, Miss> {
        let path = film.to_string_lossy().to_string();
        let own = self.desk.film(&path)?;
        let frames = ((scene.to - scene.from) * own.fps() / 2.0).floor();
        let set = CompareSet {
            base: path.clone(),
            files: vec![CompareFile {
                path: path.clone(),
                ..CompareFile::default()
            }],
            ..CompareSet::default()
        };
        let at = own.first() + frames * own.beat();
        let turn = self.desk.turn();
        self.desk.shot(&set, (at, &path, turn), self.cx.stop)
    }

    /// คะแนนของทุกฉากรวมกัน · วัดไม่ได้ไม่ทำให้ระดับนั้นล้ม
    fn score(
        &self,
        kind: ScoreKind,
        trials: &[Trial],
        on: &dyn Fn(f64),
    ) -> Result<Score, ApplyProblem> {
        let mut spots: Vec<Spot> = vec![];
        let mut notes: Vec<String> = vec![];
        for (i, (trial, scene)) in trials.iter().zip(self.scenes).enumerate() {
            let seconds = scene.to - scene.from;
            let mut heard = |at: f64| {
                let part = (at / seconds).clamp(0.0, 1.0);
                on((i as f64 + part) / trials.len() as f64);
            };
            heard(0.0);
            let film = self
                .desk
                .film(&trial.film.to_string_lossy())
                .map_err(Miss::Broken);
            let found = film.and_then(|film| {
                trial.score(kind, &film, (seconds, SCENE_FRAMES), self.cx, &mut heard)
            });
            match found {
                Ok((found, told)) => {
                    spots.extend(found.into_iter().map(|s| Spot {
                        at: s.at + scene.from,
                        ..s
                    }));
                    for note in told {
                        if !notes.contains(&note) {
                            notes.push(note);
                        }
                    }
                }
                Err(Miss::Stopped) => return Err(cancelled(UNTOUCHED, None)),
                Err(Miss::Broken(why)) => return Ok(Score::refused(kind, why)),
            }
        }
        Ok(Score::of(kind, &spots, notes))
    }
}

/// ชื่อฉากในข้อความความคืบหน้า
fn title(scene: &LabScene) -> String {
    match scene.why {
        SceneWhy::Dark => "ฉากมืด".into(),
        SceneWhy::Fast => "ฉากเคลื่อนไหวเร็ว".into(),
        SceneWhy::Flat => "ฉากไล่สีเรียบ".into(),
        SceneWhy::Saved if scene.name.is_empty() => "ฉากที่จำไว้".into(),
        SceneWhy::Saved => format!("ฉาก {}", scene.name),
    }
}
