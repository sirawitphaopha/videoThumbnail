//! ของใช้ในเทสของภาพเคลื่อนไหว (BUGS ข้อ 1113) · หนังที่ภาพเป็นแถบขาวดำแปดแถบบอกเลขเฟรมเป็นเลขฐานสอง
//! อ่านกลับจาก GIF 256 สี หรือ WebP กับ AVIF ที่บีบแรง ก็ยังได้เลขถูก จึงรู้ว่าได้เฟรมไหนจริง
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use super::Miss;
use super::desk::{Ask, Desk, Made, Tried};
use super::plan::Plan;
use super::roll::{Roll, shoot};
use super::spec::{AnimSpec, Kind};
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};
use crate::vencode::source::{self, SourceInfo};
use crate::vencode::{Ctx, Step};

/// ตอนเครื่องกำลังคอมไพล์อยู่ด้วย คลิปสั้นก็รอนานได้
pub const PATIENCE: Duration = Duration::from_secs(400);

pub fn run(tool: &str, args: &[OsString]) -> Vec<u8> {
    let out = run_tool_timeout(&tools(), tool, args, PATIENCE).unwrap();
    assert!(
        tool_succeeded(tool, &out.status),
        "{args:?}\n{}",
        String::from_utf8_lossy(&out.stderr)
    );
    out.stdout
}

/// @ คือที่อยู่ไฟล์ตามลำดับ
pub fn ffmpeg(args: &str, files: &[&Path]) -> Vec<u8> {
    let mut files = files.iter();
    let words = format!("-nostdin -v error -y {args}");
    let args = words.split(' ').map(|word| match word {
        "@" => OsString::from(files.next().unwrap()),
        word => word.into(),
    });
    run("ffmpeg", &args.collect::<Vec<_>>())
}

/// แหล่งภาพที่บอกเลขเฟรม
pub fn numbers(size: &str, rate: &str, secs: f64) -> String {
    format!(
        "nullsrc=s={size}:r={rate}:d={secs},geq=lum=if(mod(floor(N/pow(2\\,floor(X*8/W)))\\,2)\\,235\\,16):cb=128:cr=128"
    )
}

pub const X264: &str = "-c:v libx264 -preset ultrafast -qp 4 -g 24 -bf 2 -pix_fmt yuv420p";

/// หนังสามวินาที 72 เฟรม 24 เฟรมต่อวินาที คีย์เฟรมทุกวินาที
pub fn film(dir: &Path, name: &str) -> PathBuf {
    let out = dir.join(name);
    let source = numbers("320x180", "24", 3.0);
    ffmpeg(&format!("-f lavfi -i {source} {X264} @"), &[&out]);
    out
}

/// เลขเฟรมที่เห็นในทุกเฟรมของไฟล์ · AVIF ดูสายที่สองซึ่งเคลื่อนไหว
pub fn seen(file: &Path) -> Vec<u32> {
    let stream = if file.extension().is_some_and(|e| e == "avif") {
        "0:v:1"
    } else {
        "0:v:0"
    };
    let raw = ffmpeg(
        &format!(
            "-i @ -map {stream} -vf scale=8:1:flags=area,format=gray -fps_mode passthrough -f rawvideo -"
        ),
        &[file],
    );
    let frames = raw.as_chunks::<8>().0;
    let number = |bits: &[u8; 8]| {
        let on = bits.iter().enumerate().filter(|(_, light)| **light > 127);
        on.map(|(i, _)| 1 << i).sum()
    };
    frames.iter().map(number).collect()
}

/// สีเฉลี่ยของเฟรมแรก
pub fn color(file: &Path) -> [f64; 3] {
    let raw = ffmpeg(
        "-i @ -frames:v 1 -vf scale=16:16:flags=area,format=rgb24 -f rawvideo -",
        &[file],
    );
    let dots = raw.as_chunks::<3>().0;
    [0, 1, 2].map(|i| dots.iter().map(|d| f64::from(d[i])).sum::<f64>() / dots.len() as f64)
}

pub fn spec(kind: Kind, from: f64, to: f64) -> AnimSpec {
    AnimSpec {
        kind,
        from,
        to,
        width: 160,
        quality: 60,
        // เร็วสุดของแต่ละชนิด เทสไม่ได้ดูขนาดไฟล์
        effort: 0,
        ..AnimSpec::default()
    }
}

