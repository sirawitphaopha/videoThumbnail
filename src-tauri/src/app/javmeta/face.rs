//! หาตำแหน่งใบหน้าบนปก ใช้ครอปปกตั้งเมื่อหาสันกล่องไม่มั่นใจหรือไม่เจอ (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5 พี่กันตอบ "ทำ")
//! แบบ JavSP ที่ใช้ตัวหาใบหน้าครอปปกตั้งของเรื่องที่ไม่มีปกเล็ก ให้หน้านักแสดงอยู่กลางกรอบ (เช่น ปก VR ภาพเดียวทั้งแผ่น)
//! โมเดล YuNet ของ OpenCV (face_detection_yunet_2023mar.onnx 232 KB สัญญาอนุญาต MIT) รันด้วย ONNX Runtime ตัวเดียวกับ PaddleOCR
//! ไม่แนบมากับตัวติดตั้ง โหลดครั้งแรกตอนเตรียมปก (ต้องเปิดการออกเน็ต) ที่อยู่ล็อก commit ตรวจค่า SHA-256 ก่อนใช้ทุกครั้งที่โหลด
//! วิธีถอดผลตาม FaceDetectorYN ของ OpenCV · แคลร์ลองโค้ดนี้กับ ONNX Runtime จริงบนเครื่องคลาวด์ กับรูปทดสอบ messi5 ของ OpenCV (รูปนักฟุตบอล) ได้กรอบหน้าตรงกับ python ทุกจุด วางรูปไว้ซ้ายหรือขวาของภาพกว้าง 800 ได้กึ่งกลางหน้าตรงตำแหน่งที่วาง
//! ห้ามใช้ unsafe / unwrap / expect

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use image::DynamicImage;
use ort::session::Session;
use ort::value::Tensor;
use tauri::{AppHandle, Manager};

use crate::app::lock::LockExt;

pub const MODEL_FILE: &str = "face_detection_yunet_2023mar.onnx";
pub const MODEL_URL: &str = "https://huggingface.co/opencv/face_detection_yunet/resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx";
pub const MODEL_SHA256: &str = "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4";
/// ขนาดภาพที่โมเดลรับ (ตายตัว 640 × 640)
const SIDE: u32 = 640;
/// คะแนนต่ำสุดที่นับว่าเป็นหน้า (ค่าตั้งต้นของ OpenCV 0.9 เข้มไป ปกที่หน้าเอียงหลุด ใช้ 0.6)
pub const MIN_SCORE: f32 = 0.6;

/// หนึ่งใบหน้า เป็นจุดภาพของรูปจริง
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Face {
    pub score: f32,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
}

/// ผลของโมเดลต่อหนึ่งช่วงห่าง (8 16 32) · cls obj ตัวละหนึ่งค่า bbox ตัวละสี่ค่า เรียงทีละช่องตามแถว
pub struct Level<'a> {
    pub stride: u32,
    pub cls: &'a [f32],
    pub obj: &'a [f32],
    pub bbox: &'a [f32],
}

/// ถอดผลเป็นกรอบหน้า · scale คือขนาดรูปจริงคูณเท่าไหร่ถึงเป็นภาพ 640 (กลับด้วยการหาร)
pub fn decode(levels: &[Level], scale: f32, min_score: f32) -> Vec<Face> {
    let mut out = vec![];
    // ค่าเพี้ยนไม่ถอด ช่วงห่างกว้างกว่าภาพทั้งภาพข้าม ไม่หารศูนย์ (Gemini ชี้ BUGS ข้อ 548)
    if !scale.is_finite() || scale <= 0.0 {
        return out;
    }
    for lv in levels {
        let cols = (SIDE / lv.stride.max(1)) as usize;
        if cols == 0 {
            continue;
        }
        let st = lv.stride as f32;
        for i in 0..lv.cls.len().min(lv.obj.len()) {
            let score = (lv.cls[i].clamp(0.0, 1.0) * lv.obj[i].clamp(0.0, 1.0)).sqrt();
            // NaN เทียบแล้วเป็นเท็จทุกทาง ดัก NaN ตรง ๆ ให้ไม่ผ่าน
            if score.is_nan() || score < min_score {
                continue;
            }
            let Some(b) = lv.bbox.get(i * 4..i * 4 + 4) else {
                continue;
            };
            let (r, c) = ((i / cols) as f32, (i % cols) as f32);
            let (cx, cy) = ((c + b[0]) * st, (r + b[1]) * st);
            let (w, h) = (b[2].exp() * st, b[3].exp() * st);
            let face = Face {
                score,
                x: (cx - w / 2.0) / scale,
                y: (cy - h / 2.0) / scale,
                w: w / scale,
                h: h / scale,
            };
            if [face.x, face.y, face.w, face.h]
                .iter()
                .all(|v| v.is_finite())
                && face.w > 0.0
                && face.h > 0.0
            {
                out.push(face);
            }
        }
    }
    nms(out, 0.3)
}

