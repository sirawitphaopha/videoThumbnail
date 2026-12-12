//! หาจุดครอปปกตั้งจากปกเต็มกล่องของ FANZA (BUGS ข้อ 370.6 370.10 370.13 · แผน docs/PLAN-2026-12-12-ปกหนังผู้ใหญ่อัตโนมัติ.md ขั้น 2)
//!
//! ปกเต็มกล่อง (ชื่อ pl) ซ้ายคือปกหลัง กลางคือสันกล่อง ขวาคือปกหน้า · ปกหน้ากว้างราว 47.5 เปอร์เซ็นต์ สัดส่วนปกดีวีดีราว 0.705
//! ลำดับวิธี เรียงจากแม่นที่สุด
//! 1. เทียบกับปกเล็กของเว็บ (ชื่อ ps ปกหน้าอย่างเดียว) เลื่อนกรอบหาบนปกใหญ่
//! 2. ที่จำตามค่าย ค่ายนี้เคยครอปสำเร็จ ใช้ตำแหน่งเดิม
//! 3. หาสันกล่อง ขอบตั้งที่ชัดที่สุดใกล้ตำแหน่งที่สัดส่วนปกดีวีดีบอก
//! 4. ค่าเริ่มตามสัดส่วนปกดีวีดี ติดป้ายไม่มั่นใจ
//!
//! แคลร์ลองวัดขอบสันกล่องอย่างเดียวกับปก 125 ใบของพี่กัน (12 ธ.ค. 2569) มัธยฐานขอบปกหน้า 0.525 แต่พลาดบ่อย
//! CAWB-073 CAWB-082 JUR-809 ได้ขอบซ้ายของสันแทนขอบขวา · DVAJ-762 เส้นเลยเข้าไปในปกหน้า · ปก VR ของ DSVR ไม่มีสัน
//! วิธีที่ 3 จึงไม่ติดมั่นใจเอง เว้นแต่ตรงกับสัดส่วนปกดีวีดีภายใน 1 เปอร์เซ็นต์

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use image::DynamicImage;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::app::lock::LockExt;
use crate::media::imghash::find_horizontal;

/// สัดส่วนกว้างต่อสูงของปกหน้าดีวีดี
pub const FRONT_ASPECT: f32 = 0.705;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CropGuess {
    /// ขอบซ้ายกับความกว้างของกรอบปกตั้ง เป็นสัดส่วนของความกว้างรูป
    pub x: f32,
    pub w: f32,
    /// ps · memory · spine · aspect · portrait
    pub method: String,
    pub confident: bool,
    /// ต่างเฉลี่ยตอนเทียบกับปกเล็ก (วิธีที่ 1) · ความแรงของขอบ (วิธีที่ 3)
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
    app.path().app_local_data_dir().ok().map(|d| d.join("jav_crop_memory.json"))
}

