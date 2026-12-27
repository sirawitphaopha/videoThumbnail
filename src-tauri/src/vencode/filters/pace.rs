//! ตัวกรองที่เปลี่ยนจำนวนเฟรม แก้สลับเส้น คืนฟิล์ม ลบเฟรมซ้ำ เฟรมเรต (BUGS ข้อ 1074 · รายงานข้อ 7.4.4 ถึง 7.4.8 8.2.1 8.2.4)
//! ไฟล์นี้เป็นที่เดียวที่รู้ว่าไฟล์ใหม่ควรมีกี่เฟรม ตัวตรวจผล ตัวคิดขนาด และวิธีจัดเวลาถามจากที่นี่
//! 🔴 decimate ต้องใส่ dupthresh=100 ให้ทิ้งเฟรมที่เหมือนสุดเสมอ ค่าเดิมเดาว่าฉากเคลื่อนเร็วคือฉากตัดแล้วทิ้งเฟรมจริง หนังเทส 1,440 เฟรมขาดและซ้ำ 66 เฟรม
//! และถือว่าเฟรมแรกของเรื่องเป็นฉากตัดเสมอ ต้นฉบับที่ถูกบีบจนเฟรมซ้ำไม่เหมือนกันเป๊ะ เฟรมแรกหาย (ลองแล้ว)
use crate::vencode::choice::{Deint, PaceMode, Scan};
use std::ops::RangeInclusive;
use std::path::Path;

use super::super::picture::{FpsRule, PictureFilters};
use super::super::source::VideoTrack;
use super::super::timing::Rational;
use super::{escape, path_value, planar};

/// ไฟล์น้ำหนักของ nnedi ในโฟลเดอร์เครื่องมือ
pub const NNEDI_WEIGHTS: &str = "nnedi3_weights.bin";

/// จำนวนเฟรมของไฟล์ใหม่ ต่ำสุดกับสูงสุด
#[derive(Clone, Copy, Debug, PartialEq)]
struct Count {
    low: f64,
    high: f64,
    /// จริงคือต่อวินาที เท็จคือต่อหนึ่งเฟรมของต้นฉบับ
    timed: bool,
}

const SAME: Count = Count {
    low: 1.0,
    high: 1.0,
    timed: false,
};

/// จังหวะของเฟรมในไฟล์ใหม่
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pace {
    /// ช่องเวลาที่ทุกเฟรมลงพอดี ไม่มีคือเวลาไม่เท่ากันจริง ต้องคงเวลาเดิม
    pub grid: Option<Rational>,
    /// มีเฟรมทุกช่อง
    pub full: bool,
    /// เฟรมต่อวินาทีโดยเฉลี่ย ใช้คิดขนาดกับเวลาที่ใช้
    pub avg: f64,
    /// เฟรมต่อวินาทีของช่วงที่เร็วสุด
    pub peak: f64,
    count: Count,
}

impl FpsRule {
    /// เฟรมเรตที่ตั้ง รับทั้งเศษส่วนและทศนิยม · เขียนไม่ถูกหรือเกินที่ใช้กันจริงได้ None
    pub fn rate(&self) -> Option<Rational> {
        let exact = Rational::parse(self.value.trim());
        let rate = if exact.den > 0 {
            exact
        } else {
            Rational::near(self.value.trim().parse().ok()?)
        };
        (1.0..=480.0).contains(&rate.fps()).then_some(rate)
    }
}

impl Pace {
    /// จังหวะของต้นฉบับ
    fn source(v: &VideoTrack) -> Self {
        Self {
            grid: (!v.vfr).then_some(v.rate),
            full: true,
            avg: v.avg_fps,
            peak: v.peak_fps.max(v.avg_fps),
            count: SAME,
        }
    }

    fn steady(rate: Rational) -> Self {
        let fps = rate.fps();
        Self {
            grid: Some(rate),
            full: true,
            avg: fps,
            peak: fps,
            count: Count {
                low: fps,
                high: fps,
                timed: true,
            },
        }
    }

    /// ทุก den เฟรมกลายเป็น num เฟรมเท่ากันทั้งเรื่อง
    fn times(self, num: u32, den: u32) -> Self {
        let by = f64::from(num) / f64::from(den);
        Self {
            grid: self.grid.map(|g| g.times(num, den)),
            avg: self.avg * by,
            peak: self.peak * by,
            count: Count {
                low: self.count.low * by,
                high: self.count.high * by,
                ..self.count
            },
            ..self
        }
    }

