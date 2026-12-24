//! ห่อไฟล์ดิบของ exe เป็นกล่องเดียวกับที่ ffmpeg จะเขียน คืนเวลาของเฟรม สัดส่วนจุดภาพ และข้อมูลจอที่หายในท่อ (BUGS ข้อ 1154)
//! mkvmerge เป็นตัวเดียวที่ใส่เวลาให้ไฟล์ดิบทีละเฟรมได้ ปลายทางไม่ใช่ MKV ย้ายต่อด้วย ffmpeg แบบคัดลอก · ได้เวลาตรงกับที่ ffmpeg เข้ารหัสเองทุกเฟรม (มีเทสเทียบ)
//! 🔴 เวลาที่ปัดเป็นมิลลิวินาทีทำให้ mkvmerge จดเฟรมเรตผิด 23.976 เป็น 23.810 จึงจัดเวลาลงช่องของเฟรมเรตก่อนส่งให้
//! 🔴 ย้ายไป MP4 จาก MKV ปกติ เวลาไม่เท่ากันทุกเฟรม ไฟล์พักจึงเก็บเวลาละเอียดเป็นไมโครวินาที แล้วปัดเข้าหน่วยของเฟรมเรตตอนย้าย
use std::path::Path;

use super::super::args::{VideoJob, head, words};
use super::super::timing::{Rational, Timing};
use super::Engine;
use super::colors::real_units;
use super::feed::TIMES;

/// เวลาที่จัดแล้ว ให้ mkvmerge อ่าน
pub const GRID: &str = "partial-grid.txt";
/// ไฟล์พักก่อนย้ายไปกล่องอื่น
pub const HALFWAY: &str = "partial-wrap.mkv";

/// เวลาของทุกเฟรมในไฟล์ใหม่
#[derive(Debug, PartialEq)]
pub enum Clock {
    /// ห่างเท่ากันทุกเฟรม
    Even(Rational),
    /// มิลลิวินาทีของแต่ละเฟรม
    Listed(Vec<f64>),
}

impl Clock {
    /// ความยาวของภาพ วินาที · เฟรมสุดท้ายแสดงนานเท่าเฟรมก่อนหน้า
    pub fn secs(&self, frames: u64) -> f64 {
        match self {
            Self::Even(rate) => frames as f64 / rate.fps().max(1e-6),
            Self::Listed(at) => match at.as_slice() {
                [.., before, last] => (2.0 * last - before) / 1000.0,
                _ => 0.0,
            },
        }
    }
}

/// เวลาที่ ffmpeg จดไว้ ไมโครวินาทีบรรทัดละเฟรม · grid คือช่องที่เฟรมควรลง
/// ห่างจากช่องเกินหนึ่งมิลลิวินาทีคือไม่ได้อยู่ในช่องนั้นจริง คงเวลาเดิม
pub fn read_times(text: &str, grid: Option<Rational>) -> Vec<f64> {
    let step = grid
        .filter(|g| g.num > 0)
        .map(|g| f64::from(g.den) * 1000.0 / f64::from(g.num));
    text.lines()
        .filter_map(|l| l.trim().parse::<f64>().ok())
        .map(|micros| {
            let at = micros / 1000.0;
            let slot = step.map(|s| (at / s).round() * s);
            slot.filter(|s| (s - at).abs() <= 1.0).unwrap_or(at)
        })
        .collect()
}

fn times_file(at: &[f64]) -> String {
    let lines: String = at.iter().map(|t| format!("{t:.6}\n")).collect();
    format!("# timestamp format v2\n{lines}")
}

/// คำสั่งหนึ่งขั้นของการห่อ
pub struct Step {
    pub tool: &'static str,
    pub args: Vec<String>,
}

/// งานห่อหนึ่งไฟล์
pub struct Wrap<'a> {
    pub job: &'a VideoJob<'a>,
    pub engine: &'a Engine,
    /// ชื่อไฟล์ดิบในโฟลเดอร์ทำงาน
    pub raw: &'a str,
    pub out: &'a Path,
}

