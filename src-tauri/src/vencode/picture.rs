//! ค่าปรับภาพของงาน encode (BUGS ข้อ 1074 · รายงานข้อ 7.4 8.2 18.6.3 ถึง 18.6.6) · ชนิดฝั่งหน้าจออยู่ src/lib/api/vencode.ts ต้องตรงกันทุกช่อง
//! 🔴 ค่าตั้งต้นทุกช่องแปลว่าปิด ปิดหมดแล้วคำสั่งเหมือนก่อนมีไฟล์นี้ทุกตัวอักษร · ไฟล์คิวกับชุดรุ่นเก่าไม่มีช่องพวกนี้ เปิดได้
//! PictureSpec ไปกับชุดที่บันทึก · Borders กับ Burn เป็นของเรื่องนั้นเรื่องเดียว อยู่ใน EncodeJob
use serde::{Deserialize, Serialize};

use super::choice::{Deint, Fit, PaceMode, Scan};

/// การปรับภาพของชุด
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct PictureSpec {
    /// ความยาวด้านสั้น 0 = เท่าต้นฉบับ ไม่ขยายให้นอกจากเปิด filters.enlarge (ข้อ 18.6.5)
    pub short: u32,
    /// ว่าง = เท่าต้นฉบับ · 9:16 4:5 1:1
    pub aspect: String,
    /// crop ตัดข้าง · pad เติมขอบดำ · blur เติมขอบภาพเบลอ (ข้อ 12.11) ว่าง = crop
    pub aspect_fit: Fit,
    pub filters: PictureFilters,
}

/// ขอบทั้งสี่ด้าน หน่วยจุดภาพ · ใช้ทั้งขอบที่ตัดและขอบที่เติม
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct Borders {
    pub top: u32,
    pub bottom: u32,
    pub left: u32,
    pub right: u32,
}

impl Borders {
    pub fn any(self) -> bool {
        self != Self::default()
    }
    pub fn across(self) -> u32 {
        self.left.saturating_add(self.right)
    }
    pub fn down(self) -> u32 {
        self.top.saturating_add(self.bottom)
    }
}

/// ซับที่ฝังลงภาพ แทร็กในหนังหรือไฟล์นอก (ข้อ 18.6.6)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Burn {
    /// เลขสตรีมของ ffprobe
    Track {
        stream: u64,
    },
    File {
        path: String,
    },
}

/// ตัวกรองที่ไปกับชุด
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct PictureFilters {
    /// ว่าง · deint แก้สลับเส้น · ivtc คืนฟิล์ม · ivtcAnime คืนฟิล์มแบบอนิเมะ (ข้อ 8.2.1)
    pub scan: Scan,
    /// bwdif yadif nnedi
    pub deint: Deint,
    /// แก้สลับเส้นแล้วได้เฟรมเรตสองเท่า
    pub double: bool,
    /// แก้เฉพาะเฟรมที่เป็นภาพสลับเส้น
    pub only_marked: bool,
    pub fps: FpsRule,
    /// lanczos bicubic spline bilinear area
    pub scaler: String,
    pub enlarge: bool,
    pub noise: NoiseRule,
    /// 0 ปิด 1 ถึง 5
    pub deband: u8,
    pub deblock: u8,
    pub sharpen: SharpenRule,
    /// เกลี่ยเฉพาะสี
    pub chroma: u8,
    pub color: ColorAdjust,
    /// ที่อยู่ไฟล์ .cube .3dl ว่างคือไม่ใช้
    pub lut: String,
    /// 0 90 180 270 ตามเข็ม หมุนต่อจากป้ายในไฟล์
    pub rotate: u32,
    /// ว่าง h ซ้ายขวา v บนล่าง ทำหลังหมุน
    pub flip: String,
    /// ขอบดำที่เติมรอบภาพ หน่วยจุดภาพของไฟล์ใหม่
    pub pad: Borders,
    /// วินาทีที่ค่อย ๆ สว่างจากจอดำ
    pub fade_in: f64,
    pub fade_out: f64,
    pub dedup: bool,
    pub deflicker: bool,
    pub deshake: bool,
    pub logo: Option<LogoMark>,
    pub text: Option<TextMark>,
    /// ตัดข้างให้ได้สัดส่วนแล้วเอาส่วนไหน 0 ซ้ายหรือบน 0.5 กลาง 1 ขวาหรือล่าง
    pub aspect_x: f64,
}

