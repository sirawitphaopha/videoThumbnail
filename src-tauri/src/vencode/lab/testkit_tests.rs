//! ของใช้ในเทสของห้องลองค่า (แผน encode ชั้น 4.2) · หนังที่ทำเอง มีฉากมืด ฉากเร็ว ฉากไล่สี ให้ตัวเลือกฉากหาเจอ
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use super::home::{Home, Street};
use super::{LabAsk, LabCell, LabScene, LabVary, SceneWhy, run};
use crate::app::finish::ApplyProblem;
use crate::app::testkit::{TempDir, tools};
use crate::compare::score::ScoreKind;
use crate::scene::testkit::ffmpeg;
use crate::vencode::spec::EncodeSpec;
use crate::vencode::{Ctx, Step};

/// ห้องหนึ่งห้องกับที่เก็บของมัน
pub struct Bench {
    dir: TempDir,
    /// ช่องที่ส่งให้หน้าจอตามลำดับ
    pub told: Mutex<Vec<LabCell>>,
    pub steps: Mutex<Vec<Step>>,
}

impl Bench {
    pub fn new() -> Self {
        Self {
            dir: TempDir::new("lab"),
            told: Mutex::default(),
            steps: Mutex::default(),
        }
    }

    pub fn street(&self) -> Street {
        Street {
            films: self.dir.path().join("tmp").join("lab"),
            pictures: self.dir.path().join("previews").join("lab"),
        }
    }

    pub fn work(&self) -> PathBuf {
        let work = self.dir.path().join("tmp");
        std::fs::create_dir_all(&work).unwrap();
        work
    }

    pub fn run(&self, ask: &LabAsk) -> Result<Vec<LabCell>, ApplyProblem> {
        self.run_until(ask, &|| false)
    }

    pub fn run_until(
        &self,
        ask: &LabAsk,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<Vec<LabCell>, ApplyProblem> {
        let home: Home = self.street().open(&ask.id).unwrap();
        let (tools, work) = (tools(), self.work());
        let cx = Ctx {
            tools: &tools,
            work: &work,
            user_encoders: &work,
            priority: "normal",
            expect: None,
            stop,
            emit: &|step| self.steps.lock().unwrap().push(step),
        };
        run::run(ask, &home, &cx, &|cell| {
            self.told.lock().unwrap().push(cell.clone())
        })
    }

    /// ไฟล์กับโฟลเดอร์ทุกอย่างใต้ tmp นอกจากไฟล์ลองที่เสร็จแล้ว
    pub fn leftovers(&self) -> Vec<String> {
        let mut found = vec![];
        for entry in std::fs::read_dir(self.work()).unwrap().flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name != "lab" {
                found.push(name);
            }
        }
        found
    }
}

pub fn scene(from: f64, to: f64) -> LabScene {
    LabScene {
        why: SceneWhy::Saved,
        from,
        to,
        name: String::new(),
        note: String::new(),
    }
}

/// x264 เร็วสุด ลอง crf ตามที่บอก
pub fn ask(id: &str, film: &Path, crfs: &[&str], scores: &[ScoreKind]) -> LabAsk {
    let mut spec = EncodeSpec::default();
    spec.video.encoder = "x264".into();
    spec.video
        .params
        .insert("preset".into(), "ultrafast".into());
    LabAsk {
        id: id.into(),
        path: film.to_string_lossy().into(),
        spec,
        vary: LabVary::Field {
            field: "rate.crf".into(),
            values: crfs.iter().map(ToString::to_string).collect(),
        },
        scenes: vec![scene(0.5, 1.5)],
        scores: scores.to_vec(),
        job: None,
    }
}

/// ภาพหมุนซูม ติดป้ายสีครบ พร้อมเสียงหนึ่งแทร็ก
pub fn film(dir: &Path, name: &str, size: &str, seconds: u32) -> PathBuf {
    let out = dir.join(name);
    let source = format!(
        "mandelbrot=s={size}:r=24:maxiter=200:end_pts=600:end_scale=0.0005,trim=duration={seconds},hue=h=n/3,scroll=h=0.004,setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"
    );
    ffmpeg(
        &format!(
            "-f lavfi -i {source} -f lavfi -i sine=f=440:d={seconds}:r=48000 -map 0:v -map 1:a -c:v libx264 -preset ultrafast -crf 6 -g 24 -c:a ac3"
        ),
        &out,
    );
    out
}

/// หลายฉากต่อกัน ฉากละกี่วินาที · แบบของฉาก มืด เร็ว ไล่สี นิ่ง
pub fn moods(dir: &Path, name: &str, seconds: u32, order: &[&str]) -> PathBuf {
    let out = dir.join(name);
    let mut inputs = vec![];
    for mood in order {
        inputs.push(match *mood {
            "มืด" => format!(
                "testsrc2=s=320x180:r=24:d={seconds},format=yuv420p,lutyuv=y=16+(val-16)*0.2:u=128:v=128,scroll=h=0.0005"
            ),
            "เร็ว" => format!(
                "mandelbrot=s=320x180:r=24:maxiter=200:end_pts=200:end_scale=0.0005,trim=duration={seconds},scroll=h=0.03,format=yuv420p"
            ),
            "ไล่สี" => format!(
                "gradients=s=320x180:r=24:d={seconds}:c0=0x5070a0:c1=0xa0c0f0:x0=0:y0=0:x1=319:y1=179:speed=0.00001,format=yuv420p"
            ),
            _ => format!("testsrc2=s=320x180:r=24:d={seconds},trim=end_frame=1,loop=-1:1,trim=duration={seconds},setpts=N/24/TB,format=yuv420p"),
        });
    }
    let pads: String = (0..order.len())
        .map(|n| format!("[{n}:v]settb=1/24,setsar=1[v{n}];"))
        .collect();
    let all: String = (0..order.len()).map(|n| format!("[v{n}]")).collect();
    let sources: String = inputs.iter().map(|i| format!("-f lavfi -i {i} ")).collect();
    ffmpeg(
        &format!(
            "{sources}-filter_complex {pads}{all}concat=n={}:v=1:a=0[out] -map [out] -r 24 -c:v libx264 -preset ultrafast -crf 8 -g 48",
            order.len()
        ),
        &out,
    );
    out
}
