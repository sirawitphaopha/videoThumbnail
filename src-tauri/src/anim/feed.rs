//! อ่านภาพจากม้วนพักทีละเฟรมตามทิศที่เล่น (BUGS ข้อ 1113)
//! เล่นย้อนอ่านทีละท่อนจากท้ายม้วนแล้วส่งกลับหลัง ไม่ใช้ตัวกรอง reverse ของ ffmpeg มันกางทุกเฟรมไว้ในแรม ภาพ 1080p หนึ่งนาทีราว 9 GB
use std::collections::VecDeque;
use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read};
use std::ops::Range;
use std::path::Path;
use std::process::{Child, Stdio};
use std::thread::JoinHandle;

use super::roll::{Roll, os, raw_bytes};
use super::sizing::Size;
use super::spec::Play;
use crate::app::tools::{explain_fail, tool_command, tool_lines};
use crate::vencode::args::words;
use crate::vencode::timing::Rational;

/// ภาพที่เก็บไว้ในแรมพร้อมกันตอนเล่นย้อน
const HOLD: u64 = 256 << 20;
/// บรรทัดท้ายสุดที่เครื่องมือพิมพ์ เก็บเท่านี้
const TAIL: usize = 60;

/// ภาพจากม้วนถูกแปลงเป็นแบบที่เครื่องมือปลายทางรับ
#[derive(Clone, Debug, PartialEq)]
pub struct Lens {
    pub size: Size,
    /// รูปแบบภาพดิบของ ffmpeg
    pub pix: &'static str,
    /// ตารางสีของภาพที่ส่งออก ไม่มีคือ RGB
    pub matrix: Option<&'static str>,
}

impl Lens {
    pub fn bytes(&self) -> usize {
        raw_bytes(self.size, self.pix) as usize
    }

    fn filter(&self) -> String {
        let Size { w, h } = self.size;
        let out = self.matrix.map_or(String::new(), |m| {
            format!(":out_color_matrix={m}:out_range=tv")
        });
        format!(
            "scale={w}:{h}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709:in_range=tv{out},format={}",
            self.pix
        )
    }
}

/// หยุดส่งภาพเพราะอะไร
#[derive(Debug, PartialEq)]
pub enum Cut {
    /// อ่านม้วนไม่ได้
    Roll(String),
    /// ปลายทางไม่รับแล้ว
    Sink,
}

/// ช่วงของม้วนที่อ่าน เดินหน้าหรือถอยหลัง
type Leg = (Range<u64>, bool);

fn legs(play: Play, frames: u64) -> Vec<Leg> {
    match play {
        Play::Forward => vec![(0..frames, true)],
        Play::Back => vec![(0..frames, false)],
        // ขากลับข้ามเฟรมปลายทั้งสอง
        Play::Bounce if frames > 2 => vec![(0..frames, true), (1..frames - 1, false)],
        Play::Bounce => vec![(0..frames, true)],
    }
}

pub fn feed(
    tools: &Path,
    roll: &Roll,
    lens: &Lens,
    play: Play,
    each: &mut dyn FnMut(&[u8]) -> Result<(), Cut>,
) -> Result<(), Cut> {
    let hold = (HOLD / lens.bytes().max(1) as u64).max(1);
    Reader { tools, roll, lens }.walk(play, hold, each)
}

struct Reader<'a> {
    tools: &'a Path,
    roll: &'a Roll,
    lens: &'a Lens,
}