    /// บางเฟรมไม่ได้ไปด้วย ต่ำสุดเหลือสัดส่วนเท่านี้
    fn thinned(self, least: f64) -> Self {
        Self {
            full: false,
            count: Count {
                low: self.count.low * least,
                ..self.count
            },
            ..self
        }
    }

    pub fn of(f: &PictureFilters, v: &VideoTrack) -> Self {
        let p = Self::source(v).scanned(f, v);
        // ลบเฟรมซ้ำรู้แค่ว่าไม่เกินเดิม
        let p = if f.dedup { p.thinned(0.0) } else { p };
        let Some(rate) = f.fps.rate() else { return p };
        match &f.fps.mode {
            PaceMode::Cfr | PaceMode::Smooth => Self::steady(rate),
            PaceMode::Cap if p.fits(rate) => p,
            PaceMode::Cap if p.grid.is_some() => Self::steady(rate),
            PaceMode::Cap => Self {
                avg: p.avg.min(rate.fps()),
                peak: rate.fps(),
                ..p.thinned(0.0)
            },
            _ => p,
        }
    }

    fn scanned(self, f: &PictureFilters, v: &VideoTrack) -> Self {
        match &f.scan {
            Scan::Ivtc | Scan::IvtcAnime if v.vfr => Self::steady(film_grid(v)).times(4, 5),
            Scan::Ivtc | Scan::IvtcAnime => self.times(4, 5),
            Scan::Deint if f.double && f.only_marked => self.times(2, 1).thinned(0.5),
            Scan::Deint if f.double => self.times(2, 1),
            _ => self,
        }
    }

    /// ไม่มีช่วงไหนเร็วเกินเพดานนี้
    fn fits(&self, cap: Rational) -> bool {
        self.peak <= cap.fps() * 1.0005
    }

    /// ทุกเฟรมของต้นฉบับกลายเป็นกี่เฟรม เท่ากันทั้งเรื่อง · สร้างเฟรมใหม่ตามเวลา หรือบางเฟรมหายแบบรู้ก่อนไม่ได้ ได้ None
    pub fn per_source(&self) -> Option<f64> {
        let even = self.full && !self.count.timed && self.count.low >= self.count.high;
        even.then_some(self.count.high)
    }

    /// ตัวกรองทำให้จำนวนเฟรมต่างจากต้นฉบับได้
    pub fn changes(&self) -> bool {
        self.count != SAME
    }

    /// จำนวนเฟรมที่ไฟล์ใหม่มีได้ · frames คือจำนวนเฟรมที่จดในหัวไฟล์ถ้ามี secs คือความยาวของภาพ
    /// หัวไฟล์กับความยาวไม่ตรงกันเป๊ะเสมอ จึงใช้ช่วงที่คลุมทั้งสองทาง แล้วเผื่อหัวท้ายหนึ่งในร้อย
    pub fn frame_range(
        &self,
        v: &VideoTrack,
        frames: Option<u64>,
        secs: f64,
    ) -> RangeInclusive<u64> {
        let rate = if v.vfr { v.avg_fps } else { v.fps };
        let timed = secs * rate;
        let noted = frames.map_or(timed, |n| n as f64);
        let (few, many) = if self.count.timed {
            (secs, secs)
        } else {
            (timed.min(noted), timed.max(noted))
        };
        let (low, high) = (few * self.count.low, many * self.count.high);
        let slack = |n: f64| (n * 0.01).max(6.0);
        let low = (low - slack(low)).max(1.0).round() as u64;
        low..=(high + slack(high)).round() as u64
    }
}

/// เฟรมเรตของภาพสลับเส้นก่อนคืนฟิล์ม ตัวตัดเฟรมต้องรู้เฟรมเรตที่แน่นอน
fn film_grid(v: &VideoTrack) -> Rational {
    if v.vfr {
        Rational::constant_for(v.peak_fps.max(v.avg_fps))
    } else {
        v.rate
    }
}

