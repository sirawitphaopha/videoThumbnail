//! ภาพ JPG ของเฟรมตามเวลาที่ขอ ตรงเฟรมทุกชนิดไฟล์ (BUGS ข้อ 1112) · หน้าปกของฉากกับแถบภาพของหน้าฉากใช้ตัวเดียวกัน
//! เวลาที่ขออยู่ใกล้กันถอดรวดเดียว · อ่านไฟล์หนังอย่างเดียว ไม่เขียนอะไรลงดิสก์
//! ไฟล์ .ts กระโดดไปเวลาหนึ่งแล้ว ffmpeg เริ่มถอดที่คีย์เฟรมถัดไป ภาพจึงเลยจุดที่ขอได้หลายวินาทีโดยไม่บอก
//! ตัวนี้ให้เฟรมแรกที่ถอดได้ออกมาด้วยเสมอ เห็นว่าเริ่มเลยจุดที่ขอแล้วถอยไปเริ่มก่อนหน้า · เวลาของทุกภาพเป็นเวลาจริงจากไฟล์ ไม่ใช่เวลาที่ขอ
use std::ffi::OsString;
use std::io::Read;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::time::{Duration, Instant};

use super::head::head_of;
use crate::app::tools::{
    CREATE_NO_WINDOW, explain_fail, tool_command, tool_lines, tool_succeeded, words,
};
use crate::grab::calc::full_filter;
use crate::grab::hdr::{color_of, sdr_pre};
use crate::video::seek::EARLIER;
use crate::video::vidframes::split_jpegs;

/// เวลาในตารางเฟรมตัดเศษเป็นมิลลิวินาที เผื่อครึ่งหนึ่ง แบบเดียวกับ seekOf ของหน้าจอ
pub const HAIR: f64 = 0.0005;
/// ห่างกันไม่เกินนี้ถอดต่อกันไปเร็วกว่ากระโดดใหม่ · วัดบนคอมบ้านกับหนัง 1080p ถอดหนึ่งวินาทีของหนังใช้ 0.2 วินาที
/// กระโดดใหม่ใช้ราวหนึ่งวินาที เพราะต้องเปิด ffmpeg แล้วถอดจากคีย์เฟรมก่อนหน้าทุกครั้ง
const GAP: f64 = 4.0;
/// เฟรมสุดท้ายที่ขอมาถึงภายในเท่านี้ เลยแล้วเลิกถอด
const TAIL: f64 = 1.0;
/// ภาพมากสุดต่อหนึ่งรอบ
const MOST: usize = 64;

/// ภาพหนึ่งภาพ
#[derive(Clone, Debug, PartialEq)]
pub struct Shot {
    /// วินาทีของเฟรมนี้ นับจากต้นไฟล์
    pub at: f64,
    pub jpg: Vec<u8>,
}

/// ไม่ได้ภาพเพราะอะไร
#[derive(Debug, PartialEq)]
pub enum Miss {
    Stopped,
    /// เครื่องแน่นหรือไดรฟ์ช้า ไฟล์ไม่ได้เสีย ลองใหม่ได้
    Slow,
    Broken(String),
}

#[derive(Clone, Copy)]
pub enum Fit {
    /// ด้านยาวไม่เกิน
    Long(u32),
    High(u32),
}

pub struct Camera<'a> {
    pub tools: &'a Path,
    pub film: &'a Path,
    pub fit: Fit,
    /// ของ mjpeg 2 คมสุด 31 เล็กสุด
    pub quality: u8,
    /// มีคนรอดูอยู่ ได้ซีพียูเท่าโปรแกรมอื่น · งานเบื้องหลังต่ำกว่าปกติ
    pub hurry: bool,
    pub stop: &'a dyn Fn() -> bool,
    /// รอบหนึ่งรอได้นานเท่านี้
    pub patience: Duration,
}

/// ภาพของหนึ่งรอบ เรียงตามเวลา
#[derive(Debug, Default)]
pub struct Roll {
    shots: Vec<Shot>,
    /// ก่อนเวลานี้ไม่ได้ถอด ไม่รู้ว่ามีเฟรมอะไร
    begins: f64,
}