impl Wrap<'_> {
    /// อ่านเวลาที่จดไว้ จัดลงช่อง แล้วเขียนไฟล์ให้ mkvmerge · frames คือเฟรมที่ส่งเข้าท่อ ต้องมีเวลาครบทุกเฟรม
    pub fn clock(&self, cwd: &Path, frames: u64) -> Result<Clock, String> {
        if !self.job.needs_times() {
            return match self.job.timing {
                Timing::Constant(rate) => Ok(Clock::Even(rate)),
                _ => Err("ไม่รู้เฟรมเรตของไฟล์ใหม่".into()),
            };
        }
        let text = std::fs::read_to_string(cwd.join(TIMES))
            .map_err(|e| format!("อ่านเวลาของเฟรมไม่ได้ {e}"))?;
        let grid = match self.job.timing {
            Timing::Grid => self.job.pace().grid,
            _ => None,
        };
        let at = read_times(&text, grid);
        if at.len() as u64 != frames {
            return Err(format!("จดเวลาได้ {} เฟรม จากภาพ {frames} เฟรม", at.len()));
        }
        std::fs::write(cwd.join(GRID), times_file(&at))
            .map_err(|e| format!("เขียนเวลาของเฟรมไม่ได้ {e}"))?;
        Ok(Clock::Listed(at))
    }

    /// ขั้นทั้งหมด · วิดีโอล้วนไม่มีเวลาให้เก็บ H.264 กับ H.265 ใช้ไฟล์ดิบได้เลย
    pub fn steps(&self, clock: &Clock) -> Vec<Step> {
        let (_, muxer) = self.job.stage_box();
        if self.job.container.id == "raw" {
            return if self.engine.tongue.ext == self.job.raw().0 {
                vec![]
            } else {
                vec![self.copy(self.raw, vec![], muxer)]
            };
        }
        let aspect = self.aspect();
        if matches!(muxer, "matroska" | "webm") && aspect.is_empty() {
            return vec![self.merge(clock, self.out, muxer == "webm")];
        }
        let mut how = aspect;
        how.extend(self.retime(clock, muxer));
        vec![self.merge_fine(clock), self.copy(HALFWAY, how, muxer)]
    }

    fn merge_fine(&self, clock: &Clock) -> Step {
        let mut step = self.merge(clock, HALFWAY.as_ref(), false);
        // หน่วยเวลาหนึ่งไมโครวินาที ค่าปกติคือหนึ่งมิลลิวินาที
        step.args.splice(0..0, words("--timestamp-scale 1000"));
        step
    }

    fn merge(&self, clock: &Clock, out: &Path, webm: bool) -> Step {
        let mut a = words("--gui-mode");
        a.extend(webm.then(|| "--webm".to_string()));
        a.extend(["--output".into(), out.to_string_lossy().to_string()]);
        a.extend(match clock {
            Clock::Even(rate) => ["--default-duration".into(), frame_time(*rate)],
            Clock::Listed(_) => ["--timestamps".into(), format!("0:{GRID}")],
        });
        a.extend(self.screen());
        a.push(self.raw.into());
        Step {
            tool: "mkvmerge",
            args: a,
        }
    }

    /// ข้อมูลจอ HDR10 ที่ตัวเข้ารหัสไม่มีที่ให้บอก (aomenc) จดไว้ที่กล่องแทน
    fn screen(&self) -> Vec<String> {
        let v = &self.job.src.video;
        if !self.engine.tongue.mastering.is_empty() || !v.is_hdr() || self.job.picture().makes_sdr()
        {
            return vec![];
        }
        let mut a = vec![];
        if let Some([g, b, r, white, light]) = points(&v.mastering) {
            let xy = |p: [f64; 2]| format!("{},{}", p[0], p[1]);
            a.extend([
                "--chromaticity-coordinates".into(),
                format!("0:{},{},{}", xy(r), xy(g), xy(b)),
                "--white-color-coordinates".into(),
                format!("0:{}", xy(white)),
                "--max-luminance".into(),
                format!("0:{}", light[0]),
                "--min-luminance".into(),
                format!("0:{}", light[1]),
            ]);
        }
        if let Some((most, average)) = v.max_cll.split_once(',') {
            a.extend([
                "--max-content-light".into(),
                format!("0:{most}"),
                "--max-frame-light".into(),
                format!("0:{average}"),
            ]);
        }
        a
    }

    /// สัดส่วนบนจอเมื่อจุดภาพไม่เป็นสี่เหลี่ยมจัตุรัส เช่น DVD · AV1 ไม่มีที่เก็บในตัวภาพ ไม่บอกกล่องแล้วภาพเตี้ยหรือผอม
    fn aspect(&self) -> Vec<String> {
        let ratio = self.job.picture().pixel_ratio();
        if (ratio - 1.0).abs() < 1e-6 {
            return vec![];
        }
        let size = self.job.picture().size();
        let shown = f64::from(size.w) * ratio / f64::from(size.h.max(1));
        vec!["-aspect".into(), format!("{shown:.6}")]
    }

    /// ปัดเวลาเข้าหน่วยของเฟรมเรต · เฟรมเรตแปรผันคงไมโครวินาทีไว้
    fn retime(&self, clock: &Clock, muxer: &str) -> Vec<String> {
        let grid = match clock {
            Clock::Even(rate) => Some(*rate),
            Clock::Listed(_) => self
                .job
                .pace()
                .grid
                .filter(|_| self.job.timing == Timing::Grid),
        };
        let mut steps: Vec<String> = vec![];
        if muxer == "avi" && self.job.codec.codec == "h264" {
            steps.push("h264_mp4toannexb".into());
        }
        if let Some(Rational { num, den }) = grid.filter(|_| muxer != "matroska") {
            // AVI กับ MXF นับเป็นเลขเฟรม กล่องอื่นนับเป็นเศษของวินาที
            let unit = if matches!(muxer, "avi" | "mxf") {
                den
            } else {
                1
            };
            // ไม่บอก pts กับ dts แยกกัน ตัวนี้เขียนเวลาแสดงทับด้วยเวลาถอด เฟรมสลับลำดับ
            steps.push(format!(
                "setts=pts=PTS:dts=DTS:duration=DURATION:time_base={unit}/{num}"
            ));
        }
        if steps.is_empty() {
            vec![]
        } else {
            vec!["-bsf:v".into(), steps.join(",")]
        }
    }

    fn copy(&self, from: &str, how: Vec<String>, muxer: &str) -> Step {
        let mut a = head();
        a.extend(["-i".into(), from.into()]);
        a.extend(words("-map 0:v:0 -c copy"));
        a.extend(how);
        if self.job.apple_tag() {
            a.extend(words("-tag:v hvc1"));
        }
        a.extend([
            "-f".into(),
            muxer.into(),
            self.out.to_string_lossy().to_string(),
        ]);
        Step {
            tool: "ffmpeg",
            args: a,
        }
    }
}

/// 0:24000/1001p
fn frame_time(rate: Rational) -> String {
    format!("0:{}/{}p", rate.num, rate.den)
}

/// G B R WP L เป็นคู่ตัวเลข
fn points(mastering: &str) -> Option<[[f64; 2]; 5]> {
    let text = real_units(mastering)?;
    let mut all = [[0.0; 2]; 5];
    let mut parts = text.split_terminator(')');
    for slot in &mut all {
        let (_, pair) = parts.next()?.split_once('(')?;
        let (a, b) = pair.split_once(',')?;
        *slot = [a.parse().ok()?, b.parse().ok()?];
    }
    Some(all)
}

#[cfg(test)]
#[path = "wrap_tests.rs"]
mod tests;