/// แก้สลับเส้นหรือคืนฟิล์ม · tools คือโฟลเดอร์เครื่องมือที่มีไฟล์น้ำหนักของ nnedi
pub(super) fn scan(f: &PictureFilters, v: &VideoTrack, tools: &Path) -> Vec<String> {
    let mut steps = vec![];
    if matches!(f.scan, Scan::Deint | Scan::Ivtc | Scan::IvtcAnime) && !v.first_field.is_empty() {
        // ต้นฉบับไม่ได้จดว่าครึ่งไหนมาก่อน ตัวกรองจะถือว่าครึ่งบน วัดจากภาพมาแล้วบอกให้
        steps.push(format!("setfield={}", v.first_field));
    }
    match &f.scan {
        Scan::Deint => {
            if f.only_marked {
                // ป้ายในไฟล์เชื่อไม่ได้ ให้ดูจากภาพว่าเฟรมไหนมีเส้นหวี
                steps.push("idet".into());
            }
            steps.push(weave_out(f, v, tools));
        }
        Scan::Ivtc | Scan::IvtcAnime => {
            if v.vfr {
                steps.push(format!("fps=fps={}", film_grid(v)));
            }
            steps.extend(film(f, v));
        }
        _ => {}
    }
    steps
}

/// ตัวแก้สลับเส้นที่เลือก
fn weave_out(f: &PictureFilters, v: &VideoTrack, tools: &Path) -> String {
    let which = if f.only_marked { "interlaced" } else { "all" };
    let mode = if f.double { "send_field" } else { "send_frame" };
    match &f.deint {
        Deint::Nnedi => format!(
            "nnedi=weights={}:deint={which}:field={}",
            path_value(&tools.join(NNEDI_WEIGHTS).to_string_lossy()),
            match (f.double, v.bottom_first()) {
                // ให้มันอ่านลำดับจากป้ายเอง (af) แล้วครึ่งบนมาก่อนได้เฟรมสลับกันครึ่งหนึ่ง ต้องบอกตรง ๆ (ลองแล้ว)
                (true, true) => "bf",
                (true, false) => "tf",
                (false, _) => "a",
            }
        ),
        Deint::Yadif => format!("yadif=mode={mode}:deint={which}"),
        _ => format!("bwdif=mode={mode}:deint={which}"),
    }
}

/// คืนฟิล์ม จับคู่ครึ่งภาพกลับเป็นเฟรมเดิม แก้เฟรมที่ยังมีเส้นหวี แล้วตัดเฟรมซ้ำหนึ่งในห้า
/// cthresh 9 ที่เป็นค่าเดิมของ ffmpeg เห็นลายละเอียดของภาพเป็นเส้นหวี แตะภาพดี 34 จาก 120 เฟรม 12 ไม่แตะเลย (ลองแล้ว)
fn film(f: &PictureFilters, v: &VideoTrack) -> Vec<String> {
    let left = if f.deint == Deint::Yadif {
        "yadif"
    } else {
        "bwdif"
    };
    // อนิเมะตัดต่อหลังแปลงจังหวะบ่อย ต้องยอมจับคู่ได้มากแบบขึ้น เส้นขอบคมถูกเข้าใจผิดเป็นเส้นหวีง่าย
    // และภาพค้างหลายเฟรม สีที่บีบไม่เท่ากันทำให้เลือกเฟรมซ้ำผิด จึงดูแค่ความสว่าง
    let (how, decimate) = if f.scan == Scan::IvtcAnime {
        (
            "mode=pc_n_ub:combmatch=full:cthresh=16",
            "decimate=chroma=0:dupthresh=100",
        )
    } else {
        ("combmatch=full:cthresh=12", "decimate=dupthresh=100")
    };
    let matched = format!("fieldmatch={how},{left}=mode=send_frame:deint=interlaced");
    if v.bits <= 8 {
        return vec![matched, decimate.into()];
    }
    // ตัวจับคู่รับแค่ 8 บิต ให้ดูจากสำเนาแล้วต่อเส้นจากภาพจริงได้ แต่โหมดนั้นจับคู่ผิดตรงฉากตัด แก้เส้นหวีไม่ได้ และทำเฟรมสุดท้ายหาย
    // จึงทำสองทาง ทาง 8 บิตที่จับคู่ถูกเป็นกรอบ ทางภาพจริงให้ค่าละเอียด จุดไหนต่างจากกรอบเกินที่ปัดเศษคือจับคู่ผิด ใช้ค่าของกรอบ
    // ลองแล้วเลขเฟรมถูกครบ 1,440 ภาพดีตรงเดิมทุกจุด เฟรมตรงฉากตัดเพี้ยนไม่ถึงหนึ่งระดับ จากเดิม 41
    let (eight, own) = (planar(8, &v.chroma), planar(v.bits, &v.chroma));
    let near = 1u32 << (v.bits - 8).min(8);
    vec![
        format!(
            "split[one][two];[one]scale=sws_dither=none,format={eight},{matched},format={own},split[low][high];\
             [two]tpad=stop=1:stop_mode=clone,split[clean][guide];[guide]format={eight}[eight];[eight][clean]fieldmatch=ppsrc=1[deep];\
             [deep][low][high]maskedclamp=undershoot={near}:overshoot={near}"
        ),
        decimate.into(),
    ]
}

