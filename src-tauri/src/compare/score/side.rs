//! ภาพข้างหนึ่งก่อนปรับให้เท่ากัน เปิดยังไง กรองยังไง สีแบบไหน และเวลาตรงกับอีกข้างยังไง (แผน encode ชั้น 4.2)
//! ข้างหนึ่งเป็นไฟล์หนังเปล่า ๆ ได้ หรือเป็นต้นฉบับที่ผ่านกราฟตัวกรองของงาน encode มาแล้ว (vencode/lab/reference.rs)
//! 🔴 เวลาของทั้งสองข้างนับจากเฟรมแรกที่จะเทียบ · เลขเฟรมใช้จับคู่ไม่ได้ ไฟล์ที่เฟรมขาดหนึ่งเฟรมจะเลื่อนไปทั้งเรื่อง
use std::ffi::OsString;
use std::path::Path;

use super::super::Size;
use super::super::film::{lag, same_pace};
use super::Film;
use crate::grab::hdr::{ColorInfo, guess_matrix};
use crate::vencode::source::VideoTrack;
use crate::video::seek::open_at;

/// หน่วยเวลาหลังจัดนาฬิกา · อ่านเวลาเป็นจำนวนเต็มของหน่วยนี้ เวลาแบบทศนิยมที่ ffmpeg พิมพ์เหลือหกหลัก ท้ายหนังคลาดได้หลายเฟรม
pub const TICKS: f64 = 90_000.0;
/// เลื่อนทุกเวลาไปข้างหน้าเท่านี้วินาที เฟรมแรกที่ปัดเศษแล้วติดลบจะได้ไม่ถูกทิ้ง
const AHEAD: f64 = 1.0;
/// เฟรมที่ห่างจากจุดที่จะวัดไม่เกินเท่านี้ของหนึ่งเฟรมผ่านไปให้จับคู่
const NEAR: f64 = 0.55;

/// วัดเฟรมไหนบ้าง · ทำ run เฟรมติดกันแล้วข้ามไป จนรวมแล้วได้หนึ่งในทุก every เฟรม
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Take {
    pub every: usize,
    pub run: usize,
}

impl Take {
    pub const ALL: Self = Self { every: 1, run: 1 };

    pub fn one_in(every: usize) -> Self {
        Self { every, run: 1 }
    }

    /// ข้ามไปกี่เฟรมก่อนหยิบเฟรมแรก · ไฟล์ลองเริ่มด้วยเฟรมหลักซึ่งชัดกว่าเฟรมอื่น ฉากสองวินาทีของ 4K วัดแค่สามเฟรม
    /// หยิบเฟรมแรกด้วยแล้วหนึ่งในสามเป็นเฟรมหลัก คะแนนสูงกว่าทั้งเรื่องจริง (AUDIT encode ข้อ 46)
    /// XPSNR วัดเป็นชุดเฟรมติดกัน ชุดแรกต้องเริ่มที่ต้นไฟล์จึงไม่ข้าม
    fn skip(self) -> usize {
        if self.run == 1 { self.every / 2 } else { 0 }
    }
}

/// แสงของภาพ
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Light {
    Sdr,
    Pq,
    Hlg,
}

impl Light {
    pub fn is_hdr(self) -> bool {
        self != Self::Sdr
    }

    pub fn title(self) -> &'static str {
        match self {
            Self::Sdr => "ภาพธรรมดา",
            Self::Pq => "HDR แบบ PQ",
            Self::Hlg => "HDR แบบ HLG",
        }
    }
}

/// อ่านค่าในไฟล์เป็นสียังไง ชื่อแบบที่ ffmpeg กับ zscale ใช้ร่วมกัน
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Paint {
    pub matrix: String,
    pub primaries: String,
    pub transfer: String,
    /// ค่าดำถึงขาวเต็มช่วง
    pub full: bool,
}

const MATRICES: [&str; 7] = [
    "bt709",
    "bt2020nc",
    "bt2020c",
    "smpte170m",
    "bt470bg",
    "smpte240m",
    "fcc",
];
const PRIMARIES: [&str; 9] = [
    "bt709",
    "bt2020",
    "smpte170m",
    "bt470bg",
    "bt470m",
    "smpte240m",
    "film",
    "smpte431",
    "smpte432",
];
const TRANSFERS: [&str; 11] = [
    "bt709",
    "smpte2084",
    "arib-std-b67",
    "smpte170m",
    "smpte240m",
    "bt470bg",
    "bt470m",
    "bt2020-10",
    "bt2020-12",
    "iec61966-2-1",
    "iec61966-2-4",
];

