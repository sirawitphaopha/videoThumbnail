//! คำสั่งเข้ารหัสภาพหนึ่งรอบ ffmpeg ตัวเดียว หรือ ffmpeg ต่อท่อเข้าตัวต้นฉบับ (BUGS ข้อ 1154)
//! ที่เดียวที่แยกสองทางนี้ ขั้นเข้ารหัสจริง การลองคาดขนาด และคำสั่งบนจอใช้ก้อนเดียวกัน จึงไม่มีทางไหนลืมว่าผู้ใช้เลือกตัวไหนไว้
use std::ffi::OsString;
use std::path::Path;

use super::args::{Pass, VideoJob};
use super::exe::Engine;
use super::exe::stage::{Ran, Round, raw_name};
use super::pieces::{Line, Piece, quoted};
use super::proc::{self, Failure, Progress};
use super::scratch::Scratch;
use super::{Ctx, command_text, side_files, why};
use crate::app::tools::ToolFail;

pub struct Order<'a> {
    job: &'a VideoJob<'a>,
    pass: Pass,
    out: String,
    ffmpeg: Line,
    /// ตัวที่รับภาพจากท่อ ไม่มีคือ ffmpeg เข้ารหัสเอง
    encoder: Option<(&'a Engine, Line)>,
}

/// คำสั่งหนึ่งรอบที่ขึ้นจอ บรรทัดที่คัดลอกไปรันเองได้ กับชิ้นตามช่องซึ่งต่อกันตรง ๆ ได้บรรทัดเดียวกัน
pub struct Shown {
    pub text: String,
    pub pieces: Vec<Piece>,
}

impl VideoJob<'_> {
    /// kbps กับ out ความหมายเดียวกับ args()
    pub fn order(&self, pass: Pass, kbps: u32, out: &str) -> Order<'_> {
        let encoder = self.engine.as_ref().map(|e| {
            let line = self.exe_line(e, pass, kbps, &raw_name(e, out));
            (e, line)
        });
        Order {
            job: self,
            pass,
            out: out.into(),
            ffmpeg: match encoder {
                None => self.line(pass, kbps, out),
                Some(_) => self.feed_line(pass),
            },
            encoder,
        }
    }
}

impl Order<'_> {
    pub fn shown(&self) -> Shown {
        Shown {
            text: self.text(),
            pieces: self.pieces(),
        }
    }

    fn pieces(&self) -> Vec<Piece> {
        let mut all = self.ffmpeg.pieces("ffmpeg");
        if let Some((engine, line)) = &self.encoder {
            all.push(Piece::new(" | ", ""));
            all.extend(line.after(Piece::new(quoted(&engine.exe.path), "exe")));
        }
        all
    }

    /// บรรทัดที่คัดลอกไปรันเองได้
    pub fn text(&self) -> String {
        let mut all = command_text("ffmpeg", &self.ffmpeg.words());
        if let Some((engine, line)) = &self.encoder {
            all += " | ";
            all += &command_text(&quoted(&engine.exe.path), &line.words());
        }
        all
    }

    /// เหตุที่ล้มเป็นประโยค · ตัวต้นฉบับบอกด้วยคำของมันเองแล้ว (exe/pipe.rs) ตัวที่แนบต้องแปลจากข้อความของ ffmpeg
    pub fn why(&self, failure: Failure) -> ToolFail {
        match &self.encoder {
            Some(_) => failure.why,
            None => why::of_failure(self.job.codec, &failure).unwrap_or(failure.why),
        }
    }

    pub(super) fn ffmpeg_args(&self) -> Vec<OsString> {
        let words = self.ffmpeg.words().into_iter();
        words.map(OsString::from).collect()
    }

    /// รันจนจบ on ได้ความคืบหน้า
    pub fn run(
        &self,
        cx: &Ctx,
        scratch: &Scratch,
        on: &mut dyn FnMut(&Progress),
    ) -> Result<Ran, String> {
        // ด่านสุดท้ายก่อนเปิดตัวเข้ารหัส การลองช่วงสั้นไม่ได้ผ่านตัวเช็กก่อนเริ่มทุกทาง
        if let Some(movie) = side_files::movie_in(&self.job.spec.video) {
            return Err(format!("{movie} อยู่ในค่าของตัวเข้ารหัสและอาจถูกเขียนทับ จึงไม่เริ่ม"));
        }
        if let Some((engine, line)) = &self.encoder {
            let round = Round {
                job: self.job,
                engine,
                pass: self.pass,
                feed: self.ffmpeg.words(),
                encode: line.words(),
                out: Path::new(&self.out),
            };
            return round.run(cx, scratch, on);
        }
        let mut progress = Progress::default();
        let end = proc::run(cx, scratch.cwd(), "ffmpeg", &self.ffmpeg_args(), &mut |l| {
            if progress.read(l) {
                on(&progress);
            }
        })?;
        Ok(Ran {
            end,
            progress,
            after: vec![],
        })
    }
}

#[cfg(test)]
#[path = "order_tests.rs"]
mod tests;