impl Default for PictureFilters {
    fn default() -> Self {
        Self {
            scan: Scan::Off,
            deint: Deint::Bwdif,
            double: false,
            only_marked: false,
            fps: FpsRule::default(),
            scaler: "lanczos".into(),
            enlarge: false,
            noise: NoiseRule::default(),
            deband: 0,
            deblock: 0,
            sharpen: SharpenRule::default(),
            chroma: 0,
            color: ColorAdjust::default(),
            lut: String::new(),
            rotate: 0,
            flip: String::new(),
            pad: Borders::default(),
            fade_in: 0.0,
            fade_out: 0.0,
            dedup: false,
            deflicker: false,
            deshake: false,
            logo: None,
            text: None,
            aspect_x: 0.5,
        }
    }
}

impl PictureFilters {
    /// มีตัวไหนเปลี่ยนค่าของจุดภาพหรือจำนวนเฟรม · ไม่นับหมุน กลับด้าน และเติมขอบ ซึ่งดูจากทรงภาพ (filters/shape.rs)
    pub fn any(&self) -> bool {
        [
            self.scan != Scan::Off,
            self.fps.mode != PaceMode::Off,
            !self.noise.kind.is_empty(),
            !self.sharpen.kind.is_empty(),
            self.deband.max(self.deblock).max(self.chroma) > 0,
            self.color != ColorAdjust::default(),
            !self.lut.trim().is_empty(),
            self.fade_in > 0.0 || self.fade_out > 0.0,
            self.dedup || self.deflicker || self.deshake,
            self.logo.is_some() || self.text.is_some(),
        ]
        .contains(&true)
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct FpsRule {
    /// ว่าง · cfr คงที่ · cap ไม่เกินเท่านี้ · smooth แทรกเฟรมใหม่ให้ลื่น
    pub mode: PaceMode,
    /// เศษส่วน เช่น 24000/1001
    pub value: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct NoiseRule {
    /// ว่าง hqdn3d nlmeans bm3d
    pub kind: String,
    /// 1 ถึง 5
    pub level: u8,
}

impl Default for NoiseRule {
    fn default() -> Self {
        Self {
            kind: String::new(),
            level: 2,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct SharpenRule {
    /// ว่าง unsharp cas
    pub kind: String,
    /// 1 ถึง 5
    pub level: u8,
}

impl Default for SharpenRule {
    fn default() -> Self {
        Self {
            kind: String::new(),
            level: 2,
        }
    }
}

/// ทุกช่อง -100 ถึง 100 · 0 คือไม่แตะ
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct ColorAdjust {
    pub brightness: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub gamma: f64,
    /// บวกคืออุ่นขึ้น ลบคือเย็นลง
    pub temperature: f64,
    /// แดง เขียว น้ำเงินของส่วนมืด ส่วนกลาง ส่วนสว่าง
    pub shadows: [f64; 3],
    pub mids: [f64; 3],
    pub highs: [f64; 3],
    pub gray: bool,
}

/// โลโก้ที่วางทับภาพ
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct LogoMark {
    pub path: String,
    /// tl tr bl br center
    pub corner: String,
    /// ความกว้างเป็นเปอร์เซ็นต์ของความกว้างภาพ
    pub size: f64,
    /// 0 ใส 1 ทึบ
    pub alpha: f64,
}

impl Default for LogoMark {
    fn default() -> Self {
        Self {
            path: String::new(),
            corner: "br".into(),
            size: 10.0,
            alpha: 1.0,
        }
    }
}

/// ข้อความหรือรหัสเวลาที่เขียนทับภาพ
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct TextMark {
    pub value: String,
    /// tl tr bl br center
    pub corner: String,
    /// ความสูงตัวหนังสือเป็นเปอร์เซ็นต์ของความสูงภาพ
    pub size: f64,
    /// เวลาในต้นฉบับเดินไปกับภาพ
    pub timecode: bool,
}

impl Default for TextMark {
    fn default() -> Self {
        Self {
            value: String::new(),
            corner: "tl".into(),
            size: 5.0,
            timecode: false,
        }
    }
}

#[cfg(test)]
#[path = "picture_tests.rs"]
mod tests;