impl Paint {
    /// ภาพ RGB ช่วงเต็มของจอธรรมดา
    pub fn screen() -> Self {
        Self {
            matrix: "gbr".into(),
            primaries: "bt709".into(),
            transfer: "bt709".into(),
            full: true,
        }
    }

    /// ไม่ติดป้ายหรือป้ายแปลก เดาแบบเดียวกับตัวเล่น
    pub fn of(video: &VideoTrack) -> Self {
        let known = |name: &str, all: &[&str]| all.contains(&name).then(|| name.to_string());
        let matrix = if video.chroma == "rgb" {
            "gbr".into()
        } else {
            known(&video.matrix, &MATRICES).unwrap_or_else(|| {
                let size = ColorInfo {
                    width: video.width,
                    height: video.height,
                    ..ColorInfo::default()
                };
                match guess_matrix(&size) {
                    "bt709" => "bt709".into(),
                    _ => "smpte170m".into(),
                }
            })
        };
        let natural = match matrix.as_str() {
            "bt2020nc" | "bt2020c" => "bt2020",
            sd @ ("smpte170m" | "bt470bg" | "smpte240m") => sd,
            _ => "bt709",
        };
        Self {
            primaries: known(&video.primaries, &PRIMARIES).unwrap_or_else(|| natural.into()),
            transfer: known(&video.transfer, &TRANSFERS).unwrap_or_else(|| "bt709".into()),
            full: video.range == "pc" || video.chroma == "rgb",
            matrix,
        }
    }

    pub fn light(&self) -> Light {
        match self.transfer.as_str() {
            "smpte2084" => Light::Pq,
            "arib-std-b67" => Light::Hlg,
            _ => Light::Sdr,
        }
    }

    pub fn range(&self) -> &'static str {
        if self.full { "pc" } else { "tv" }
    }
}

#[derive(Clone, Debug)]
pub struct Side {
    /// ตัวเลือกของ ffmpeg จนครบทุก -i ของข้างนี้
    pub input: Vec<OsString>,
    /// สตรีมภาพในไฟล์แรกของข้างนี้
    pub stream: String,
    /// ตัวกรองที่ภาพต้องผ่านก่อน ว่างคือไม่มี
    pub graph: String,
    pub size: Size,
    /// ความกว้างของหนึ่งจุดภาพเทียบกับความสูง
    pub sar: f64,
    pub paint: Paint,
    /// ไฟล์บอกตารางสีเอง ไม่ได้เดา
    pub named: bool,
    /// เกิน 8 บิต
    pub deep: bool,
    /// หนึ่งเฟรมนานกี่วินาที
    pub beat: f64,
    /// เวลาที่ออกจากกราฟ + ค่านี้ = เวลานับจากเฟรมแรกที่จะเทียบ
    pub zero: f64,
}

impl Side {
    /// ไฟล์หนังตั้งแต่เฟรมที่เวลา from ของไฟล์นี้ นานกี่วินาที เฟรมนั้นคือเวลา 0
    pub fn of_film(tools: &Path, film: &Film, from: f64, seconds: f64) -> Self {
        // เปิดก่อนครึ่งเฟรม เวลาที่ปัดเศษไม่ทำให้เฟรมแรกหลุด
        let open = (from - film.beat() / 2.0).max(0.0);
        let mut input: Vec<OsString> = vec![];
        if open > film.first() {
            let seek = open_at(tools, &film.path, open);
            input.extend(seek.into_iter().map(OsString::from));
        }
        let skipped = if input.is_empty() { 0.0 } else { open };
        input.extend([
            "-t".into(),
            format!("{:.6}", from - skipped + seconds).into(),
        ]);
        input.extend(["-i".into(), film.path.clone().into()]);
        let video = &film.info.video;
        let square = film.square();
        let size = film.size();
        Self {
            input,
            stream: "V:0".into(),
            graph: String::new(),
            size,
            sar: f64::from(square.width) / f64::from(size.width.max(1)) * f64::from(size.height)
                / f64::from(square.height.max(1)),
            paint: Paint::of(video),
            named: MATRICES.contains(&video.matrix.as_str()) || video.chroma == "rgb",
            deep: video.bits > 8,
            beat: film.beat(),
            zero: skipped - from,
        }
    }