impl Roll {
    /// ภาพของเฟรมที่เริ่มตอน at หรือเฟรมแรกหลังจากนั้น · ไม่แน่ใจว่าเป็นเฟรมนั้นไม่ให้
    pub fn at(&self, at: f64) -> Option<&Shot> {
        let mut shots = self.shots.iter();
        shots.find(|shot| at >= self.begins - HAIR && shot.at >= at - HAIR)
    }
}

/// แบ่งเวลาที่ขอเป็นชุดที่ถอดรวดเดียว · คืนเวลาเรียงจากน้อยไปมาก ไม่ซ้ำ
pub fn batches(times: &[f64]) -> Vec<Vec<f64>> {
    let mut times: Vec<f64> = times.iter().copied().filter(|t| t.is_finite()).collect();
    times.sort_by(f64::total_cmp);
    times.dedup();
    let mut out: Vec<Vec<f64>> = vec![];
    for at in times {
        match out.last_mut() {
            Some(batch)
                if batch.len() < MOST && batch.last().is_some_and(|last| at - last <= GAP) =>
            {
                batch.push(at);
            }
            _ => out.push(vec![at]),
        }
    }
    out
}

/// แผ่น DVD กับ .mpg ไม่บอกเวลาของทุกเฟรม เฟรมแรกหลังกระโดดได้เวลาที่ ffmpeg เดา ผิดได้หลายเฟรม ต้องเริ่มก่อนจุดที่ขอเสมอ
fn untimed(film: &Path) -> bool {
    let kind = film.extension().unwrap_or_default();
    ["mpg", "mpeg", "vob"]
        .iter()
        .any(|k| kind.eq_ignore_ascii_case(k))
}