/// โต๊ะทำงานกับโฟลเดอร์ที่ลบเอง
pub struct Room {
    pub dir: TempDir,
    pub desk: Desk,
}

impl Room {
    pub fn new() -> Self {
        Self {
            dir: TempDir::new("anim"),
            desk: Desk::default(),
        }
    }

    pub fn path(&self) -> &Path {
        self.dir.path()
    }

    pub fn work(&self) -> PathBuf {
        let work = self.path().join("พัก");
        std::fs::create_dir_all(&work).unwrap();
        work
    }

    pub fn shelf(&self) -> PathBuf {
        self.path().join("ลอง")
    }

    pub fn out(&self) -> PathBuf {
        self.path().join("ภาพ frames")
    }

    pub fn with<T>(&self, stop: &(dyn Fn() -> bool + Sync), work: impl FnOnce(&Ctx) -> T) -> T {
        let tmp = self.work();
        work(&Ctx {
            tools: &tools(),
            work: &tmp,
            user_encoders: &tmp,
            priority: "normal",
            expect: None,
            stop,
            emit: &|_: Step| {},
        })
    }

    pub fn save(&self, film: &Path, spec: &AnimSpec, name: &str) -> Result<Made, Miss> {
        self.save_with(film, spec, name, &|| false, &|_| {})
    }

    pub fn save_with(
        &self,
        film: &Path,
        spec: &AnimSpec,
        name: &str,
        stop: &(dyn Fn() -> bool + Sync),
        done: &dyn Fn(f64),
    ) -> Result<Made, Miss> {
        let ask = Ask {
            id: "ทำ",
            path: &film.to_string_lossy(),
            spec,
        };
        self.with(stop, |cx| {
            self.desk.save(&ask, (&self.out(), name), cx, done)
        })
    }

    pub fn attempt(&self, film: &Path, spec: &AnimSpec) -> Result<Tried, Miss> {
        let ask = Ask {
            id: "ลอง",
            path: &film.to_string_lossy(),
            spec,
        };
        self.with(&|| false, |cx| {
            self.desk.attempt(&ask, 3.0, &self.shelf(), cx)
        })
    }

    pub fn roll(&self, film: &Path, spec: &AnimSpec) -> Result<Roll, Miss> {
        let plan = Plan::new(spec, info(film))?;
        self.with(&|| false, |cx| shoot(&plan, cx, self.path(), &|_| {}))
    }

    /// ทุกอย่างที่เหลืออยู่ในโฟลเดอร์ ชื่อสั้น เรียงแล้ว
    pub fn listing(&self) -> Vec<String> {
        let mut all = vec![];
        let mut dirs = vec![self.path().to_path_buf()];
        while let Some(dir) = dirs.pop() {
            for entry in std::fs::read_dir(dir).unwrap().flatten() {
                all.push(entry.file_name().to_string_lossy().into_owned());
                if entry.path().is_dir() {
                    dirs.push(entry.path());
                }
            }
        }
        all.sort();
        all
    }

    /// ไม่มีของชั่วคราวเหลือ
    pub fn is_clean(&self) -> bool {
        !self.listing().iter().any(|name| name.contains("partial"))
    }
}

pub fn info(film: &Path) -> Arc<SourceInfo> {
    Arc::new(source::read(&tools(), film).unwrap())
}

/// หนังที่ไม่มีไฟล์จริง
pub fn paper(width: u32, height: u32, fps: f64) -> Arc<SourceInfo> {
    let mut info = SourceInfo {
        path: "D:\\หนัง\\ดาวเหนือ.mkv".into(),
        duration: 7200.0,
        container: "matroska".into(),
        videos: 1,
        ..SourceInfo::default()
    };
    let v = &mut info.video;
    v.codec = "h264".into();
    (v.width, v.height) = (width, height);
    v.sar = "1:1".into();
    v.rate = crate::vencode::timing::Rational::near(fps);
    (v.fps, v.avg_fps, v.peak_fps) = (fps, fps, fps);
    v.pix_fmt = "yuv420p".into();
    v.bits = 8;
    v.chroma = "420".into();
    Arc::new(info)
}
