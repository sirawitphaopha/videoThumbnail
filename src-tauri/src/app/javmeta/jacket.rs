//! ดูรูปปกด้วยเครต jacket-split ของพี่กันบน crates.io ปกมีสัน ปกไม่มีสัน ปกตั้ง หรือรูปปกติ (BUGS ข้อ 787)
//! ใช้ทุกที่ที่ต้องรู้เรื่องสัน เลือกใบปก ครอปให้เอง เก็บกรอบสัน และตัวช่วยในหน้าครอปละเอียด
use image::{DynamicImage, RgbImage};
use jacket_split::{Confidence, Method, Options, Split};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::autocrop::FRONT_ASPECT;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::open;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    /// ปกกางมีสัน
    Spine,
    /// ปกนอนที่ไม่มีสัน ภาพเดียวทั้งแผ่น
    NoSpine,
    /// ปกตั้งอยู่แล้ว
    Portrait,
    /// รูปปกติ ไม่ใช่ปก
    #[default]
    NotCover,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Level {
    #[default]
    Low,
    Medium,
    High,
}

/// ผลของเครต ตำแหน่งเป็นสัดส่วนของความกว้างรูป
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Look {
    pub kind: Kind,
    pub level: Level,
    /// โอกาสที่ขอบสันทั้งสองข้างถูกภายใน 1 จุด เป็นเปอร์เซ็นต์ · ไม่มีสันเป็น 0
    pub sure: f32,
    /// ขอบซ้ายของสัน · ไม่มีสันเท่ากับ front_x
    pub spine_x: f32,
    /// กรอบที่เครตเสนอ มีสันคือปกหน้า ไม่มีสันคือกรอบปกตั้งชิดขวา นอกนั้นทั้งรูป
    pub front_x: f32,
    pub front_w: f32,
    /// ความชัดของขอบคู่ที่เลือก
    pub score: f32,
    /// ตั้งแต่ 1 ขึ้นไปคือเครตเห็นว่าไม่มีสัน
    pub no_spine: f32,
    /// สัดส่วนจุดที่สีตัดกันแรง ปกมีตัวหนังสือจึงสูง รูปถ่ายต่ำ
    pub density: f32,
}

/// รูปที่ดูแล้ว เก็บรูปไว้ตัดปกหน้าต่อ
pub struct Seen {
    rgb: RgbImage,
    split: Split,
}

/// has_spine ว่างให้เครตตัดสินเอง · คนบอกว่ามีหรือไม่มีสัน ใช้ตามนั้น
pub fn see(img: &DynamicImage, has_spine: Option<bool>) -> Seen {
    let rgb = img.to_rgb8();
    let opts = Options::new()
        .poster_ratio(FRONT_ASPECT)
        .has_spine(has_spine);
    let split = jacket_split::split(&rgb, &opts);
    Seen { rgb, split }
}

impl Seen {
    pub fn look(&self) -> Look {
        let s = &self.split;
        let part = |x: u32| x as f32 / s.width.max(1) as f32;
        Look {
            kind: match s.method {
                Method::Spine => Kind::Spine,
                Method::NoSpine => Kind::NoSpine,
                Method::Portrait => Kind::Portrait,
                // เครตเพิ่มชนิดใหม่ได้ทีหลัง ยังไม่รู้จักถือว่าไม่ใช่ปก ไม่ครอปให้เอง
                _ => Kind::NotCover,
            },
            level: match s.confidence {
                Confidence::High => Level::High,
                Confidence::Medium => Level::Medium,
                _ => Level::Low,
            },
            sure: s.sure,
            spine_x: part(s.spine().map_or(s.front_x0, |(start, _)| start)),
            front_x: part(s.front_x0),
            front_w: part(s.front_x1.saturating_sub(s.front_x0)),
            score: s.score,
            no_spine: s.no_spine,
            density: jacket_split::edge_density(&self.rgb),
        }
    }

    /// เทสตั้งระดับความมั่นใจเอง ภาพวาดจำลองให้เครตลังเลพอดีไม่ได้
    #[cfg(test)]
    pub fn set_level(&mut self, c: Confidence) {
        self.split.confidence = c;
    }