impl Camera<'_> {
    /// ถอดหนึ่งชุดจาก batches
    pub fn take(&self, batch: &[f64]) -> Result<Roll, Miss> {
        let (Some(first), Some(last)) = (batch.first(), batch.last()) else {
            return Ok(Roll::default());
        };
        let zero = head_of(self.tools, self.film, self.patience)?.start;
        let look = self.look();
        let mut taken = Ok(Roll::default());
        for earlier in EARLIER.iter().skip(usize::from(untimed(self.film))) {
            let start = (first - HAIR - earlier).max(0.0);
            // กระโดดไปแล้วไม่เหลือคีย์เฟรมข้างหน้า ffmpeg บอกว่าล้มทั้งที่ไฟล์ไม่เสีย
            let shots = match self.run(&self.args(start, batch, last + TAIL, &look, zero), zero) {
                Err(Miss::Broken(why)) if start > 0.0 => {
                    taken = Err(Miss::Broken(why));
                    continue;
                }
                shots => shots?,
            };
            let begins = if start > 0.0 {
                shots.first().map_or(f64::INFINITY, |shot| shot.at)
            } else {
                0.0
            };
            taken = Ok(Roll { shots, begins });
            if begins <= first + HAIR {
                break;
            }
        }
        taken
    }

    /// แสงของหนัง HDR กับสัดส่วนจุดภาพแก้ก่อนย่อ
    fn look(&self) -> String {
        let size = match self.fit {
            Fit::Long(most) => format!(
                "scale='min({most},iw)':'min({most},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2"
            ),
            Fit::High(most) => format!("scale=-2:{most}"),
        };
        let light = sdr_pre(&color_of(self.tools, self.film));
        format!("{light}{},{size}", full_filter())
    }

    /// ตัวกรองเห็นเวลาจริงในไฟล์ zero คือเวลาที่หน้าจอนับเป็นศูนย์ · -ss นับจาก zero อยู่แล้ว
    fn args(&self, start: f64, batch: &[f64], end: f64, look: &str, zero: f64) -> Vec<OsString> {
        // เฟรมแรกที่ถอดได้ กับเฟรมแรกที่ถึงเวลาที่ขอแต่ละเวลา
        let reached = batch.iter().map(|at| {
            let at = zero + at - HAIR;
            format!("gte(t\\,{at:.6})*not(gte(prev_t\\,{at:.6}))")
        });
        let picks = std::iter::once("isnan(prev_t)".to_string()).chain(reached);
        let pick = picks.collect::<Vec<_>>().join("+");
        let mut args = words("-nostdin -hide_banner -nostats -v info -copyts");
        args.extend(words(&format!("-noaccurate_seek -ss {start:.6} -i")));
        args.push(self.film.into());
        args.extend(words("-map 0:V:0 -vf"));
        let end = zero + end;
        args.push(format!("trim=end={end:.6},select='{pick}',showinfo=checksum=0,{look}").into());
        args.extend(words(&format!(
            "-frames:v {} -fps_mode passthrough -f image2pipe -c:v mjpeg -q:v {} -",
            batch.len() + 1,
            self.quality
        )));
        args
    }

    fn run(&self, args: &[OsString], zero: f64) -> Result<Vec<Shot>, Miss> {
        let (status, out, log) = self.wait(args)?;
        let log = String::from_utf8_lossy(&log);
        let pictures = split_jpegs(&out).into_iter().map(<[u8]>::to_vec);
        let timed = times_of(&log).zip(pictures);
        let shot = |(at, jpg): (Option<f64>, _)| {
            Some(Shot {
                at: at? - zero,
                jpg,
            })
        };
        let shots: Vec<Shot> = timed.filter_map(shot).collect();
        if shots.is_empty() && !tool_succeeded("ffmpeg", &status) {
            let why = explain_fail("ffmpeg", &tool_lines(&log), Some(&status));
            return Err(Miss::Broken(why.line()));
        }
        Ok(shots)
    }

    fn wait(&self, args: &[OsString]) -> Result<(ExitStatus, Vec<u8>, Vec<u8>), Miss> {
        let broken = |what: &str| Miss::Broken(what.to_string());
        let mut command = tool_command(self.tools, "ffmpeg", args);
        if self.hurry {
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let mut child = command
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| Miss::Broken(format!("เรียก ffmpeg ไม่ได้ {e}")))?;
        crate::app::winutil::kill_with_app(&child);
        let (Some(out), Some(log)) = (child.stdout.take(), child.stderr.take()) else {
            let _ = child.kill();
            return Err(broken("อ่านผลของ ffmpeg ไม่ได้"));
        };
        let (out, log) = (drain(out), drain(log));
        let started = Instant::now();
        let ended = loop {
            match child.try_wait() {
                Ok(Some(status)) => break Ok(status),
                Err(e) => break Err(broken(&e.to_string())),
                Ok(None) if (self.stop)() => break Err(Miss::Stopped),
                Ok(None) if started.elapsed() > self.patience => break Err(Miss::Slow),
                Ok(None) => std::thread::sleep(Duration::from_millis(10)),
            }
        };
        if ended.is_err() {
            let _ = child.kill();
            let _ = child.wait();
        }
        let (out, log) = (out.join(), log.join());
        Ok((ended?, out.unwrap_or_default(), log.unwrap_or_default()))
    }
}

/// อ่านท่อในเธรดของตัวเอง ท่อเต็มแล้วเครื่องมือค้าง
pub fn drain(mut pipe: impl Read + Send + 'static) -> std::thread::JoinHandle<Vec<u8>> {
    std::thread::spawn(move || {
        let mut all = vec![];
        let _ = pipe.read_to_end(&mut all);
        all
    })
}

/// เวลาของทุกเฟรมที่ผ่านตัวกรอง showinfo หนึ่งค่าต่อหนึ่งภาพ · เฟรมที่ไฟล์ไม่บอกเวลาได้ None
/// เดิมข้ามเฟรมนั้นไป ภาพที่เหลือทั้งหมดได้เวลาของเฟรมถัดไป (BUGS ข้อ 1534)
pub(crate) fn times_of(log: &str) -> impl Iterator<Item = Option<f64>> + '_ {
    log.lines().filter_map(|line| {
        let (_, rest) = line.split_once(" pts_time:")?;
        let at = rest
            .split_whitespace()
            .next()
            .and_then(|t| t.parse::<f64>().ok());
        Some(at.filter(|t| t.is_finite()))
    })
}

#[cfg(test)]
#[path = "shots_tests.rs"]
mod tests;
