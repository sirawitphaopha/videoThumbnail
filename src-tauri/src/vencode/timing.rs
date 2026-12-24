//! เวลาของเฟรม เฟรมเรตเป็นเศษส่วน และการดูว่าต้นฉบับเฟรมเรตคงที่ไหม (BUGS ข้อ 1068)
//! เฟรมเรตคงที่จัดเวลาลงช่องที่เท่ากันพอดี ไฟล์ MKV เก็บเวลาแค่ระดับมิลลิวินาที ส่งต่อไป MP4 ตรง ๆ แล้วเวลาจะไม่เท่ากันทุกเฟรม
//! เฟรมเรตแปรผันต้องคงเวลาเดิมทุกเฟรม ถ้าจัดลงช่องเท่ากันเฟรมจะหายหรือซ้ำเงียบ ๆ
use std::ffi::OsString;
use std::path::Path;
use std::time::Duration;

use super::source::PROBE_TIMEOUT;
use crate::app::tools::{run_tool_timeout, tool_succeeded};

/// เศษส่วนของเฟรมเรต เช่น 24000/1001
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rational {
    pub num: u32,
    pub den: u32,
}

/// เฟรมเรตที่ใช้กันจริง
const COMMON: [Rational; 9] = [
    r(24_000, 1_001),
    r(24, 1),
    r(25, 1),
    r(30_000, 1_001),
    r(30, 1),
    r(48, 1),
    r(50, 1),
    r(60_000, 1_001),
    r(60, 1),
];

const fn r(num: u32, den: u32) -> Rational {
    Rational { num, den }
}

impl Rational {
    pub fn parse(s: &str) -> Self {
        let (a, b) = s.split_once('/').unwrap_or((s, "1"));
        match (a.parse(), b.parse()) {
            (Ok(num), Ok(den)) if num > 0 && den > 0 => r(num, den),
            _ => Self::default(),
        }
    }
    /// 0 เมื่อไม่รู้
    pub fn fps(self) -> f64 {
        if self.den == 0 {
            0.0
        } else {
            f64::from(self.num) / f64::from(self.den)
        }
    }
    /// คูณด้วยเศษส่วน เช่น คืนฟิล์มเหลือสี่ในห้า
    pub fn times(self, num: u32, den: u32) -> Self {
        r(self.num.saturating_mul(num), self.den.saturating_mul(den)).reduced()
    }
    fn reduced(self) -> Self {
        let (mut a, mut b) = (self.num, self.den);
        while b > 0 {
            (a, b) = (b, a % b);
        }
        r(self.num / a.max(1), self.den / a.max(1))
    }
    /// เฟรมเรตที่ใช้กันจริงตัวที่ใกล้สุด · ห่างเกินครึ่งในพันใช้ค่าที่วัดได้
    pub fn near(fps: f64) -> Self {
        if !fps.is_finite() || fps <= 0.0 {
            return Self::default();
        }
        COMMON
            .into_iter()
            .find(|c| (c.fps() - fps).abs() / fps < 0.0005)
            .unwrap_or_else(|| r((fps * 1000.0).round() as u32, 1000))
    }
    /// เฟรมเรตคงที่สำหรับกล่องหรือตัวเข้ารหัสที่เก็บเฟรมเรตแปรผันไม่ได้
    /// ใช้ช่วงที่เร็วสุดของเรื่องแล้วปัดขึ้น เฟรมในช่วงช้าจะซ้ำ แต่ไม่มีช่วงไหนเฟรมหาย
    pub fn constant_for(peak: f64) -> Self {
        COMMON
            .into_iter()
            .find(|c| c.fps() >= peak * 0.9995)
            .unwrap_or_else(|| Self::near(peak))
    }
}

impl std::fmt::Display for Rational {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        if self.den == 1 {
            write!(f, "{}", self.num)
        } else {
            write!(f, "{}/{}", self.num, self.den)
        }
    }
}

/// จัดเวลาของเฟรมที่เข้ารหัสยังไง
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Timing {
    /// ลงช่องตามเฟรมเรตของต้นฉบับ
    Grid,
    /// คงเวลาเดิมทุกเฟรม
    Exact,
    /// ทำเป็นเฟรมเรตคงที่ เฟรมซ้ำหรือหายได้
    Constant(Rational),
}

