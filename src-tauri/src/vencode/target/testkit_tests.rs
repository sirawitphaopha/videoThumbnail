//! ของใช้ในเทสของการหาเลขคุณภาพ หนังที่ทำเองกับการวัดทั้งไฟล์โดยไม่ผ่านตัวหา (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use super::{CrfFound, CrfRound, hunt};
use crate::app::finish::ApplyProblem;
use crate::app::testkit::{TempDir, tools};
use crate::compare::score::{self, Bout, Film, Level, Score, ScoreKind, Side};
use crate::scene::testkit::ffmpeg;
use crate::vencode::size::Estimate;
use crate::vencode::spec::{EncodeJob, ScoreAim};
use crate::vencode::testkit as kit;
use crate::vencode::{Ctx, Step, source};

/// ฉากยากกับง่ายสลับกันทุกสองวินาทีครึ่ง ฉากที่ลองกับทั้งเรื่องจึงไม่ใช่ภาพเดียวกัน
pub fn film(dir: &Path, name: &str, seconds: u32) -> PathBuf {
    let out = dir.join(name);
    let source = format!(
        "mandelbrot=s=320x180:r=24:maxiter=200:end_pts=900:end_scale=0.0005,trim=duration={seconds},hue=h=n/3,noise=alls=8:allf=t:enable='lt(mod(t,5),2.5)',format=yuv420p"
    );
    ffmpeg(
        &format!(
            "-f lavfi -i {source} -f lavfi -i sine=f=440:d={seconds}:r=48000 -map 0:v -map 1:a -c:v libx264 -preset ultrafast -crf 6 -g 24 -c:a ac3"
        ),
        &out,
    );
    out
}

pub struct Bench {
    pub dir: TempDir,
    pub told: Mutex<Vec<Vec<CrfRound>>>,
    pub steps: Mutex<Vec<Step>>,
}

impl Bench {
    pub fn new() -> Self {
        Self {
            dir: TempDir::new("aim"),
            told: Mutex::default(),
            steps: Mutex::default(),
        }
    }

    pub fn hunt(&self, job: &EncodeJob) -> Result<CrfFound, ApplyProblem> {
        self.hunt_until(job, &|| false)
    }

    pub fn hunt_until(
        &self,
        job: &EncodeJob,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<CrfFound, ApplyProblem> {
        let (tools, work) = (tools(), self.dir.path());
        let cx = Ctx {
            tools: &tools,
            work,
            user_encoders: work,
            priority: "normal",
            expect: None,
            stop,
            emit: &|step| self.steps.lock().unwrap().push(step),
        };
        hunt(job, &cx, &|rounds| {
            self.told.lock().unwrap().push(rounds.to_vec())
        })
    }
}

/// งานที่ตั้งคะแนน
pub fn aimed(src: &Path, out: &Path, encoder: &str, kind: ScoreKind, value: f64) -> EncodeJob {
    let mut job = kit::job(src, out, encoder, "mkv");
    job.spec.video.rate.mode = "score".into();
    job.spec.video.rate.score = Some(ScoreAim { kind, value });
    job
}

/// วัดทุกเฟรมของไฟล์ใหม่เทียบกับต้นฉบับ ไม่ผ่านตัวหา
pub fn whole(src: &Path, made: &str, kind: ScoreKind) -> Score {
    let (tools, work) = (tools(), TempDir::new("aim-whole"));
    let open = |path: &Path| Film::new(source::read(&tools, path).unwrap().into());
    let side = |film: &Film| Side::of_film(&tools, film, film.first(), film.duration());
    let (base, film) = (side(&open(src)), side(&open(Path::new(made))));
    let level = Level::new(&base, &film, None).unwrap();
    let cx = Ctx {
        tools: &tools,
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    let bout = Bout {
        base: &base,
        film: &film,
        level: &level,
        every: 1,
        cwd: work.path(),
    };
    let spots = score::measure(kind, &bout, &cx, &mut |_| {}).ok().unwrap();
    Score::of(kind, &spots, vec![])
}

/// crf ที่เครื่องยนต์ปลอมของคิวหาได้ทุกเรื่อง
pub const FOUND: f64 = 19.6;

/// ผลของการหาที่แต่งขึ้น None คือทำคะแนนไม่ได้
pub fn answer(crf: Option<f64>) -> CrfFound {
    let size = Estimate {
        bytes: 700,
        low: 700,
        high: 700,
        ..Estimate::default()
    };
    CrfFound {
        kind: ScoreKind::Vmaf,
        target: 90.0,
        crf,
        got: if crf.is_some() { 90.2 } else { 82.4 },
        mean: 90.2,
        low1: 80.0,
        rounds: vec![],
        scenes: vec![],
        estimate: crf.map(|_| size),
        notes: vec![],
        why: if crf.is_some() {
            ""
        } else {
            "ได้สูงสุด 82.4"
        }
        .into(),
    }
}
