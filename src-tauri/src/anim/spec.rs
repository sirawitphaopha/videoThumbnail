//! ค่าที่ตั้งของภาพเคลื่อนไหว (BUGS ข้อ 1113) · ชนิดฝั่งหน้าจออยู่ src/lib/api/anim.ts ต้องตรงกันทุกช่อง
//! ค่าที่อยู่นอกเพดานตอบเป็นข้อผิดพลาดพร้อมบอกเพดาน หน้าจอกันไว้ก่อนแล้ว ที่นี่เป็นด่านสุดท้าย · ค่าเฉพาะของแต่ละเครื่องมือ (motion lossy effort bits) บีบให้อยู่ในช่วงตอนเขียนคำสั่ง
use serde::{Deserialize, Serialize};

use super::limits::limits;
use crate::vencode::picture::{Borders, Burn, PictureSpec};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    #[default]
    Gif,
    Webp,
    Avif,
}

impl Kind {
    pub fn ext(self) -> &'static str {
        match self {
            Self::Gif => "gif",
            Self::Webp => "webp",
            Self::Avif => "avif",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Gif => "GIF",
            Self::Webp => "WebP",
            Self::Avif => "AVIF",
        }
    }

    /// เก็บสีครึ่งความละเอียด ทั้งสองด้านต้องเป็นเลขคู่
    pub fn needs_even(self) -> bool {
        self != Self::Gif
    }
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Play {
    #[default]
    Forward,
    Back,
    /// ไปแล้วกลับ
    Bounce,
}

impl Play {
    /// จำนวนเฟรมในไฟล์ เมื่อช่วงนั้นมี once เฟรม · ไปแล้วกลับไม่ซ้ำเฟรมปลายทั้งสอง วนรอบถัดไปจึงไม่ค้าง
    pub fn frames(self, once: u64) -> u64 {
        match self {
            Self::Bounce if once > 2 => once * 2 - 2,
            _ => once,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FpsMode {
    #[default]
    Half,
    Same,
    Own,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct FpsWish {
    pub mode: FpsMode,
    /// ใช้เมื่อ mode เป็น own
    pub value: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AnimSpec {
    pub kind: Kind,
    /// วินาทีนับจากต้นไฟล์ แบบเดียวกับช่วงตัดของ encode
    pub from: f64,
    /// เวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย
    pub to: f64,
    pub width: u32,
    pub fps: FpsWish,
    /// 0 วนตลอด นอกนั้นคือจำนวนรอบที่เล่นทั้งหมด
    #[serde(rename = "loop")]
    pub rounds: u16,
    pub speed: f64,
    pub play: Play,
    /// 1 ถึง 100
    pub quality: u32,
    /// 2 ถึง 256 เฉพาะ GIF
    pub colors: u32,
    /// ชื่อของ paletteuse ว่างคือให้ gifski ไล่สีเอง
    pub dither: String,
    /// ของ gifski ไม่เกินคุณภาพรวม
    pub motion: u32,
    pub lossy: u32,
    /// เฉพาะ WebP
    pub lossless: bool,
    /// 8 หรือ 10 เฉพาะ AVIF
    pub bits: u8,
    /// มากคือช้าแต่เล็ก · GIF 0 ถึง 2 WebP 0 ถึง 6 AVIF 0 ถึง 13
    pub effort: u32,
    pub picture: PictureSpec,
    pub crop: Option<Borders>,
    pub burn: Option<Burn>,
    /// 0 ไม่จำกัด · 1 KB เท่ากับ 1,024 ไบต์
    pub max_kb: u64,
}

impl Default for AnimSpec {
    fn default() -> Self {
        Self {
            kind: Kind::Gif,
            from: 0.0,
            to: 0.0,
            width: 640,
            fps: FpsWish::default(),
            rounds: 0,
            speed: 1.0,
            play: Play::Forward,
            quality: 90,
            colors: MOST_COLORS,
            dither: String::new(),
            motion: 100,
            lossy: 100,
            lossless: false,
            bits: 8,
            effort: 1,
            picture: PictureSpec::default(),
            crop: None,
            burn: None,
            max_kb: 0,
        }
    }
}

pub const MOST_COLORS: u32 = 256;

/// วิธีไล่สีของ paletteuse ที่หน้าจอให้เลือก · ข้อความนี้ไปอยู่ในกราฟของ ffmpeg รับเฉพาะชื่อในรายการ
const DITHERS: [&str; 9] = [
    "none",
    "sierra2_4a",
    "floyd_steinberg",
    "sierra2",
    "sierra3",
    "burkes",
    "atkinson",
    "heckbert",
    "bayer",
];

impl AnimSpec {
    /// ความยาวของไฟล์ที่จะได้ วินาที
    pub fn played(&self) -> f64 {
        let once = (self.to - self.from) / self.speed;
        if self.play == Play::Bounce {
            once * 2.0
        } else {
            once
        }
    }

    /// ค่าที่ทำไม่ได้ตอบเหตุผล
    pub fn check(&self) -> Result<(), String> {
        let caps = limits()?;
        let known = |v: f64| v.is_finite();
        if !(known(self.from) && known(self.to)) || self.from < 0.0 || self.to <= self.from {
            return Err("ช่วงของหนังไม่ถูกต้อง จุดจบต้องอยู่หลังจุดเริ่ม".into());
        }
        let speed = caps.speed.least..=caps.speed.most;
        if !speed.contains(&self.speed) {
            return Err(format!(
                "ความเร็วตั้งได้ {} ถึง {} เท่า",
                caps.speed.least, caps.speed.most
            ));
        }
        let (long, most) = (self.played(), caps.seconds.most);
        // เวลาในไฟล์ปัดเป็นมิลลิวินาที ช่วงที่ยาวพอดีเพดานต้องผ่าน
        if long > most + 0.05 {
            return Err(format!(
                "ภาพเคลื่อนไหวยาวได้ไม่เกิน {most} วินาที ช่วงนี้ทำแล้วยาว {long:.1} วินาที"
            ));
        }
        if self.width < caps.width.least {
            return Err(format!("ความกว้างต้องไม่ต่ำกว่า {} จุด", caps.width.least));
        }
        if !(1..=100).contains(&self.quality) {
            return Err("คุณภาพตั้งได้ 1 ถึง 100".into());
        }
        if !(2..=MOST_COLORS).contains(&self.colors) {
            return Err(format!("จำนวนสีของ GIF ตั้งได้ 2 ถึง {MOST_COLORS}"));
        }
        if !self.dither.is_empty() && !DITHERS.contains(&self.dither.as_str()) {
            return Err(format!("ไม่รู้จักวิธีไล่สี {}", self.dither));
        }
        Ok(())
    }

    /// ขนาดที่จำกัด ไบต์
    pub fn limit(&self) -> Option<u64> {
        (self.max_kb > 0).then(|| self.max_kb.saturating_mul(1024))
    }
}

#[cfg(test)]
#[path = "spec_tests.rs"]
mod tests;