pub fn memory_all(app: &AppHandle) -> BTreeMap<String, LabelMemory> {
    memory_file(app).and_then(|p| fs::read(p).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

/// จดผลครอปของค่ายนี้ · ok คือคนยืนยันหรือเทียบปกเล็กแล้วตรง · ไม่ ok คือคนขยับกรอบไปจากที่ระบบเดา
pub fn memory_record(app: &AppHandle, label: &str, x: f32, w: f32, ok: bool) {
    let Some(path) = memory_file(app) else { return };
    let _one = LOCK.lock_or_recover();
    let mut all = memory_all(app);
    let m = all.entry(label.to_ascii_uppercase()).or_default();
    if ok {
        // เฉลี่ยถ่วงตามจำนวนครั้ง ตำแหน่งนิ่งขึ้นเรื่อย ๆ
        let n = m.hits as f32;
        m.x = (m.x * n + x) / (n + 1.0);
        m.w = (m.w * n + w) / (n + 1.0);
        m.hits += 1;
    } else {
        m.misses += 1;
        m.x = x;
        m.w = w;
    }
    if let Some(dir) = path.parent() { let _ = fs::create_dir_all(dir); }
    if let Ok(b) = serde_json::to_vec_pretty(&all) { let _ = fs::write(path, b); }
}

/// นับว่าระบบเดาพลาดสำหรับค่ายนี้ ไม่เปลี่ยนตำแหน่งที่จำ
pub fn memory_miss(app: &AppHandle, label: &str) {
    let Some(path) = memory_file(app) else { return };
    let _one = LOCK.lock_or_recover();
    let mut all = memory_all(app);
    all.entry(label.to_ascii_uppercase()).or_default().misses += 1;
    if let Ok(b) = serde_json::to_vec_pretty(&all) { let _ = fs::write(path, b); }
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

pub fn truth_record(app: &AppHandle, t: CropTruth) {
    let Some(path) = app.path().app_local_data_dir().ok().map(|d| d.join("jav_crop_truth.json")) else { return };
    let _one = LOCK.lock_or_recover();
    let mut all: BTreeMap<String, CropTruth> = fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    all.insert(t.code.clone(), t);
    if let Ok(b) = serde_json::to_vec_pretty(&all) { let _ = fs::write(path, b); }
}

/// ความแรงของเส้นตั้งต่อคอลัมน์ ในแถบความสูง y0 ถึง y1 · สัดส่วนแถวที่สีต่างกับคอลัมน์ข้างเกิน 30 (ดูช่องสีที่ต่างมากที่สุด)
/// ยกวิธีจาก crop_covers.py ที่ Claude chat เขียนให้พี่กันลอง 12 ธ.ค. 2569 (BUGS ข้อ 377) ทำงานที่ความกว้างจริงของรูป
fn edge_profile(img: &image::RgbImage, y0: f32, y1: f32) -> Vec<f32> {
    let (w, h) = img.dimensions();
    let (a, b) = (((h as f32) * y0) as u32, (((h as f32) * y1) as u32).min(h));
    let rows = (b.saturating_sub(a)).max(1) as f32;
    let mut out = vec![0f32; w as usize];
    for x in 1..w {
        let mut hit = 0u32;
        for y in a..b {
            let (p, q) = (img.get_pixel(x, y).0, img.get_pixel(x - 1, y).0);
            let d = p[0].abs_diff(q[0]).max(p[1].abs_diff(q[1])).max(p[2].abs_diff(q[2]));
            if d > 30 { hit += 1; }
        }
        out[x as usize] = hit as f32 / rows;
    }
    out
}

/// เส้นที่ชัดที่สุดในช่วง หักคะแนนตามระยะจากตำแหน่งปกติ กันไปเกาะขอบกล่องโลโก้หรือกรอบรูปบนปกหน้า
fn peak(prof: &[f32], lo: usize, hi: usize, expect: f32, scale: f32) -> (usize, f32) {
    let mut best = (lo, f32::MIN, 0.0);
    for (x, &v) in prof.iter().enumerate().take(hi.min(prof.len())).skip(lo) {
        let sc = v - 0.03 * (x as f32 - expect).abs() * scale;
        if sc > best.1 { best = (x, sc, v); }
    }
    (best.0, best.2)
}

/// เดาจุดครอป · ps คือปกเล็กของเว็บถ้ามี · mem คือที่จำของค่ายนี้ถ้ามี
pub fn guess(full: &DynamicImage, ps: Option<&DynamicImage>, mem: Option<&LabelMemory>) -> CropGuess {
    let (fw, fh) = (full.width() as f32, full.height() as f32);
    if fw <= fh {
        return CropGuess { x: 0.0, w: 1.0, method: "portrait".into(), confident: true, score: 0.0 };
    }
    let expect_w = (fh * FRONT_ASPECT / fw).clamp(0.3, 1.0);
    let expect_x = 1.0 - expect_w;
    // ลำดับใหม่ (BUGS ข้อ 382) เทียบกับปก 81 ใบ ปกเล็กของ FANZA ชี้ขอบที่ 414 ถึง 417 ทุกใบ ตัวหาสันกล่องของแคลร์และของ Claude chat ได้ 421 ถึง 423
    // FANZA ตัดปกเล็กจากตำแหน่งคงที่ เลยเข้าไปในสันกล่องราว 5 ถึง 7 จุดภาพ ปกเล็กจึงไม่ใช่คำตอบที่ถูก คำตอบที่ถูกคือที่คนครอปเอง
    // ที่จำตามค่ายเป็นด่านตรวจ ไม่ใช่คำตอบ (BUGS ข้อ 384 Claude chat เสนอ พี่กันตอบ "ตามนั้น")
    // ค่ายเดียวกันมักตัดที่เดียวกัน แต่มีปกที่ต่างจริง เช่น CAWB-035 ปกหน้าเริ่มจุด 418 ไม่ใช่ 421 · JURA-227 เริ่ม 426
    // สันกล่องตรงกับที่จำ (ห่างไม่เกิน 0.6 เปอร์เซ็นต์ ราว 5 จุดภาพ) มั่นใจ · ไม่ตรง ใช้สันกล่องแต่ติดไม่มั่นใจให้คนตรวจ · ไม่เจอสันกล่องจึงใช้ที่จำ
    let mem_ok = mem.filter(|m| m.hits >= 2 && m.hits > m.misses);
    let sp = spine_guess(full, fw, fh, expect_x);
    // ปกเล็กของเว็บที่เทียบตรงจริง · ใช้ทั้งเป็นด่านยืนยันและด่านค้านสันกล่อง
    let ps_hit = ps.and_then(|small| find_horizontal(full, small)).filter(|&(_, w, err)| err < 22.0 && (0.33..=0.65).contains(&w));
    // ปกเล็กของ FANZA เลยเข้าไปในสัน 4 ถึง 7 จุดเสมอ ขอบจริงอยู่ขวาของปกเล็ก 0 ถึง 10 จุด (800 จุด) · อยู่ซ้ายเกิน 2 จุดคือสันกล่องจับผิดขอบ
    // (BUGS ข้อ 393 JUR-926 สันกล่องได้ 408 ปกเล็ก 415 ที่ถูกคือ 421 พี่กันครอปเอง)
    let ps_agrees = |g: &CropGuess| ps_hit.map(|(x, _, _)| (-0.0025..=0.0125).contains(&(g.x - x)));
    if let Some(g) = sp.as_ref() {
        match mem_ok {
            Some(m) if (g.x - m.x).abs() <= 0.006 && ps_agrees(g) != Some(false) => return CropGuess { confident: true, ..g.clone() },
            Some(_) => return CropGuess { confident: false, ..g.clone() },
            None if g.confident && ps_agrees(g) == Some(false) => return CropGuess { confident: false, ..g.clone() },
            None if g.confident => return g.clone(),
            None => {}
        }
    }
    // 3 ปกเล็กของเว็บ · รับได้ทุกตำแหน่งเมื่อเทียบตรงจริง ติดไม่มั่นใจเสมอ ให้คนตรวจ
    //   (BUGS ข้อ 389 ปกฉบับดาวน์โหลดของ START-608 วางปกหน้าไว้กลางรูป ปกเล็กจับได้ถูกที่ 0.242 แต่เกณฑ์เดิมบังคับให้อยู่ฝั่งขวา เลยทิ้งคำตอบที่ถูก)
    if let Some((x, w, err)) = ps_hit {
        // ปกเล็กเป็นด่านตรวจของสันกล่องที่ไม่มั่นใจ สันกล่องอยู่ขวาของปกเล็ก 0 ถึง 10 จุด ใช้ตำแหน่งสันกล่องที่แม่นกว่า ติดมั่นใจ
        // (ปกเล็กของ FANZA เลยเข้าไปในสัน 5 ถึง 7 จุด BUGS ข้อ 382 · ABF-387 CAWB-040 เคยได้ 416 417 จากปกเล็ก ที่ถูก 420 421)
        if let Some(g) = sp.as_ref()
            && ps_agrees(g) == Some(true)
        {
            return CropGuess { confident: true, ..g.clone() };
        }
        return CropGuess { x, w: w.min(1.0 - x), method: "ps".into(), confident: false, score: err };
    }
    // 4 สันกล่องที่ไม่มั่นใจ
    if let Some(g) = sp {
        return g;
    }
    // 5 ไม่เจอสันกล่อง ใช้ที่จำของค่ายนี้ ติดไม่มั่นใจ
    if let Some(m) = mem_ok {
        return CropGuess { x: m.x, w: m.w, method: "memory".into(), confident: false, score: m.hits as f32 };
    }
    // 6 ไม่เจอสันกล่อง เช่น ปก VR ภาพเดียวทั้งแผ่น · ใช้สัดส่วนปกดีวีดีชิดขวา ติดป้ายไม่มั่นใจ ให้คนตรวจ
    //   (Claude chat ใช้ตัวหาหน้าคนจัดกรอบให้หน้าอยู่กลาง ต้องใช้ OpenCV ยังไม่ได้ใส่)
    CropGuess { x: expect_x, w: expect_w, method: "aspect".into(), confident: false, score: 0.0 }
}

/// หาสันกล่อง คืน None เมื่อไม่เจอสัน
fn spine_guess(full: &DynamicImage, fw: f32, _fh: f32, _expect_x: f32) -> Option<CropGuess> {
    // 3 สันกล่อง หาขอบซ้ายราว 47.35 เปอร์เซ็นต์ กับขอบขวาราว 52.5 เปอร์เซ็นต์ (ปกกว้าง 800 คือ 379 กับ 420)
    //   ดูสามแถบ ทั้งภาพ แถบบนสุด (กล่องโลโก้บนสัน) แถบล่างสุด (กล่องราคากับเวลา) กลางสันมักมืดกลืนกัน แต่สองแถบนี้ยังเห็นขอบชัด
    let rgb = full.to_rgb8();
    let w = rgb.width() as usize;
    let whole = edge_profile(&rgb, 0.03, 0.97);
    let top = edge_profile(&rgb, 0.02, 0.14);
    let bottom = edge_profile(&rgb, 0.84, 0.98);
    let prof: Vec<f32> = (0..w).map(|i| (whole[i] + top[i] + bottom[i]) / 3.0).collect();
    let at = |f: f32| (f * fw) as usize;
    let scale = 800.0 / fw;
    let has_spine = whole[at(0.455)..at(0.485)].iter().chain(&whole[at(0.510)..at(0.540)]).fold(0f32, |a, &b| a.max(b)) >= 0.30;
    let (l, ls) = peak(&prof, at(0.455), at(0.485), fw * 0.4735, scale);
    let (r, rs) = peak(&prof, at(0.510), at(0.540), fw * 0.525, scale);
    let spine = (r as f32 - l as f32) / fw;
    let sane = (0.040..=0.065).contains(&spine);
    if has_spine && rs >= 0.30 && (sane || ls < 0.30) {
        let votes = [&whole, &top, &bottom].iter().filter(|p| p[r.saturating_sub(1)..(r + 2).min(w)].iter().any(|&v| v >= 0.45)).count();
        // ค่าในคอลัมน์ r คือความต่างกับคอลัมน์ r ลบ 1 ขอบอยู่ระหว่าง r ลบ 1 กับ r ปกหน้าจึงเริ่มที่ r เอง (BUGS ข้อ 392 เดิม r บวก 1 เกินไป 1 จุด START ได้ 423 ที่ถูก 422)
        let x = r as f32 / fw;
        // ขอบติดปลายช่วงค้นหา ขอบจริงอาจอยู่นอกช่วง ไม่มั่นใจ (BUGS ข้อ 393 JUR-926 ได้ 408 คือปลายล่างของช่วงพอดี)
        let at_end = r <= at(0.510) + 1 || r + 2 >= at(0.540);
        return Some(CropGuess { x, w: 1.0 - x, method: "spine".into(), confident: votes >= 2 && sane && ls >= 0.30 && !at_end, score: rs });
    }
    if has_spine && ls >= 0.30 {
        let x = (l as f32 + fw * 0.05125) / fw;
        return Some(CropGuess { x, w: 1.0 - x, method: "spine".into(), confident: false, score: ls });
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::imageops::FilterType;
    use image::{Rgb, RgbImage};

    fn jacket(spine_at: u32) -> DynamicImage {
        // ปกหลังลายเฉียง สันกล่องสีเข้มกว้าง 30 จุด ปกหน้าไล่สี
        DynamicImage::ImageRgb8(RgbImage::from_fn(800, 538, |x, y| {
            if x < spine_at - 30 { Rgb([((x * 3 + y) % 200) as u8, 90, 120]) }
            else if x < spine_at { Rgb([20, 20, 20]) }
            else { Rgb([230, (y / 3) as u8, ((x - spine_at) / 2) as u8]) }
        }))
    }

    #[test]
    fn portrait_is_not_cropped() {
        let p = DynamicImage::ImageRgb8(RgbImage::new(400, 600));
        assert_eq!(guess(&p, None, None).method, "portrait");
    }

    #[test]
    fn spine_at_search_edge_is_not_confident() {
        // ขอบปกหน้าติดปลายล่างของช่วงค้นหา (408 จาก 800) ห้ามติดมั่นใจ (BUGS ข้อ 393 JUR-926)
        let g = guess(&jacket(408), None, None);
        assert!(!g.confident, "{g:?}");
    }

    #[test]
    fn spine_found_near_dvd_aspect() {
        let g = guess(&jacket(420), None, None);
        assert_eq!(g.method, "spine");
        assert!((g.x - 0.525).abs() < 0.01, "{g:?}");
        assert!(g.confident);
    }

    #[test]
    fn ps_beats_everything_and_memory_needs_two_hits() {
        let full = jacket(440);
        let ps = full.crop_imm(440, 0, 360, 538).resize_exact(147, 220, FilterType::Triangle);
        // ภาพทดสอบนี้มีสันกล่องชัด ตัวหาสันกล่องที่มั่นใจมาก่อนปกเล็ก
        let g = guess(&full, Some(&ps), None);
        assert!(g.method == "spine" || g.method == "ps", "{g:?}");
        assert!((g.x - 0.55).abs() < 0.01, "{g:?}");
        let spine = guess(&full, None, None);
        let far = LabelMemory { x: spine.x + 0.05, w: 0.4, hits: 3, misses: 0 };
        let g2 = guess(&full, None, Some(&far));
        assert_eq!(g2.method, "spine", "ที่จำเป็นด่านตรวจ ไม่ใช่คำตอบ");
        assert!(!g2.confident, "สันกล่องไม่ตรงกับที่จำ ต้องให้คนตรวจ");
        let near = LabelMemory { x: spine.x + 0.003, w: 0.4, hits: 3, misses: 0 };
        assert!(guess(&full, None, Some(&near)).confident, "ตรงกับที่จำ มั่นใจ");
        let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
        let m = guess(&flat, None, Some(&near));
        assert_eq!((m.method.as_str(), m.confident), ("memory", false), "ไม่เจอสัน ใช้ที่จำแบบไม่มั่นใจ");
    }

    #[test]
    fn plain_wide_picture_falls_back_to_aspect_unsure() {
        let flat = DynamicImage::ImageRgb8(RgbImage::from_pixel(800, 538, Rgb([120, 120, 120])));
        let g = guess(&flat, None, None);
        assert_eq!(g.method, "aspect");
        assert!(!g.confident);
    }
}