impl Timing {
    pub fn args(self) -> Vec<String> {
        let a = |v: &[&str]| v.iter().map(ToString::to_string).collect();
        match self {
            Self::Grid => a(&["-fps_mode", "vfr"]),
            Self::Exact => a(&["-fps_mode", "passthrough", "-enc_time_base", "demux"]),
            Self::Constant(rate) => a(&["-fps_mode", "cfr", "-r", &rate.to_string()]),
        }
    }
}

/// เวลาเฟรมที่สุ่มดูหลายจุดทั้งเรื่อง จุดละรายการ เรียงตามเวลาที่แสดง
pub struct Sampled(pub(super) Vec<Vec<f64>>);

/// ดู 8 จุด จุดละ 2 วินาที อ่านแค่หัวแพ็กเก็ต ไม่ถอดภาพ · เรื่องสั้นดูทั้งเรื่อง
/// ถาม ffprobe ครั้งเดียวทั้งแปดจุด เปิดโปรแกรมแปดครั้งช้ากว่าราวเจ็ดเท่า
pub fn sample(tools: &Path, path: &Path, duration: f64) -> Result<Sampled, String> {
    let spots = if duration > 30.0 {
        (0..8)
            .map(|i| format!("{:.3}%+2", duration * f64::from(i) / 8.0))
            .collect::<Vec<_>>()
            .join(",")
    } else {
        "%+30".into()
    };
    let text = shown_times(tools, path, &spots, PROBE_TIMEOUT)?.unwrap_or_default();
    Ok(Sampled(runs_of(&text)))
}

/// เวลาแสดงของภาพในช่วงที่บอก บรรทัดละเฟรมตามลำดับที่เก็บ · อ่านช่วงนั้นไม่ได้คืนว่าง
fn shown_times(
    tools: &Path,
    path: &Path,
    spot: &str,
    wait: Duration,
) -> Result<Option<String>, String> {
    let out = run_tool_timeout(tools, "ffprobe", shown_args(path, spot), wait)?;
    Ok(tool_succeeded("ffprobe", &out.status)
        .then(|| String::from_utf8_lossy(&out.stdout).to_string()))
}

