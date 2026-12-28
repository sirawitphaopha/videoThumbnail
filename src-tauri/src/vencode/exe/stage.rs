//! หนึ่งรอบของการเข้ารหัสด้วย exe เตรียมไฟล์ที่ต้องใช้ เดินท่อ แล้วห่อผลเป็นกล่องที่ขั้นถัดไปรับ (BUGS ข้อ 1154)
//! ไฟล์ทุกไฟล์ใช้ชื่อสั้นอังกฤษในโฟลเดอร์ทำงาน ขึ้นต้นด้วย partial · โฟลเดอร์ถูกลบเองเมื่องานจบ หยุด หรือล้ม (scratch.rs) ไฟดับมีตัวกวาดตามชื่อที่จดไว้
use std::ffi::OsString;
use std::path::Path;

use super::super::Ctx;
use super::super::args::{Pass, VideoJob};
use super::super::command_text;
use super::super::proc::{self, End, Log, Progress};
use super::super::scratch::Scratch;
use super::feed::TIMES;
use super::pipe::{self, Pipe};
use super::tongue::STATS;
use super::wrap::{GRID, HALFWAY, Wrap};
use super::{Engine, encode};
use crate::app::outfile::{drive_letter, free_space};
use crate::vencode::text::size_of;

/// ผลของรอบหนึ่ง
pub struct Ran {
    pub end: End,
    pub progress: Progress,
    /// คำสั่งที่รันต่อจากท่อ ให้คนอ่าน
    pub after: Vec<String>,
}

/// รอบที่จะเดิน
pub struct Round<'a> {
    pub job: &'a VideoJob<'a>,
    pub engine: &'a Engine,
    pub pass: Pass,
    /// คำสั่งสองฝั่งที่สร้างแล้ว
    pub feed: Vec<String>,
    pub encode: Vec<String>,
    /// ไฟล์ภาพที่ขั้นถัดไปรอ
    pub out: &'a Path,
}

/// ชื่อไฟล์ดิบที่คู่กับไฟล์ภาพ
pub fn raw_name(e: &Engine, out: &str) -> String {
    let stem = Path::new(out).file_stem().unwrap_or_default();
    format!("{}.{}", stem.to_string_lossy(), e.tongue.ext)
}

/// ที่ว่างต่ำกว่านี้ถือว่าไดรฟ์เต็ม · ตัวเข้ารหัสบางตัวเขียนไม่ลงแล้วไม่บอก จบเหมือนสำเร็จทั้งที่ไฟล์ขาด
const FULL: u64 = 8 << 20;