fn iou(a: &Face, b: &Face) -> f32 {
    let (x1, y1) = (a.x.max(b.x), a.y.max(b.y));
    let (x2, y2) = ((a.x + a.w).min(b.x + b.w), (a.y + a.h).min(b.y + b.h));
    let inter = (x2 - x1).max(0.0) * (y2 - y1).max(0.0);
    let union = a.w * a.h + b.w * b.h - inter;
    if union <= 0.0 { 0.0 } else { inter / union }
}

/// กรอบที่ซ้อนกันเกิน thr เหลือตัวที่คะแนนสูงสุด
pub fn nms(mut faces: Vec<Face>, thr: f32) -> Vec<Face> {
    faces.sort_by(|a, b| b.score.total_cmp(&a.score));
    let mut keep: Vec<Face> = vec![];
    for f in faces {
        if keep.iter().all(|k| iou(k, &f) <= thr) {
            keep.push(f);
        }
    }
    keep
}

/// กึ่งกลางแนวนอนของหน้าที่ใหญ่ที่สุด เป็นสัดส่วนของความกว้างรูป · หน้าเล็กกว่า 3 เปอร์เซ็นต์ของความสูงรูปไม่นับ (หน้าคนในรูปเล็กบนปกหลัง)
pub fn main_center(faces: &[Face], fw: f32, fh: f32) -> Option<f32> {
    if !fw.is_finite() || !fh.is_finite() || fw <= 0.0 || fh <= 0.0 {
        return None;
    }
    faces
        .iter()
        .filter(|f| f.h >= fh * 0.03)
        .max_by(|a, b| (a.w * a.h).total_cmp(&(b.w * b.h)))
        .map(|f| ((f.x + f.w / 2.0) / fw).clamp(0.0, 1.0))
}

/// ขอบซ้ายของกรอบปกตั้งกว้าง w ที่มีหน้าอยู่กลาง ชนขอบรูปแล้วเลื่อนเข้า
pub fn window_for(center: f32, w: f32) -> f32 {
    (center - w / 2.0).clamp(0.0, (1.0 - w).max(0.0))
}

fn model_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("models").join(MODEL_FILE))
}

fn sha256_ok(p: &Path) -> bool {
    use sha2::{Digest, Sha256};
    let Ok(mut f) = std::fs::File::open(p) else {
        return false;
    };
    let mut h = Sha256::new();
    if std::io::copy(&mut f, &mut h).is_err() {
        return false;
    }
    crate::media::probe::hex(&h.finalize()).eq_ignore_ascii_case(MODEL_SHA256)
}

/// ที่อยู่โมเดลที่ใช้ได้ · ยังไม่มี โหลดผ่านตัวโหลดของคลังหนังผู้ใหญ่แล้วตรวจค่า SHA-256 ไม่ตรงลบทิ้ง
fn ensure_model(app: &AppHandle, proxy: &str) -> Option<PathBuf> {
    let p = model_path(app)?;
    if p.is_file() {
        return Some(p);
    }
    // หลายงานขอพร้อมกัน โหลดทีละงาน งานที่รอเจอไฟล์ที่งานก่อนโหลดเสร็จแล้ว ไม่แย่งเขียนไฟล์ .onnx.dl เดียวกัน (Gemini ชี้ BUGS ข้อ 548)
    static MODEL_LOCK: Mutex<()> = Mutex::new(());
    let _g = MODEL_LOCK.lock_or_recover();
    if p.is_file() {
        return Some(p);
    }
    let tmp = p.with_extension("onnx.dl");
    if let Err(e) = super::fetch::download_file(MODEL_URL, &tmp, proxy) {
        let _ = std::fs::remove_file(&tmp);
        crate::app::actlog::note("โหลดตัวหาใบหน้าไม่สำเร็จ", &e);
        return None;
    }
    if !sha256_ok(&tmp) {
        let _ = std::fs::remove_file(&tmp);
        crate::app::actlog::note("โหลดตัวหาใบหน้าไม่สำเร็จ", "ไฟล์ที่โหลดมาไม่ตรงกับที่ตรวจไว้");
        return None;
    }
    std::fs::rename(&tmp, &p).ok()?;
    Some(p)
}