/// คำสั่งถาม ffprobe ว่าภาพในช่วงนี้แสดงตอนไหน อ่านแค่หัวแพ็กเก็ต
pub fn shown_args(path: &Path, spot: &str) -> Vec<OsString> {
    let mut args: Vec<OsString> = [
        "-v",
        "error",
        "-select_streams",
        "V:0",
        "-read_intervals",
        spot,
        "-show_entries",
        "packet=pts_time",
        "-of",
        "csv=p=0",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    args.push(path.into());
    args
}

/// เวลาของภาพแรกที่แสดง · หัวไฟล์บอกเวลาของเฟรมแรกที่เก็บ ซึ่ง H.266 เก็บเฟรมที่แสดงทีหลังไว้ก่อนได้เกือบหนึ่งวินาที
/// AVI ไม่จดเวลาแสดงของ H.264 จดแค่ลำดับ ไฟล์จึงเริ่มที่ 0 เสมอ
pub fn first_shown(tools: &Path, path: &Path) -> Result<f64, String> {
    let runs = runs_of(&shown_times(tools, path, "%+#120", PROBE_TIMEOUT)?.unwrap_or_default());
    Ok(Sampled(runs).first().unwrap_or(0.0))
}

/// เวลาของเฟรมสุดท้ายที่แสดง · end คือเวลาจบตามหัวไฟล์ ดูแค่ช่วงท้าย · ไม่เจอคือไม่รู้
pub fn last_shown(tools: &Path, path: &Path, end: f64) -> Result<Option<f64>, String> {
    // เสียงหรือซับยาวกว่าภาพได้หลายวินาที ไม่เจอในช่วงสั้นค่อยย้อนไกลขึ้น
    for back in [15.0, 120.0] {
        let spot = format!("{:.3}%+{}", (end - back).max(0.0), back * 2.0);
        let text = shown_times(tools, path, &spot, PROBE_TIMEOUT)?.unwrap_or_default();
        let last = runs_of(&text).into_iter().flatten().max_by(f64::total_cmp);
        if last.is_some() {
            return Ok(last);
        }
    }
    Ok(None)
}

/// เวลาของทุกเฟรมที่แสดงในช่วงนี้ เรียงจากน้อยไปมาก
pub fn shown_between(tools: &Path, path: &Path, from: f64, to: f64) -> Result<Vec<f64>, String> {
    let spot = format!("{:.3}%{to:.3}", from.max(0.0));
    let text = shown_times(tools, path, &spot, PROBE_TIMEOUT)?.unwrap_or_default();
    let mut all: Vec<f64> = runs_of(&text).into_iter().flatten().collect();
    all.sort_by(f64::total_cmp);
    all.dedup();
    all.retain(|t| (from..=to).contains(t));
    Ok(all)
}

/// มีกี่เวลาที่ไม่ซ้ำกันทั้งไฟล์ · จำนวนเฟรมครบแต่เวลาซ้ำหรือหาย ภาพจะไม่ตรงเสียง
pub fn count_times(tools: &Path, path: &Path) -> Result<u64, String> {
    let text = shown_times(tools, path, "%+999999", whole_read(path))?.unwrap_or_default();
    let mut all: Vec<f64> = runs_of(&text).into_iter().flatten().collect();
    all.sort_by(f64::total_cmp);
    all.dedup();
    Ok(all.len() as u64)
}

/// อ่านหัวแพ็กเก็ตทั้งไฟล์ หนังบลูเรย์ 50 GB บนฮาร์ดดิสก์ใช้หลายนาที เผื่อที่ 20 MB ต่อวินาที
fn whole_read(path: &Path) -> Duration {
    let size = std::fs::metadata(path).map_or(0, |m| m.len());
    PROBE_TIMEOUT + Duration::from_secs(size / 20_000_000)
}

/// เฟรมเรตของช่วงที่เร็วสุดทั้งเรื่อง อ่านหัวแพ็กเก็ตทั้งไฟล์ ใช้เฉพาะเมื่อสุ่มดูแล้วพลาด
pub fn peak_of(tools: &Path, path: &Path) -> Result<Option<f64>, String> {
    let text = shown_times(tools, path, "%+999999", whole_read(path))?.unwrap_or_default();
    Ok(Sampled(runs_of(&text)).peak())
}

/// เฟรม B เก็บสลับลำดับได้ไม่ถึงวินาที ห่างกว่านี้คือคนละจุดที่สุ่มดู
const NEW_SPOT: f64 = 1.5;

/// แบ่งเวลาที่อ่านต่อกันมาเป็นช่วง แต่ละช่วงเรียงตามเวลาที่แสดง
pub(super) fn runs_of(text: &str) -> Vec<Vec<f64>> {
    let mut all: Vec<Vec<f64>> = vec![];
    let mut last = f64::MAX;
    for t in text
        .lines()
        .filter_map(|l| l.trim().trim_end_matches(',').parse::<f64>().ok())
    {
        if (t - last).abs() > NEW_SPOT {
            all.push(vec![]);
        }
        last = t;
        if let Some(run) = all.last_mut() {
            run.push(t);
        }
    }
    for run in &mut all {
        run.sort_by(f64::total_cmp);
        run.dedup();
    }
    all
}

/// เฟรมท้ายช่วงที่อ่านยังมาไม่ครบ เพราะเฟรม B เก็บสลับลำดับ ไม่นับช่องว่างตรงนั้น
const EDGE: usize = 8;

impl Sampled {
    /// เวลาของภาพแรกของเรื่อง
    pub fn first(&self) -> Option<f64> {
        self.0.first()?.first().copied()
    }

    /// เฟรมต่อวินาทีของช่วงที่เร็วสุด นับทีละ 48 เฟรม สั้นกว่านี้การปัดเป็นมิลลิวินาทีทำให้ 23.976 กับ 24 แยกกันไม่ออก
    pub fn peak(&self) -> Option<f64> {
        self.0
            .iter()
            .filter(|t| t.len() >= 3)
            .flat_map(|t| {
                let n = (t.len() - 1).min(48);
                t.windows(n + 1)
                    .map(move |w| n as f64 / (w[n] - w[0]).max(1e-6))
            })
            .max_by(f64::total_cmp)
    }

    fn gaps(&self) -> impl Iterator<Item = Vec<f64>> + '_ {
        self.0.iter().filter_map(|t| {
            let end = t.len().saturating_sub(EDGE);
            let inner = t.get(..end).filter(|x| x.len() >= 3)?;
            Some(inner.windows(2).map(|w| w[1] - w[0]).collect())
        })
    }

    /// เฟรมต่อวินาทีเฉลี่ยของทุกจุดที่ดู
    pub fn fps(&self) -> Option<f64> {
        let all: Vec<f64> = self.gaps().flatten().collect();
        let total: f64 = all.iter().sum();
        (total > 0.0).then(|| all.len() as f64 / total)
    }

    /// เฟรมเรตคงที่ของเรื่องนี้ · ไม่มีคือแปรผัน
    /// header คือเฟรมเรตในหัวไฟล์ ภาพสลับเส้นจดเป็นสองเท่าของจริง จึงหาตัวหารที่ตรงกับช่องว่างที่พบบ่อยสุดก่อน
    /// เฟรมที่ขาดเป็นช่วงแบบไฟล์อัดทีวียังนับว่าคงที่ เพราะยังลงช่องเดิม · ยอมให้คลาด 1.5 มิลลิวินาทีจากการปัดของ MKV
    pub fn constant(&self, header: Rational) -> Option<Rational> {
        let mut all: Vec<f64> = self.gaps().flatten().collect();
        if all.is_empty() {
            return (header.den > 0).then_some(header);
        }
        all.sort_by(f64::total_cmp);
        let common = all[all.len() / 2];
        let times = (common * header.fps()).round();
        // เกินสิบเท่าคือหัวไฟล์ไม่ได้บอกเฟรมเรต ffprobe เลยเดาเป็นหน่วยเวลาของไฟล์ เช่น 1000
        let rate = if (1.0..=10.0).contains(&times) {
            r(header.num, header.den.saturating_mul(times as u32)).reduced()
        } else {
            Rational::near(self.fps()?)
        };
        let step = 1.0 / rate.fps();
        let fits = |gap: &f64| {
            let n = (gap / step).round().max(1.0);
            (gap - n * step).abs() <= 0.0015
        };
        self.gaps()
            .all(|gaps| gaps.iter().filter(|g| !fits(g)).count() * 20 <= gaps.len())
            .then_some(rate)
    }
}