impl Reader<'_> {
    /// hold คือจำนวนเฟรมที่เก็บในแรมพร้อมกันตอนย้อน
    fn walk(
        &self,
        play: Play,
        hold: u64,
        each: &mut dyn FnMut(&[u8]) -> Result<(), Cut>,
    ) -> Result<(), Cut> {
        for (part, ahead) in legs(play, self.roll.frames) {
            if ahead {
                self.read(part, each)?;
                continue;
            }
            let mut end = part.end;
            while end > part.start {
                let start = end.saturating_sub(hold).max(part.start);
                let mut kept = Vec::with_capacity((end - start) as usize);
                self.read(start..end, &mut |frame| {
                    kept.push(frame.to_vec());
                    Ok(())
                })?;
                while let Some(frame) = kept.pop() {
                    each(&frame)?;
                }
                end = start;
            }
        }
        Ok(())
    }

    fn args(&self, part: &Range<u64>) -> Vec<OsString> {
        let mut args = words("-hide_banner -nostdin -v error");
        if part.start > 0 {
            // กลางระหว่างสองเฟรม เวลาในม้วนปัดเป็นมิลลิวินาที
            let at = (part.start as f64 - 0.5) / self.roll.rate.fps();
            args.extend(["-ss".into(), format!("{at:.6}")]);
        }
        args.extend(["-i".into(), self.roll.file.to_string_lossy().into()]);
        args.extend(["-frames:v".into(), (part.end - part.start).to_string()]);
        args.extend(["-vf".into(), self.lens.filter()]);
        args.extend(words("-fps_mode passthrough -f rawvideo pipe:1"));
        os(args)
    }

    /// อ่านภาพติดกันหนึ่งท่อน ได้ไม่ครบเป็นข้อผิดพลาด
    fn read(
        &self,
        part: Range<u64>,
        each: &mut dyn FnMut(&[u8]) -> Result<(), Cut>,
    ) -> Result<(), Cut> {
        if part.is_empty() {
            return Ok(());
        }
        let mut command = tool_command(self.tools, "ffmpeg", self.args(&part));
        let child = command.stdout(Stdio::piped()).stderr(Stdio::piped());
        let child = child.spawn();
        let mut child = Kin(child.map_err(|e| Cut::Roll(format!("เรียก ffmpeg ไม่ได้ {e}")))?);
        crate::app::winutil::kill_with_app(&child.0);
        let (Some(mut out), Some(err)) = (child.0.stdout.take(), child.0.stderr.take()) else {
            return Err(Cut::Roll("อ่านผลของ ffmpeg ไม่ได้".into()));
        };
        let said = last_words(err);
        let mut frame = vec![0; self.lens.bytes()];
        for _ in part {
            if out.read_exact(&mut frame).is_err() {
                let _ = child.0.kill();
                let status = child.0.wait().ok();
                let why = explain_fail("ffmpeg", &said.join().unwrap_or_default(), status.as_ref());
                return Err(Cut::Roll(format!("อ่านภาพที่พักไว้ไม่ครบ {}", why.line())));
            }
            each(&frame)?;
        }
        Ok(())
    }
}

/// เครื่องมือที่เปิดไว้ เลิกใช้เมื่อไหร่ถูกปิดทุกครั้ง ไม่ว่าจะออกทางไหน
pub struct Kin(pub Child);

impl Drop for Kin {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

/// บรรทัดท้าย ๆ ที่เครื่องมือพิมพ์ · อ่านในเธรดของตัวเอง ท่อเต็มแล้วเครื่องมือค้าง
pub fn last_words(pipe: impl Read + Send + 'static) -> JoinHandle<Vec<String>> {
    std::thread::spawn(move || {
        let mut kept: VecDeque<String> = VecDeque::with_capacity(TAIL);
        for line in BufReader::new(pipe).split(b'\n').map_while(Result::ok) {
            if kept.len() == TAIL {
                kept.pop_front();
            }
            kept.push_back(String::from_utf8_lossy(&line).into_owned());
        }
        tool_lines(&Vec::from(kept).join("\n"))
    })
}

/// หัวของภาพดิบแบบ y4m ที่ gifski รับทางท่อ
pub fn y4m_head(size: Size, rate: Rational) -> String {
    format!(
        "YUV4MPEG2 W{} H{} F{}:{} Ip A1:1 C444 XCOLORRANGE=LIMITED\n",
        size.w, size.h, rate.num, rate.den
    )
}

#[cfg(test)]
#[path = "feed_tests.rs"]
mod tests;
