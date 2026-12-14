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
    /// ps · memory · spine · face · aspect · portrait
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
    memory_file(app).map(|p| super::jsonfile::read_or_default(&p)).unwrap_or_default()
}

/// จดผลครอปของค่ายนี้ · ok คือคนยืนยันหรือเทียบปกเล็กแล้วตรง · ไม่ ok คือคนขยับกรอบไปจากที่ระบบเดา
pub fn memory_record(app: &AppHandle, label: &str, x: f32, w: f32, ok: bool) {
    // ชื่อค่ายว่างหรือกรอบเพี้ยนไม่จด (Gemini ชี้ BUGS ข้อ 568)
    let key = label.trim().to_ascii_uppercase();
    if key.is_empty() || !x.is_finite() || !w.is_finite() || !(0.0..=1.0).contains(&x) || !(0.01..=1.0).contains(&w) {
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
    let _ = super::jsonfile::update::<BTreeMap<String, LabelMemory>>(&path, |all| { all.entry(key).or_default().misses += 1; });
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
    let Some(path) = app.path().app_local_data_dir().ok().map(|d| d.join("jav_crop_truth.json")) else { return };
    let _one = LOCK.lock_or_recover();
    let _ = super::jsonfile::update::<BTreeMap<String, CropTruth>>(&path, |all| { all.insert(t.code.clone(), t); });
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
/// face ให้กึ่งกลางแนวนอนของหน้านักแสดง (สัดส่วนความกว้าง) เรียกเฉพาะตอนสันกล่องไม่มั่นใจหรือไม่เจอ ตัวหาใบหน้าช้ากว่าวิธีอื่น (AUDIT-2026-12-12 ข้อ 74)
pub fn guess(full: &DynamicImage, ps: Option<&DynamicImage>, mem: Option<&LabelMemory>, face: &dyn Fn() -> Option<f32>) -> CropGuess {
    let (fw, fh) = (full.width() as f32, full.height() as f32);
    if fw <= fh {
        // รูปเกือบสี่เหลี่ยมจัตุรัส (กว้างเกิน 0.8 ของสูง) ไม่ใช่ปกตั้ง 2 : 3 ครอปตามหน้านักแสดงให้ได้สัดส่วนปกดีวีดี ติดไม่มั่นใจให้คนตรวจ
        // เดิมรูป 1280 × 1280 ของ FC2 ติดป้ายปกตั้งอยู่แล้วไม่ต้องครอป (BUGS ข้อ 583.6 แคลร์เจอตอนลองหน้าตรวจทานปกบนโปรแกรมจริง)
        if fw > fh * 0.8
            && let Some(c) = face()
        {
            return face_crop(c, (fh * FRONT_ASPECT / fw).clamp(0.3, 1.0));
        }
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
    // สันกล่องที่ยังไม่ลงตัว (ไม่ตรงที่จำ หรือปกเล็กค้าน) ไหลลงไปให้ปกเล็กกับหน้านักแสดงตัดสินต่อ ไม่คืนสันกล่องทันที (Gemini ชี้ BUGS ข้อ 568)
    // ไม่ตรงที่จำ ต่อให้ปกเล็กเห็นด้วยก็ยังไม่มั่นใจ ให้คนตรวจ ตามที่พี่กันเคาะในข้อ 384
    let mut unsettled = false;
    if let Some(g) = sp.as_ref() {
        let ps_ok = ps_agrees(g) != Some(false);
        match mem_ok {
            Some(m) if (g.x - m.x).abs() <= 0.006 && ps_ok => return CropGuess { confident: true, ..g.clone() },
            Some(_) => unsettled = true,
            None if g.confident && ps_ok => return g.clone(),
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
            return CropGuess { confident: !unsettled, ..g.clone() };
        }
        return CropGuess { x, w: w.min(1.0 - x), method: "ps".into(), confident: false, score: err };
    }
    // 4 สันกล่องที่ไม่มั่นใจ · หน้านักแสดงอยู่นอกกรอบที่สันกล่องให้ (เช่นอยู่ฝั่งปกหลัง) แปลว่าสันกล่องจับผิด ใช้กรอบที่มีหน้าอยู่กลาง
    //   (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5 แบบ JavSP)
    if let Some(g) = sp {
        let g = CropGuess { confident: g.confident && !unsettled, ..g };
        return spine_or_face(g, face(), expect_w);
    }
    // 5 ไม่เจอสันกล่อง ใช้ที่จำของค่ายนี้ ติดไม่มั่นใจ
    if let Some(m) = mem_ok {
        // ที่จำที่เพี้ยนไม่ทำกรอบทะลุขอบ (Gemini ชี้ BUGS ข้อ 568)
        let x = if m.x.is_finite() { m.x.clamp(0.0, 1.0) } else { expect_x };
        let w = if m.w.is_finite() { m.w } else { expect_w }.clamp(0.01, (1.0 - x).max(0.01));
        return CropGuess { x, w, method: "memory".into(), confident: false, score: m.hits as f32 };
    }
    // 6 ไม่เจอสันกล่อง เช่น ปก VR ภาพเดียวทั้งแผ่น · เจอหน้านักแสดง วางกรอบให้หน้าอยู่กลาง ติดไม่มั่นใจ ให้คนตรวจ
    //   (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5 · เดิม Claude chat ใช้ตัวหาหน้าคนของ OpenCV แต่ยังไม่ได้ใส่ ตอนนี้ใช้ YuNet ผ่าน ONNX Runtime face.rs)
    if let Some(c) = face() {
        return face_crop(c, expect_w);
    }
    // 7 ไม่เจอหน้า ใช้สัดส่วนปกดีวีดีชิดขวา ติดป้ายไม่มั่นใจ ให้คนตรวจ
    CropGuess { x: expect_x, w: expect_w, method: "aspect".into(), confident: false, score: 0.0 }
}

/// สันกล่องที่ไม่มั่นใจ เทียบกับหน้านักแสดง · หน้าอยู่ในกรอบของสันกล่อง เชื่อสันกล่อง · หน้าอยู่นอกกรอบ สันกล่องจับผิด ใช้กรอบที่มีหน้าอยู่กลาง
/// แยกจาก guess ให้เทสได้โดยไม่พึ่งตัวหาสันกล่อง ซึ่งพี่กันกำลังทำเป็น crate อีกแชท (BUGS ข้อ 467.4)
pub(crate) fn spine_or_face(g: CropGuess, face: Option<f32>, expect_w: f32) -> CropGuess {
    match face {
        Some(c) if c < g.x || c > g.x + g.w => face_crop(c, expect_w),
        _ => g,
    }
}

/// กรอบปกตั้งกว้างตามสัดส่วนปกดีวีดี มีหน้านักแสดงอยู่กลาง · ติดไม่มั่นใจเสมอ ให้คนตรวจ · score เก็บกึ่งกลางหน้าไว้ดูย้อนหลัง
fn face_crop(center: f32, w: f32) -> CropGuess {
    CropGuess { x: super::face::window_for(center, w), w, method: "face".into(), confident: false, score: center }
}

/// หาสันกล่อง คืน None เมื่อไม่เจอสัน
fn spine_guess(full: &DynamicImage, fw: f32, _fh: f32, _expect_x: f32) -> Option<CropGuess> {
    // รูปจิ๋วหาสันไม่ได้ ไม่เข้าไปคำนวณ (Gemini ชี้ BUGS ข้อ 568)
    if full.width() < 32 || full.height() < 32 {
        return None;
    }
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
#[path = "autocrop_tests.rs"]
mod tests;