/// ความยาวที่สั่ง ffmpeg อ่าน · มันนับจากเฟรมแรกที่ได้ (first) ไม่ใช่จากเวลาที่ขอ นับจากเวลาที่ขอแล้วช่วงที่เริ่มกลางเฟรมได้เฟรมเกินท้าย (BUGS ข้อ 1101)
/// สั้นกว่าช่วงจริงครึ่งเฟรม เพราะ MKV ปัดเวลาเป็นมิลลิวินาที นับเต็มช่วงแล้วบางช่วงได้เฟรมถัดไปติดมา (BUGS ข้อ 1074)
pub fn cut_secs(first: f64, to: f64, fps: f64) -> f64 {
    let frame = 1.0 / fps.max(1.0);
    (to - first - frame * 0.5).max(frame * 0.25)
}

/// เฟรมที่มาก่อนเวลาที่ขอไม่เกินเท่านี้ของเฟรมยังนับว่าอยู่ในช่วง เฟรมที่อยู่ตรงขอบพอดีจะไม่หลุดเพราะการปัดเศษ
const EARLY: f64 = 0.25;

/// เฟรมแรกของช่วงที่เริ่มตรงนี้ secs นับจากเฟรมแรก · ขอบเดียวกับ cut_start ตัดที่เวลาไหนกับตั้งช่วงที่เวลานั้นจึงได้เฟรมเดียวกัน
pub fn frame_at(secs: f64, fps: f64) -> u64 {
    (secs * fps - EARLY).ceil().max(0.0) as u64
}

/// เวลานี้อยู่ตรงเฟรมที่เท่าไหร่ เศษคือส่วนของเฟรมที่ผ่านไปแล้ว · times คือเวลาจริงของทุกเฟรม ช่วงที่เฟรมขาดนับถึงเฟรมถัดไป
pub fn position(times: &[f64], at: f64, fps: f64) -> f64 {
    let shown = times.partition_point(|t| *t <= at);
    let Some(now) = shown.checked_sub(1).and_then(|i| times.get(i)) else {
        return 0.0;
    };
    let frame = 1.0 / fps.max(1.0);
    let long = times
        .get(shown)
        .map_or(frame, |next| (next - now).min(frame));
    (shown - 1) as f64 + ((at - now) / long.max(1e-6)).min(1.0)
}

/// เริ่มอ่านช่วงที่ตัดตรงไหน · ก่อนนิดเดียวตาม EARLY
pub fn cut_start(from: f64, fps: f64) -> f64 {
    (from - EARLY / fps.max(1.0)).max(0.0)
}

#[cfg(test)]
#[path = "timing_tests.rs"]
mod tests;