    pub fn size(&self) -> (u32, u32) {
        self.rgb.dimensions()
    }

    /// ปกหน้าที่ตัดแล้ว
    pub fn front(&self) -> DynamicImage {
        DynamicImage::ImageRgb8(jacket_split::crop_front(&self.rgb, &self.split))
    }
}

/// ดูรูปจากไฟล์ เปิดไม่ได้เป็นว่าง
pub fn look_at(path: &str) -> Option<Look> {
    Some(see(&open(path).ok()?, None).look())
}

/// ผลให้ตัวช่วยในหน้าครอปละเอียด
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Help {
    #[serde(flatten)]
    pub look: Look,
    /// ขอบซ้ายของกรอบปกตั้งที่หน้านักแสดงอยู่กลาง · หาเฉพาะรูปที่ไม่มีสัน ไม่เจอเป็นว่าง
    pub face_x: Option<f32>,
    /// ความกว้างของกรอบปกตั้งตามสัดส่วนปกดีวีดี
    pub poster_w: f32,
}

/// ผลของเครตที่เก็บไว้ตอนรับปกใบนี้เข้ามา
fn look_of(app: &AppHandle, path: &str) -> Option<Look> {
    super::covers::read_all(app)
        .into_values()
        .flat_map(|r| r.cands)
        .find(|c| c.path == path)?
        .look
}

/// ตัวช่วยหาสันในหน้าครอปละเอียด ดูอย่างเดียว ไม่แตะปก
/// เคยดูรูปนี้แล้วใช้ผลที่จำไว้ ปกที่ดึงจากเว็บใช้ผลที่เก็บตอนรับเข้ามา ไม่ให้เครตดูซ้ำ (BUGS ข้อ 878)
/// fresh คือคนกดครอปอัตโนมัติ ให้เครตดูรูปใหม่จริง แล้วจำผลใหม่ทับ (BUGS ข้อ 884)
#[tauri::command]
pub async fn jav_jacket_help(
    app: AppHandle,
    path: String,
    has_spine: Option<bool>,
    fresh: Option<bool>,
) -> Result<Help, String> {
    let fresh = fresh.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let memo = super::covers::dir_of(&app)?.join("jacket_help.json");
        if !fresh && let Some(help) = super::jacket_memo::recall(&memo, &path, has_spine) {
            return Ok(help);
        }
        let kept = match has_spine {
            None if !fresh => look_of(&app, &path),
            _ => None,
        };
        let help = help_of(&app, &path, has_spine, kept)?;
        super::jacket_memo::remember(&memo, &path, has_spine, &help);
        Ok(help)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// kept ผลของเครตที่มีอยู่แล้ว · มีสันแล้วไม่ต้องเปิดรูป อ่านแค่ขนาด
fn help_of(
    app: &AppHandle,
    path: &str,
    has_spine: Option<bool>,
    kept: Option<Look>,
) -> Result<Help, String> {
    let poster = |(w, h): (u32, u32)| (h as f32 * FRONT_ASPECT / w.max(1) as f32).clamp(0.01, 1.0);
    if let Some(look) = kept.as_ref().filter(|l| l.kind == Kind::Spine)
        && let Ok(size) = super::covers_url::image_dims(path)
    {
        return Ok(Help {
            look: look.clone(),
            face_x: None,
            poster_w: poster(size),
        });
    }
    let img = open(path)?;
    let look = kept.unwrap_or_else(|| see(&img, has_spine).look());
    let poster_w = poster((img.width(), img.height()));
    let face_x = if look.kind == Kind::Spine {
        None
    } else {
        let proxy = app
            .state::<SettingsStore>()
            .current
            .lock_or_recover()
            .jav_proxy
            .clone();
        super::face::center_of(app, &img, &proxy).map(|c| super::face::window_for(c, poster_w))
    };
    Ok(Help {
        look,
        face_x,
        poster_w,
    })
}

#[cfg(test)]
#[path = "jacket_tests.rs"]
pub(crate) mod tests;