/// ลบเฟรมที่เหมือนเฟรมก่อนหน้า ค่าเข้มกว่าของ ffmpeg ปากขยับนิดเดียวต้องไม่หาย
pub(super) fn dedup(f: &PictureFilters, v: &VideoTrack) -> Option<String> {
    const NEARLY: &str = "mpdecimate=hi=320:lo=128:frac=0.1";
    if !f.dedup {
        return None;
    }
    if v.bits <= 8 {
        return Some(NEARLY.into());
    }
    // ตัวเทียบรับแค่ 8 บิต ให้เลือกจากสำเนา แล้วหยิบเฟรมจริงที่เวลาเดียวกัน
    // 🔴 ช่วงภาพนิ่งไม่มีเฟรมให้จับคู่ เฟรมจริงกองรอในแรม ต้องมีเพดาน · 1080p นิ่ง 20 วินาทีใช้ 2.92 GB ใส่แล้วเหลือ 0.34 GB (BUGS ข้อ 1235)
    let (eight, own) = (planar(8, &v.chroma), planar(v.bits, &v.chroma));
    Some(format!(
        "split[every][less];[less]format={eight},{NEARLY}:max=24,format={own}[pick];[pick][every]blend=all_opacity=0:eof_action=endall"
    ))
}

/// เฟรมเรตของไฟล์ใหม่
pub(super) fn frame_rate(f: &PictureFilters, v: &VideoTrack) -> Option<String> {
    let rate = f.fps.rate()?;
    let untouched = PictureFilters {
        fps: FpsRule::default(),
        ..f.clone()
    };
    let before = Pace::of(&untouched, v);
    match &f.fps.mode {
        PaceMode::Cfr => Some(even(before.grid, rate)),
        PaceMode::Smooth => Some(format!(
            "minterpolate=fps={rate}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1"
        )),
        PaceMode::Cap => {
            if before.fits(rate) {
                None
            } else if before.grid.is_some() {
                Some(even(before.grid, rate))
            } else {
                // แปรผัน ตัดเฉพาะช่วงที่เร็วเกิน ช่วงช้าคงเวลาเดิม
                let gap = 0.999 / rate.fps();
                let pick = format!("isnan(prev_selected_t)+gte(t-prev_selected_t,{gap:.6})");
                Some(format!("select={}", escape(&pick)))
            }
        }
        _ => None,
    }
}

/// เฟรมเรตคงที่ เว้นหรือซ้ำเฟรมสม่ำเสมอ · grid คือช่องเวลาของเฟรมที่เข้ามา
/// เวลาในไฟล์ MKV ปัดเป็นมิลลิวินาที เฟรมที่อยู่กลางระหว่างสองช่องพอดีจึงถูกปัดขึ้นบ้างลงบ้าง ลดครึ่งแล้วได้เฟรม 0 3 4 6 9 ภาพกระตุก (BUGS ข้อ 1132)
/// แบ่งเฟรมเป็นพันส่วน จัดทุกเฟรมกลับลงช่องเดิมก่อน แล้วค่อยเปลี่ยน
fn even(grid: Option<Rational>, rate: Rational) -> String {
    let change = format!("fps=fps={rate}");
    let Some(grid) = grid else { return change };
    let ticks = u64::from(grid.num) * 1000;
    let snap = "setpts=STARTPTS+1000*round((PTS-STARTPTS)/1000)";
    format!("settb={}/{ticks},{snap},{change}", grid.den)
}

#[cfg(test)]
#[path = "pace_tests.rs"]
mod tests;
