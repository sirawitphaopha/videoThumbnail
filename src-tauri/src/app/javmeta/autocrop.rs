//! กรอบปกตั้งของปกหนังผู้ใหญ่ (BUGS ข้อ 370.6 787)
//! เครต jacket-split บอกว่าปกมีสันไหมและปกหน้าเริ่มตรงไหน (jacket.rs) ไฟล์นี้ตัดสินว่าจะครอปให้เองและมั่นใจแค่ไหน
//! ปกไม่มีสันหรือรูปปกติ ไม่ครอป ไม่มั่นใจ จึงไม่จับคู่ให้เอง (พี่กัน "ถ้าไม่มีสัน มันจะไม่จับคู่เเละครอป" BUGS ข้อ 785.1)
//! และเก็บที่จำตามค่ายกับคำตอบที่คนครอปเอง

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use image::DynamicImage;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::jacket::{Kind, Level, Seen};
use crate::app::lock::LockExt;
use crate::media::imghash::compare;

/// สัดส่วนกว้างต่อสูงของปกหน้าดีวีดี
pub const FRONT_ASPECT: f32 = 0.705;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CropGuess {
    /// ขอบซ้ายกับความกว้างของกรอบปกตั้ง เป็นสัดส่วนของความกว้างรูป
    pub x: f32,
    pub w: f32,
    /// spine ตัดตามสัน · noSpine ปกไม่มีสัน · notCover รูปปกติ · portrait ปกตั้งอยู่แล้ว · square รูปเกือบจัตุรัส
    pub method: String,
    pub confident: bool,
    /// เปอร์เซ็นต์ที่เครตมั่นใจว่าขอบสันถูก
    pub score: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LabelMemory {
    pub x: f32,
    pub w: f32,
    pub hits: u32,
    pub misses: u32,
}

static LOCK: Mutex<()> = Mutex::new(());

fn memory_file(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_crop_memory.json"))
}

pub fn memory_all(app: &AppHandle) -> BTreeMap<String, LabelMemory> {
    memory_file(app)
        .map(|p| super::jsonfile::read_or_default(&p))
        .unwrap_or_default()
}

/// จดผลครอปของค่ายนี้ · ok คือคนยืนยันหรือเทียบปกเล็กแล้วตรง · ไม่ ok คือคนขยับกรอบไปจากที่ระบบเดา
pub fn memory_record(app: &AppHandle, label: &str, x: f32, w: f32, ok: bool) {
    // ชื่อค่ายว่างหรือกรอบเพี้ยนไม่จด (Gemini ชี้ BUGS ข้อ 568)
    let key = label.trim().to_ascii_uppercase();
    if key.is_empty()
        || !x.is_finite()
        || !w.is_finite()
        || !(0.0..=1.0).contains(&x)
        || !(0.01..=1.0).contains(&w)
    {
        return;
    }
    let Some(path) = memory_file(app) else { return };
    let _one = LOCK.lock_or_recover();
    // บันทึกแบบปลอดภัย อ่านไฟล์เดิมไม่ได้ไม่ทับ (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
    let _ = super::jsonfile::update::<BTreeMap<String, LabelMemory>>(&path, |all| {
        let m = all.entry(key).or_default();
        if ok {
            // เฉลี่ยถ่วงตามจำนวนครั้ง ตำแหน่งนิ่งขึ้นเรื่อย ๆ · ครั้งแรกใช้ค่านี้ตรง ๆ
            let n = m.hits as f32;
            if m.hits == 0 {
                m.x = x;
                m.w = w;
            } else {
                m.x = (m.x * n + x) / (n + 1.0);
                m.w = (m.w * n + w) / (n + 1.0);
            }
            m.hits += 1;
        } else {
            m.misses += 1;
            m.x = x;
            m.w = w;
        }
    });
}

/// นับว่าระบบเดาพลาดสำหรับค่ายนี้ ไม่เปลี่ยนตำแหน่งที่จำ
pub fn memory_miss(app: &AppHandle, label: &str) {
    let key = label.trim().to_ascii_uppercase();
    if key.is_empty() {
        return;
    }
    let Some(path) = memory_file(app) else { return };
    let _one = LOCK.lock_or_recover();
    let _ = super::jsonfile::update::<BTreeMap<String, LabelMemory>>(&path, |all| {
        all.entry(key).or_default().misses += 1;
    });
}

/// คำตอบที่ถูกที่คนครอปเองหรือกดยืนยัน เก็บเป็นจุดภาพของรูปจริง ไว้วัดตัวครอปอัตโนมัติทุกครั้งที่แก้ (BUGS ข้อ 382 พี่กัน "ข้อมูลการครอปนี้เธอสามารถเอาไปเรียรู้ได้")
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CropTruth {
    pub code: String,
    pub file: String,
    pub width: u32,
    pub height: u32,
    pub x_px: u32,
    pub w_px: u32,
    /// manual ครอปเอง · confirmed กดยืนยันกรอบที่ระบบเดา
    pub source: String,
    pub guess_method: String,
    pub guess_x_px: u32,
    pub at: u64,
}

pub fn truth_record(app: &AppHandle, mut t: CropTruth) {
    t.code = t.code.trim().to_ascii_uppercase();
    if t.code.is_empty() {
        return;
    }
    let Some(path) = app
        .path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_crop_truth.json"))
    else {
        return;
    };
    let _one = LOCK.lock_or_recover();
    let _ = super::jsonfile::update::<BTreeMap<String, CropTruth>>(&path, |all| {
        all.insert(t.code.clone(), t);
    });
}

/// ระยะห่างจากที่จำของค่ายที่ยังนับว่าตรงกัน ราว 5 จุดจาก 800
const NEAR_MEMORY: f32 = 0.006;

/// กรอบปกตั้งของรูปที่ดูแล้ว · small คือปกเล็กของเว็บที่มีแต่ปกหน้า · mem คือที่จำของค่ายนี้
/// เครตมั่นใจ 95% ขึ้นไปใช้เลย · 80 ถึง 95% ต้องมีที่จำของค่ายหรือปกเล็กยืนยัน · ต่ำกว่านั้นให้คนตรวจ
pub fn guess(seen: &Seen, small: &[DynamicImage], mem: Option<&LabelMemory>) -> CropGuess {
    let look = seen.look();
    if look.kind != Kind::Spine {
        let (w, h) = seen.size();
        let method = match look.kind {
            Kind::NoSpine => "noSpine",
            _ if w * 5 > h * 4 && w <= h => "square",
            Kind::Portrait => "portrait",
            _ => "notCover",
        };
        return CropGuess {
            w: 1.0,
            method: method.into(),
            ..Default::default()
        };
    }
    let remembered = || {
        mem.is_some_and(|m| {
            m.hits >= 2 && m.hits > m.misses && (look.front_x - m.x).abs() <= NEAR_MEMORY
        })
    };
    let same_front = || {
        let front = seen.front();
        small
            .iter()
            .any(|s| compare(&front, s).verdict != "different")
    };
    CropGuess {
        x: look.front_x,
        w: look.front_w,
        method: "spine".into(),
        confident: match look.level {
            Level::High => true,
            Level::Medium => remembered() || same_front(),
            Level::Low => false,
        },
        score: look.sure,
    }
}

#[cfg(test)]
#[path = "autocrop_tests.rs"]
mod tests;