impl Round<'_> {
    pub fn run(
        &self,
        cx: &Ctx,
        scratch: &Scratch,
        on: &mut dyn FnMut(&Progress),
    ) -> Result<Ran, String> {
        self.prepare(scratch)?;
        let cwd = scratch.cwd();
        let raw = raw_name(self.engine, &self.out.to_string_lossy());
        let pipe = Pipe {
            exe: &self.engine.exe,
            feed: &self.feed,
            encode: &self.encode,
        };
        let written = cwd.join(&raw);
        let size = || size_of(&written);
        let (end, mut progress) = pipe::run(cx, cwd, &pipe, &mut |p| {
            // ffmpeg นับไบต์ที่ส่งเข้าท่อ ซึ่งเป็นภาพดิบ
            on(&Progress {
                bytes: size(),
                ..p.clone()
            });
        })?;
        progress.bytes = size();
        if !matches!(end, End::Cancelled) && free_space(cwd) < FULL {
            return Err(full(cwd));
        }
        // จุดเสียของต้นฉบับอยู่ใน log ไปถึงคนเรียกพร้อมผล
        let log = match end {
            End::Clean(log) | End::Flawed(log) => log,
            End::Failed(_) | End::Cancelled => {
                return Ok(Ran {
                    end,
                    progress,
                    after: vec![],
                });
            }
        };
        if !self.pass.writes_video() || progress.frame == 0 {
            return Ok(Ran {
                end: End::finished(log),
                progress,
                after: vec![],
            });
        }
        self.wrap(cx, scratch, &raw, (log, progress), on)
    }

    /// ไฟล์ที่ท่อจะอ่านกับเขียน · ทำรอบเดิมซ้ำได้ ไฟล์เก่าต้องไม่อยู่ เพราะ ffmpeg ไม่เขียนทับ
    fn prepare(&self, scratch: &Scratch) -> Result<(), String> {
        if scratch.dir() != scratch.cwd() {
            return Err(
                "ที่อยู่ของโฟลเดอร์เก็บไฟล์ยาวเกินกว่าที่ตัวเข้ารหัสต้นฉบับเปิดได้ เลือกโฟลเดอร์ที่สั้นกว่า หรือใช้ตัวที่แนบ"
                    .into(),
            );
        }
        // ดูอีกครั้งก่อนรันจริง ไฟล์ถูกแทนระหว่างทำหลายรอบได้
        if let Some(why) = self.engine.exe.trouble() {
            return Err(why);
        }
        let raw = raw_name(self.engine, &self.out.to_string_lossy());
        for name in [TIMES, GRID, HALFWAY, encode::KEY_FILE, raw.as_str()] {
            let _ = std::fs::remove_file(scratch.side(name)?);
        }
        if matches!(self.pass, Pass::Of(_)) {
            scratch.side(STATS)?;
            if !self.engine.tongue.stats_more.is_empty() {
                scratch.side(self.engine.tongue.stats_more)?;
            }
        }
        let keys = self.job.key_frames().unwrap_or_default();
        if keys.is_empty() {
            return Ok(());
        }
        std::fs::write(
            scratch.cwd().join(encode::KEY_FILE),
            encode::key_file(&keys),
        )
        .map_err(|e| format!("เขียนไฟล์บอกเฟรมหลักไม่ได้ {e}"))
    }

    fn wrap(
        &self,
        cx: &Ctx,
        scratch: &Scratch,
        raw: &str,
        (log, mut progress): (Log, Progress),
        on: &mut dyn FnMut(&Progress),
    ) -> Result<Ran, String> {
        let cwd = scratch.cwd();
        let wrap = Wrap {
            job: self.job,
            engine: self.engine,
            raw,
            out: self.out,
        };
        let clock = wrap.clock(cwd, progress.frame)?;
        progress.secs = clock.secs(progress.frame);
        let mut after = vec![];
        let steps = wrap.steps(&clock);
        let count = steps.len() as f64;
        for (i, step) in steps.into_iter().enumerate() {
            // ไม่บอกแล้วแถบค้างอยู่ที่เดิมหลายนาทีเหมือนโปรแกรมค้าง (AUDIT encode ข้อ 82)
            let mut tell = |own: f64| {
                let part = (i as f64 + own.clamp(0.0, 1.0)) / count;
                on(&Progress {
                    boxing: Some(part),
                    ..progress.clone()
                });
            };
            tell(0.0);
            let mut copied = Progress::default();
            let mut heard = |line: &str| {
                if let Some(pct) = line.strip_prefix("#GUI#progress ") {
                    let pct = pct.trim_end_matches('%').parse::<f64>().unwrap_or(0.0);
                    tell(pct / 100.0);
                } else if copied.read(line) {
                    tell(copied.secs / progress.secs.max(0.1));
                }
            };
            after.push(scratch.readable(&command_text(step.tool, &step.args)));
            let args: Vec<OsString> = step.args.into_iter().map(OsString::from).collect();
            let end = proc::run(cx, cwd, step.tool, &args, &mut heard)?;
            match end {
                // ตัวตรวจถอดไฟล์ใหม่ทุกเฟรม ห่อแล้วเสียจับได้ที่นั่น
                End::Clean(_) | End::Flawed(_) => {}
                End::Failed(_) | End::Cancelled => {
                    return Ok(Ran {
                        end,
                        progress,
                        after,
                    });
                }
            }
            // ไฟล์ที่ใช้แล้วลบทันที ที่ว่างที่เผื่อไว้พอสำหรับสองชุดพร้อมกันเท่านั้น
            let used = if i == 0 { raw } else { HALFWAY };
            let _ = std::fs::remove_file(cwd.join(used));
        }
        Ok(Ran {
            end: End::finished(log),
            progress,
            after,
        })
    }
}

fn full(dir: &Path) -> String {
    format!(
        "ที่ว่างในไดรฟ์ {} หมดระหว่างเข้ารหัส ลบไฟล์ที่ไม่ใช้หรือเปลี่ยนที่เก็บ แล้วลองใหม่",
        drive_letter(dir)
    )
}

#[cfg(test)]
#[path = "stage_tests.rs"]
mod tests;
