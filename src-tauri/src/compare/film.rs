//! หนังหนึ่งไฟล์เท่าที่หน้าเทียบเฟรมต้องรู้ (แผน encode ชั้น 4.1) · อ่านด้วย vencode/source.rs ตัวเดียวกับคิว encode
use std::path::PathBuf;
use std::sync::Arc;

use super::Size;
use crate::grab::hdr::ColorInfo;
use crate::vencode::source::SourceInfo;

/// ไฟล์ที่ไม่บอกเฟรมเรต ถือว่าเท่าหนังทั่วไป
const USUAL_FPS: f64 = 24_000.0 / 1001.0;

/// เฟรมของไฟล์นี้ที่แสดงภาพเดียวกับเฟรมของต้นฉบับอยู่หลังกี่วินาที · base กับ own หนึ่งเฟรมนานกี่วินาที
/// เพิ่มเฟรมแล้วเฟรมที่เวลาใกล้สุดอาจยังเป็นภาพก่อนหน้า จึงเล็งกลางช่วงที่ภาพนั้นขึ้นจอ
pub fn lag(base: f64, own: f64) -> f64 {
    if same_pace(base, own) {
        0.0
    } else {
        (base - own).max(0.0) / 2.0
    }
}

/// เผื่อ MKV ปัดเวลาครึ่งมิลลิวินาที · มากกว่านี้ไฟล์ 50 เฟรมที่ช่องแรกของภาพมาก่อนเวลาจริงได้ภาพก่อนหน้า
const ROUND: f64 = 0.0008;

/// เวลาในไฟล์นี้ที่ได้ภาพเดียวกับเฟรมของต้นฉบับ เลื่อนจากเวลาเดียวกันกี่วินาที
/// ต้นฉบับถี่กว่าก็ต้องเลื่อน เฟรมหนึ่งของไฟล์นี้อยู่บนจอหลายช่องของต้นฉบับ ช่องท้าย ๆ เวลาใกล้เฟรมถัดไปแล้ว
pub fn shift(base: f64, own: f64) -> f64 {
    if same_pace(base, own) || own < base {
        lag(base, own)
    } else {
        -(own - base) / 2.0 - ROUND
    }
}

pub fn same_pace(a: f64, b: f64) -> bool {
    (a - b).abs() < a * 0.01
}

#[derive(Clone, Debug)]
pub struct Film {
    pub path: PathBuf,
    pub info: Arc<SourceInfo>,
}

impl Film {
    pub fn new(info: Arc<SourceInfo>) -> Self {
        Self {
            path: PathBuf::from(&info.path),
            info,
        }
    }

    /// หนึ่งเฟรมนานกี่วินาที
    pub fn beat(&self) -> f64 {
        1.0 / self.fps()
    }

    pub fn fps(&self) -> f64 {
        let fps = self.info.video.fps;
        if fps.is_finite() && fps > 0.0 {
            fps
        } else {
            USUAL_FPS
        }
    }

    /// เวลาของเฟรมแรก ไฟล์ทีวีกับไฟล์ที่ตัดมาเสียงมาก่อนภาพได้
    pub fn first(&self) -> f64 {
        (self.info.video.first - self.info.start).max(0.0)
    }

    /// แผ่น DVD กับ .mpg ไม่บอกเวลาของทุกเฟรม ข้ามเฟรมหรือกระโดดไปกลางเรื่องแล้วเวลาที่ได้เป็นค่าที่ ffmpeg เดา
    pub fn untimed(&self) -> bool {
        self.info.container == "mpeg"
    }

    pub fn duration(&self) -> f64 {
        self.info.duration
    }

    /// ช่วงที่มีภาพของงานที่ตัดไว้ ไม่ได้ตัดคือทั้งเรื่อง
    pub fn reach(&self, cut: Option<[f64; 2]>) -> [f64; 2] {
        let [from, to] = cut.unwrap_or([0.0, f64::INFINITY]);
        [from.max(self.first()), to.min(self.duration())]
    }

    /// ป้ายในไฟล์บอกให้หมุนตะแคง
    fn turned(&self) -> bool {
        self.info.video.rotation % 180 != 0
    }

    /// ขนาดที่เก็บในไฟล์ หลังหมุนตามป้าย
    pub fn size(&self) -> Size {
        let v = &self.info.video;
        if self.turned() {
            Size {
                width: v.height,
                height: v.width,
            }
        } else {
            Size {
                width: v.width,
                height: v.height,
            }
        }
    }

    /// ขนาดหลังยืดจุดภาพให้เป็นจัตุรัส ยืดด้านเดียวไม่ย่อ แบบเดียวกับภาพเฟรมที่บันทึก (grab/calc.rs full_filter)
    pub fn square(&self) -> Size {
        let Size { width, height } = self.size();
        let ratio = self.info.video.sar.split_once(':').and_then(|(a, b)| {
            let (a, b): (f64, f64) = (a.parse().ok()?, b.parse().ok()?);
            (a > 0.0 && b > 0.0).then_some(a / b)
        });
        let ratio = match ratio {
            Some(ratio) if self.turned() => 1.0 / ratio,
            Some(ratio) => ratio,
            None => 1.0,
        };
        let longer = |side: u32, by: f64| (f64::from(side) * by).round() as u32;
        if ratio > 1.0 {
            Size {
                width: longer(width, ratio),
                height,
            }
        } else {
            Size {
                width,
                height: longer(height, 1.0 / ratio),
            }
        }
    }

    /// ป้ายสีแบบที่ตัวแปลงสีของภาพเฟรมใช้
    pub fn color(&self) -> ColorInfo {
        let v = &self.info.video;
        ColorInfo {
            transfer: v.transfer.clone(),
            primaries: v.primaries.clone(),
            matrix: v.matrix.clone(),
            range: v.range.clone(),
            bits: u32::from(v.bits),
            hdr: matches!(v.transfer.as_str(), "smpte2084" | "arib-std-b67"),
            deep: v.bits > 8,
            width: v.width,
            height: v.height,
        }
    }

    pub fn name(&self) -> &str {
        &self.info.name
    }
}