    /// ข้างนี้เปิดกี่ไฟล์
    pub fn files(&self) -> usize {
        self.input.iter().filter(|word| *word == "-i").count()
    }

    /// สายของข้างนี้ในกราฟ · first เลขไฟล์แรกของข้างนี้ในคำสั่ง
    pub fn chain(&self, first: usize, tail: &str) -> String {
        let own = if self.graph.is_empty() {
            String::new()
        } else {
            format!("{},", self.graph)
        };
        format!("[{first}:{}]{own}{tail}", self.stream)
    }

    fn same_pace(&self, other: &Self) -> bool {
        same_pace(self.beat, other.beat)
    }

    /// เฟรมของข้างนี้ที่แสดงภาพเดียวกับเฟรมของ base อยู่หลังกี่วินาที
    pub fn lag(&self, base: &Self) -> f64 {
        lag(base.beat, self.beat)
    }

    /// ห่างกันได้แค่ไหนยังเป็นเฟรมเดียวกัน
    pub fn reach(&self, other: &Self) -> f64 {
        self.beat.min(other.beat) * 0.5
    }

    /// จัดนาฬิกาให้เฟรมคู่กันได้เวลาเดียวกัน และเหลือเฉพาะเฟรมที่จะวัด ไม่ต้องแปลงสีของเฟรมที่ข้าม · lag ของข้างนี้
    pub fn clock(&self, other: &Self, lag: f64, take: Take) -> String {
        let step = self.beat.max(other.beat);
        let half = step / 2.0;
        let near = self.beat.min(other.beat) * NEAR;
        // เวลานับจากครึ่งเฟรมก่อนเฟรมแรกที่เทียบ ไม่ติดลบ
        let since = self.zero - lag + half;
        let mut keep = vec![];
        if take.every > 1 {
            let round = step * (take.every * take.run) as f64;
            let last = half + step * (take.run - 1) as f64 + near;
            // บวกให้ครบรอบก่อนลบ mod ของค่าติดลบใน ffmpeg ติดลบด้วย
            let since = since + round - step * take.skip() as f64;
            keep.push(format!("lte(mod(t+{since:.6},{round:.6}),{last:.6})"));
        }
        if !self.same_pace(other) {
            keep.push(format!(
                "lte(abs(mod(t+{since:.6},{step:.6})-{half:.6}),{near:.6})"
            ));
        }
        let pick = if keep.is_empty() {
            String::new()
        } else {
            format!("select='{}',", keep.join("*"))
        };
        let shift = ((self.zero - lag + AHEAD) * TICKS).round();
        format!("{pick}settb=1/{TICKS},setpts=PTS+{shift}")
    }

    /// ปัดเวลาลงช่อง ต่อท้าย clock · ตัวจับคู่ใน ffmpeg ทิ้งเฟรมท้ายเมื่ออีกข้างจบก่อนแม้เสี้ยวมิลลิวินาที เวลาจึงต้องเท่ากันพอดี
    /// เฟรมเรตเท่ากันใช้ช่องหนึ่งในสี่เฟรม ไฟล์ที่เฟรมเรตแปรผันเฟรมที่ชิดกันจะได้ไม่ลงช่องเดียวกัน
    pub fn snap(&self, other: &Self) -> String {
        let step = self.beat.max(other.beat) * TICKS;
        let slot = if self.same_pace(other) {
            step / 4.0
        } else {
            step
        };
        let ahead = AHEAD * TICKS;
        format!("setpts=round(round((PTS-{ahead})/{slot:.6})*{slot:.6})+{ahead}")
    }
}

/// เวลานับจากเฟรมแรกที่เทียบ จากช่อง pts ที่ ffmpeg พิมพ์หลังจัดนาฬิกา
pub fn time_of(pts: &str) -> Option<f64> {
    Some(pts.parse::<f64>().ok()? / TICKS - AHEAD)
}

#[cfg(test)]
#[path = "side_tests.rs"]
mod tests;