/// ภาพเข้าโมเดล 640 × 640 กับอัตราย่อ
fn prepare_input(img: &DynamicImage) -> Result<(f32, Tensor<f32>), String> {
    // ย่อให้ด้านยาวเท่า 640 วางมุมซ้ายบน ที่เหลือดำ · สีเรียง BGR ค่า 0 ถึง 255 ตามที่โมเดลของ OpenCV อ่าน
    let (w, h) = (img.width().max(1), img.height().max(1));
    let scale = (SIDE as f32 / w as f32).min(SIDE as f32 / h as f32);
    let (nw, nh) = (
        ((w as f32 * scale) as u32).clamp(1, SIDE),
        ((h as f32 * scale) as u32).clamp(1, SIDE),
    );
    let small = image::imageops::resize(
        &img.to_rgb8(),
        nw,
        nh,
        image::imageops::FilterType::Triangle,
    );
    let plane = (SIDE * SIDE) as usize;
    let mut data = vec![0f32; 3 * plane];
    for (x, y, p) in small.enumerate_pixels() {
        let i = (y * SIDE + x) as usize;
        for (c, v) in [p[2], p[1], p[0]].into_iter().enumerate() {
            data[c * plane + i] = v as f32;
        }
    }
    let input = Tensor::from_array(([1usize, 3, SIDE as usize, SIDE as usize], data))
        .map_err(|e| e.to_string())?;
    Ok((scale, input))
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

fn run(app: &AppHandle, model: &Path, img: &DynamicImage) -> Result<Vec<Face>, String> {
    let tools = crate::app::tools::tools_dir(app)?;
    crate::ocr::paddle::ensure_env(&tools.join("ocr"))?;
    // เตรียมภาพก่อนล็อกตัวหาใบหน้า ไม่ถือล็อกค้างระหว่างย่อรูป (Gemini ชี้ BUGS ข้อ 548)
    if img.width() == 0 || img.height() == 0 {
        return Ok(vec![]);
    }
    let (scale, input) = prepare_input(img)?;
    let mut slot = SESSION.lock_or_recover();
    if slot.is_none() {
        // เปิดครั้งแรก ตรวจลายนิ้วมือไฟล์ก่อน ไฟล์เสียลบทิ้งให้รอบหน้าโหลดใหม่
        if !sha256_ok(model) {
            let _ = std::fs::remove_file(model);
            return Err("ไฟล์ตัวหาใบหน้าเสีย ลบแล้ว จะโหลดใหม่รอบหน้า".into());
        }
        let fail = |e: String| format!("เปิดตัวหาใบหน้าไม่ได้ ไฟล์โมเดลอาจเสีย ({e})");
        let s = Session::builder()
            .map_err(|e| fail(e.to_string()))?
            .with_intra_threads(2)
            .map_err(|e| fail(e.to_string()))?
            .commit_from_file(model)
            .map_err(|e| fail(e.to_string()))?;
        *slot = Some(s);
    }
    let Some(s) = slot.as_mut() else {
        return Err("เปิดตัวหาใบหน้าไม่ได้".into());
    };
    let out = s
        .run(ort::inputs!["input" => input])
        .map_err(|e| format!("ตัวหาใบหน้าทำงานไม่สำเร็จ ({e})"))?;
    let get = |name: &str| -> Result<Vec<f32>, String> {
        let v = out
            .get(name)
            .ok_or_else(|| format!("ตัวหาใบหน้าไม่มีผล {name}"))?;
        let (_, d) = v.try_extract_tensor::<f32>().map_err(|e| e.to_string())?;
        Ok(d.to_vec())
    };
    let mut store = vec![];
    for st in [8u32, 16, 32] {
        store.push((
            st,
            get(&format!("cls_{st}"))?,
            get(&format!("obj_{st}"))?,
            get(&format!("bbox_{st}"))?,
        ));
    }
    let levels: Vec<Level> = store
        .iter()
        .map(|(st, c, o, b)| Level {
            stride: *st,
            cls: c,
            obj: o,
            bbox: b,
        })
        .collect();
    Ok(decode(&levels, scale, MIN_SCORE))
}

/// กึ่งกลางแนวนอนของหน้านักแสดงบนปก (สัดส่วนความกว้าง) · โมเดลยังไม่มีและโหลดไม่ได้ หรือไม่เจอหน้า คืน None ให้ตัวครอปใช้วิธีเดิม
pub fn center_of(app: &AppHandle, img: &DynamicImage, proxy: &str) -> Option<f32> {
    let model = ensure_model(app, proxy)?;
    match run(app, &model, img) {
        Ok(faces) => main_center(&faces, img.width() as f32, img.height() as f32),
        Err(e) => {
            crate::app::actlog::note("ตัวหาใบหน้าทำงานไม่สำเร็จ", &e);
            None
        }
    }
}

#[cfg(test)]
#[path = "face_tests.rs"]
mod tests;
