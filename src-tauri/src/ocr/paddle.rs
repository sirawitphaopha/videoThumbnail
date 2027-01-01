//! ตัวอ่าน PaddleOCR ผ่าน ONNX Runtime ที่แนบมา (แผน OCR ขั้น 3 · BUGS ข้อ 143)
//! โมเดลของ PaddlePaddle แบบ ONNX ทุกตัวอยู่ tools/ocr/paddle (ขั้น 0) · ONNX Runtime อยู่ tools/ocr/onnxruntime โหลดเองตอนใช้ครั้งแรก
//! ทุกอย่างทำงานในเครื่อง ไม่ส่งภาพออกเน็ต (คำเคาะ ⑦)
//!
//! อ่านทีละบรรทัดตามสูตรที่ลองกับซับ ACCA แล้ว PP-OCRv6 small ถูก 436 จาก 439 ภาพ (docs/research/ocr-ซับรูป.md)
//!   แบ่งบรรทัดด้วย ocrprep::split_lines → วางบนพื้นดำเผื่อขอบ 8 จุด → ย่อขยายให้สูง 48 จุด → สลับเป็น BGR
//!   → (ค่า/255 − 0.5)/0.5 → โมเดลอ่าน → ถอดแบบ CTC (เลือกตัวที่ค่าสูงสุดทีละช่วง ตัดตัวซ้ำติดกันกับช่องว่างของ CTC)
//! พจนานุกรมตัวอักษรอ่านจาก character_dict ใน inference.yml ของแต่ละโมเดล บวกช่องว่างของ CTC ข้างหน้า และเว้นวรรคต่อท้าย
//! ค่าความมั่นใจของบรรทัด = ค่าเฉลี่ยความน่าจะเป็นของตัวที่เลือก (แบบ CTCLabelDecode ของ PaddleOCR) ใช้กับระบบชี้จุดสงสัยในขั้น 9
//!
//! ซับญี่ปุ่นแนวตั้ง (คำเคาะ ㉓) ใช้ตัวหาบรรทัด (det) ของ PP-OCRv6 หาคอลัมน์ แล้วหมุนแต่ละคอลัมน์ 90 องศาทวนเข็มให้ตัวอ่านอ่านจากบนลงล่าง
//! เรียงคอลัมน์จากขวาไปซ้ายตามการอ่านภาษาญี่ปุ่น · ค่าของตัวหาบรรทัด (thresh 0.2 box_thresh 0.45 unclip_ratio 1.4) อ่านจาก inference.yml
//! โมเดลหมุนบรรทัด (PP-LCNet textline_ori) บอกว่าบรรทัดกลับหัวไหม (0 หรือ 180 องศา) เปิดได้เป็นตัวเลือก
//!
//! ห้องสมุด ort แบบ load-dynamic เรียก onnxruntime.dll ที่แนบมา ไม่ดาวน์โหลดอะไรตอนสร้างหรือตอนใช้
// ตัวคุมงาน OCR (ขั้น 10) เป็นคนเรียก ระหว่างนี้ยังไม่มีผู้ใช้นอกเทส

use crate::app::lock::LockExt;
use crate::ocr::paddle_cache::{Slot, clear, on_release};
use image::{Rgba, RgbaImage};
use ort::session::Session;
use ort::session::builder::GraphOptimizationLevel;
use ort::value::Tensor;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

// ตัวหาบรรทัด (det) สำหรับซับแนวตั้ง แยกไป paddle_det.rs 12 ธ.ค. 2569 ไฟล์นี้เกิน 450 บรรทัดตอนเปิด ensure_env ให้ตัวหาใบหน้าของคลังหนังผู้ใหญ่ใช้ (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5)
#[path = "paddle_det.rs"]
mod det;
pub use det::*;

/// ไฟล์โมเดลกับการเปิดโมเดล (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "paddle_models.rs"]
mod models;
pub use models::*;

/// ตัวอ่านบรรทัด (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "paddle_rec.rs"]
mod rec;
pub use rec::*;

// ---------------------------------------------------------------- โมเดลหมุนบรรทัด

pub struct Ori {
    session: Mutex<Session>,
}

impl Ori {
    pub fn load(ocr: &Path, model: &Path) -> Result<Ori, String> {
        ensure_env(ocr)?;
        Ok(Ori {
            session: Mutex::new(open_session(model)?),
        })
    }

    /// บรรทัดนี้กลับหัวไหม · ย่อขยายเป็น 160 × 80 ปรับค่าแบบ ImageNet · คลาส 0 คือ 0 องศา 1 คือ 180 องศา นับว่ากลับหัวเมื่อมั่นใจเกิน 0.9
    pub fn upside_down(&self, img: &RgbaImage) -> Result<bool, String> {
        let rgb = crate::ocr::ocrprep::on_black(img, 4);
        let im = image::imageops::resize(&rgb, 160, 80, image::imageops::FilterType::Triangle);
        let plane = 160 * 80;
        let mut data = vec![0f32; 3 * plane];
        let (mean, std) = ([0.485f32, 0.456, 0.406], [0.229f32, 0.224, 0.225]);
        for (x, y, p) in im.enumerate_pixels() {
            let i = (y * 160 + x) as usize;
            for (c, v) in [p[2], p[1], p[0]].into_iter().enumerate() {
                data[c * plane + i] = (v as f32 / 255.0 - mean[c]) / std[c];
            }
        }
        let input = Tensor::from_array(([1usize, 3, 80, 160], data)).map_err(|e| e.to_string())?;
        let mut s = self.session.lock_or_recover();
        let out = s.run(ort::inputs![input]).map_err(|e| e.to_string())?;
        let (_, p) = out[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        Ok(p.len() >= 2 && p[1] > p[0] && p[1] > 0.9)
    }
}

// ---------------------------------------------------------------- อ่านทั้งภาพ

/// ค่าตั้งของตัวอ่าน PaddleOCR
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PaddleOpts {
    /// รหัสภาษา (ja en th ko …) · ว่างคือ PP-OCRv6 อ่านได้หลายภาษา
    pub lang: String,
    /// tiny small medium
    pub size: String,
    /// แนวตั้ง auto (ภาพสูงกว่ากว้าง) on off
    pub vertical: String,
    /// ใช้โมเดลหมุนบรรทัด
    pub orientation: bool,
}

impl Default for PaddleOpts {
    fn default() -> Self {
        PaddleOpts {
            lang: String::new(),
            size: "small".into(),
            vertical: "auto".into(),
            orientation: false,
        }
    }
}

/// โมเดลที่โหลดแล้ว เก็บไว้ใช้ซ้ำทุกภาพ · โหลดใหม่ใช้เวลาราววินาที · เก็บไม่เกินสองตัวล่าสุดต่อชนิด ว่างสามนาทีปล่อยหมด (paddle_cache.rs · BUGS ข้อ 162.7)
pub(crate) static RECS: Slot<Rec> = OnceLock::new();
pub(crate) static DETS: Slot<Det> = OnceLock::new();
pub(crate) static ORIS: Slot<Ori> = OnceLock::new();

fn release() {
    clear(&RECS);
    clear(&DETS);
    clear(&ORIS);
}

fn cached<T: Send + Sync + 'static>(
    slot: &'static Slot<T>,
    key: &Path,
    load: impl FnOnce() -> Result<T, String>,
) -> Result<Arc<T>, String> {
    on_release(release);
    crate::ocr::paddle_cache::cached(slot, key, load)
}

pub fn rec_for(ocr: &Path, lang: &str, size: &str) -> Result<Arc<Rec>, String> {
    let dir = rec_dir(&ocr.join("paddle"), lang, size);
    // ภาษาที่ไม่ได้แนบมาและยังไม่ได้โหลด บอกให้โหลด ไม่ใช่บอกให้ติดตั้งใหม่ (BUGS ข้อ 152)
    if !dir.join("inference.onnx").is_file()
        && let Some(m) = dir
            .file_name()
            .and_then(|n| crate::ocr::paddle_dl::find_dir(&n.to_string_lossy()))
    {
        return Err(format!(
            "ยังไม่ได้โหลดโมเดลภาษา{} ({:.1} MB) กดโหลดได้ที่ปุ่มตัวอ่านและชุดภาษาในแถบล่าง",
            m.name,
            m.bytes() as f64 / 1048576.0
        ));
    }
    cached(&RECS, &dir, || Rec::load(ocr, &dir))
}

/// ภาพนี้เป็นซับแนวตั้งไหม · auto ดูว่าภาพสูงกว่ากว้างครึ่งเท่าขึ้นไป (คอลัมน์เดียวหรือสองคอลัมน์ของซับญี่ปุ่น)
/// upright ภาษานี้เขียนแนวตั้งได้ไหม · ไทยกับอังกฤษไม่มีแนวตั้ง คำสั้นบนจอกับล่างจอเคยถูกต่อเป็นคำเดียว (BUGS ข้อ 1526)
pub fn is_vertical(img: &RgbaImage, mode: &str, upright: bool) -> bool {
    // ภาพสูงกว่ากว้างเพราะมีป้ายบนจอด้านบนกับบทพูดด้านล่างก็ได้ (เจอตอนเทส 16 พ.ย. 2569 ซับไทยสองก้อนถูกอ่านเป็นแนวตั้ง บรรทัดสลับกัน)
    // จึงต้องไม่มีบรรทัดไหนที่หมึกยาวตามแนวนอนเกินสี่เท่าของความสูง · คอลัมน์ญี่ปุ่นแบ่งตามแถวได้ทีละตัวหรือสองตัวข้ามคอลัมน์ ไม่ยาวขนาดนั้น
    match mode {
        "on" => true,
        "off" => false,
        _ => {
            upright
                && img.height() as f64 > img.width() as f64 * 1.5
                && !crate::ocr::ocrprep::split_lines(img).iter().any(|l| {
                    crate::ocr::ocrprep::ink_bounds(&l.img, 40)
                        .is_some_and(|(_, _, w, h)| w > h * 4)
                })
        }
    }
}

/// อ่านทั้งภาพ คืนทีละบรรทัดตามลำดับการอ่าน · แนวนอนแบ่งบรรทัดด้วย ocrprep · แนวตั้งหาคอลัมน์ด้วยตัวหาบรรทัด เรียงขวาไปซ้าย
pub fn read(ocr: &Path, img: &RgbaImage, o: &PaddleOpts) -> Result<Vec<LineText>, String> {
    let rec = rec_for(ocr, &o.lang, &o.size)?;
    let ori = if o.orientation {
        let d = ocr.join("paddle").join(if o.size == "medium" {
            "PP-LCNet_x1_0_textline_ori"
        } else {
            "PP-LCNet_x0_25_textline_ori"
        });
        Some(cached(&ORIS, &d, || Ori::load(ocr, &d))?)
    } else {
        None
    };
    let read_one = |line: RgbaImage| -> Result<LineText, String> {
        let line = match &ori {
            Some(r) if r.upside_down(&line)? => image::imageops::rotate180(&line),
            _ => line,
        };
        let plain = rec.line(&line)?;
        // ซับสีที่อ่านไม่ชัด อ่านซ้ำแบบขาว เอาแบบที่มั่นใจกว่า
        if plain.conf >= SURE || !whiten_helps(&line) {
            return Ok(plain);
        }
        let white = rec.line(&whiten(&line))?;
        Ok(if white.conf > plain.conf && !white.text.is_empty() {
            white
        } else {
            plain
        })
    };
    let upright = matches!(
        o.lang.as_str(),
        "" | "ja" | "zh" | "ch" | "chinese_cht" | "ko"
    );
    if is_vertical(img, &o.vertical, upright) {
        let dd = det_dir(&ocr.join("paddle"), &o.size);
        let det = cached(&DETS, &dd, || Det::load(ocr, &dd))?;
        let cols = det.boxes(img)?;
        if !cols.is_empty() {
            // จัดกรอบเป็นคอลัมน์ ขวาไปซ้าย ในคอลัมน์บนลงล่าง ต่อข้อความเป็นบรรทัดเดียว · คอลัมน์คำอ่านตัวเล็กทางขวาทิ้งเมื่ออ่านได้คานะล้วน
            // (ผู้ช่วยตรวจทาน T5 · เดิมเรียงด้วยกึ่งกลางแนวนอนอย่างเดียว คำอ่านขึ้นหน้าประโยค และคอลัมน์ที่แบ่งเป็นสองกรอบสลับบนล่างได้)
            let (groups, ruby) = vertical_columns(&cols);
            let mut out = Vec::with_capacity(groups.len());
            for g in groups {
                let mut text = String::new();
                let mut conf = f32::INFINITY;
                let mut lost = false;
                for &k in &g {
                    let (x, y, w, h) = cols[k];
                    let crop = image::imageops::crop_imm(img, x, y, w, h).to_image();
                    // คอลัมน์หมุน 90 องศาทวนเข็ม ตัวบนสุดไปอยู่ซ้ายสุด ตัวอ่านอ่านจากซ้ายไปขวาจึงได้ลำดับบนลงล่าง
                    let t = read_one(if h as f64 > w as f64 * 1.5 {
                        image::imageops::rotate270(&crop)
                    } else {
                        crop
                    })?;
                    if ruby[k]
                        && !t.text.is_empty()
                        && t.text
                            .chars()
                            .all(|c| ('\u{3040}'..='\u{30FF}').contains(&c) || c.is_whitespace())
                    {
                        continue;
                    }
                    if t.text.is_empty() {
                        lost |= !ruby[k];
                        continue;
                    }
                    text.push_str(&t.text);
                    conf = conf.min(t.conf);
                }
                if !text.is_empty() {
                    out.push(LineText { text, conf });
                }
                if lost {
                    out.push(LineText {
                        text: String::new(),
                        conf: 0.0,
                    });
                }
            }
            return Ok(out);
        }
    }
    let lines = crate::ocr::ocrprep::split_lines(img);
    let ruby = if matches!(o.lang.as_str(), "" | "ja" | "zh" | "ch") {
        ruby_lines(&lines)
    } else {
        vec![false; lines.len()]
    };
    let mut out = Vec::with_capacity(lines.len());
    for (k, l) in lines.into_iter().enumerate() {
        let t = read_one(l.img)?;
        // บรรทัดคำอ่านตัวเล็กเหนือคันจิ (ฟุริงานะ) ทิ้งเมื่ออ่านได้คานะล้วน · อ่านได้อย่างอื่นแปลว่าไม่ใช่คำอ่าน เก็บไว้
        if ruby[k]
            && t.text
                .chars()
                .all(|c| ('\u{3040}'..='\u{30FF}').contains(&c) || c.is_whitespace())
        {
            continue;
        }
        out.push(t);
    }
    Ok(out)
}

/// กรอบข้อความของซับแนวตั้ง (x y w h) จัดเป็นคอลัมน์ · คืนลำดับกรอบของแต่ละคอลัมน์ (ขวาไปซ้าย ในคอลัมน์บนลงล่าง) กับธงคอลัมน์คำอ่าน
/// คอลัมน์คำอ่าน แคบกว่า 0.6 เท่าของความกว้างกลาง อยู่ชิดขวาของคอลัมน์ที่กว้างกว่า (ห่างไม่ถึงครึ่งความกว้างกลาง) และช่วงแนวตั้งอยู่ในคอลัมน์นั้น
pub(crate) fn vertical_columns(cols: &[(u32, u32, u32, u32)]) -> (Vec<Vec<usize>>, Vec<bool>) {
    let mut ws: Vec<u32> = cols.iter().map(|c| c.2).collect();
    ws.sort_unstable();
    let mw = ws.get(ws.len() / 2).copied().unwrap_or(1) as f64;
    let ruby: Vec<bool> = cols
        .iter()
        .map(|c| {
            (c.2 as f64) < mw * 0.6
                && cols.iter().any(|d| {
                    (d.2 as f64) >= mw * 0.8
                        && c.0 as f64 >= d.0 as f64 + d.2 as f64 / 2.0
                        && (c.0 as f64) <= (d.0 + d.2) as f64 + mw * 0.5
                        && c.1 as f64 >= d.1 as f64 - mw * 0.5
                        && ((c.1 + c.3) as f64) <= (d.1 + d.3) as f64 + mw * 0.5
                })
        })
        .collect();
    // กรอบที่ช่วงแนวนอนซ้อนกันเกินครึ่งของกรอบที่แคบกว่าอยู่คอลัมน์เดียวกัน · คำอ่านอยู่กลุ่มของตัวเอง
    let mut groups: Vec<Vec<usize>> = Vec::new();
    let mut order: Vec<usize> = (0..cols.len()).collect();
    order.sort_by_key(|&k| std::cmp::Reverse(cols[k].0 + cols[k].2 / 2));
    for k in order {
        let c = cols[k];
        let same = groups.iter_mut().find(|g| {
            g.iter().all(|&j| ruby[j] == ruby[k])
                && g.iter().any(|&j| {
                    let d = cols[j];
                    let ov = (c.0 + c.2).min(d.0 + d.2) as i64 - c.0.max(d.0) as i64;
                    ov as f64 > c.2.min(d.2) as f64 * 0.5
                })
        });
        match same {
            Some(g) => g.push(k),
            None => groups.push(vec![k]),
        }
    }
    for g in &mut groups {
        g.sort_by_key(|&k| cols[k].1);
    }
    (groups, ruby)
}

/// บรรทัดที่น่าจะเป็นคำอ่านตัวเล็กเหนือคันจิ (ฟุริงานะ) ของซับญี่ปุ่น · ผู้ช่วยตรวจทาน T4
/// เตี้ยกว่า 0.6 เท่าของความสูงกลางของบรรทัด อยู่ชิดเหนือบรรทัดถัดไป (ห่างไม่เกินครึ่งความสูงกลาง) อยู่ในช่วงแนวนอนของบรรทัดนั้นและแคบกว่า 0.8 เท่า
/// เดิมอ่านเป็นบรรทัดแรกของข้อความ เช่น ほうこう นำหน้า 咆哮が聞こえる · ไม่ใช้กับไทย เพราะสระบนวรรณยุกต์ของไทยเป็นแถบเตี้ยเหมือนกัน
pub(crate) fn ruby_lines(lines: &[crate::ocr::ocrprep::Line]) -> Vec<bool> {
    let b: Vec<Option<(u32, u32, u32, u32)>> = lines
        .iter()
        .map(|l| crate::ocr::ocrprep::ink_bounds(&l.img, 40).map(|(x, y, w, h)| (x, l.y + y, w, h)))
        .collect();
    let mut hs: Vec<u32> = b.iter().flatten().map(|r| r.3).collect();
    let mut out = vec![false; lines.len()];
    if hs.len() < 2 {
        return out;
    }
    hs.sort_unstable();
    let mid = hs[hs.len() / 2] as f64;
    for k in 0..lines.len().saturating_sub(1) {
        let (Some(a), Some(n)) = (b[k], b[k + 1]) else {
            continue;
        };
        let short = (a.3 as f64) < mid * 0.6;
        let close = (n.1 as f64) - ((a.1 + a.3) as f64) <= mid * 0.5;
        let inside = (a.0 as f64) >= n.0 as f64 - mid * 0.5
            && ((a.0 + a.2) as f64) <= (n.0 + n.2) as f64 + mid * 0.5;
        let narrow = (a.2 as f64) < n.2 as f64 * 0.8;
        out[k] = short && close && inside && narrow && n.3 as f64 >= mid * 0.8;
    }
    out
}

/// ข้อความของทั้งภาพ
pub struct PageText {
    pub text: String,
    /// ความมั่นใจต่ำสุดของบรรทัดที่มีข้อความ
    pub conf: f32,
    /// บรรทัดที่มีหมึกแต่อ่านได้ว่าง
    pub blank: usize,
}

/// ข้อความของทั้งภาพ บรรทัดคั่นด้วยขึ้นบรรทัดใหม่ บรรทัดที่อ่านได้ว่างข้ามแต่นับไว้
pub fn read_text(ocr: &Path, img: &RgbaImage, o: &PaddleOpts) -> Result<PageText, String> {
    Ok(page_of(&read(ocr, img, o)?))
}

fn page_of(lines: &[LineText]) -> PageText {
    let kept: Vec<&LineText> = lines.iter().filter(|l| !l.text.is_empty()).collect();
    let conf = kept.iter().map(|l| l.conf).fold(f32::INFINITY, f32::min);
    let text: Vec<&str> = kept.iter().map(|l| l.text.as_str()).collect();
    PageText {
        text: text.join("\n"),
        conf: if kept.is_empty() { 0.0 } else { conf },
        blank: lines.len() - kept.len(),
    }
}

/// ความมั่นใจที่ถือว่าอ่านชัดแล้ว ไม่ต้องอ่านซ้ำแบบขาว
const SURE: f32 = 0.98;

/// ภาพนี้ควรลองอ่านแบบขาวไหม · ต้องมีจุดสี (ช่องสีต่างกันเกิน 40) เกิน 2% ของจุดทึบ ซับขาวดำเทาจึงอ่านรอบเดียวเหมือนเดิม
/// ตัวขาวขอบสีสดอย่างน้ำเงินไม่ลอง ทำขาวแล้วขอบสว่างเท่าตัวหนังสือ กลืนกันจนอ่านแย่ลง
fn whiten_helps(img: &RgbaImage) -> bool {
    let (mut ink, mut hue, mut white, mut vivid) = (0usize, 0usize, 0usize, 0usize);
    for p in img.pixels().filter(|p| p[3] > 40) {
        let (hi, lo) = (p[0].max(p[1]).max(p[2]), p[0].min(p[1]).min(p[2]));
        ink += 1;
        hue += usize::from(hi - lo > 40);
        white += usize::from(lo > 200);
        vivid += usize::from(hi > 240 && lo < 60);
    }
    hue * 50 > ink && !(white * 10 > ink && vivid * 10 > ink)
}

/// ทำให้ตัวอักษรสีเป็นสีขาวบนพื้นใส ใช้ค่าของช่องสีที่สว่างสุดในแต่ละจุด (BUGS ข้อ 983.1)
pub fn whiten(img: &RgbaImage) -> RgbaImage {
    let mut out = img.clone();
    for p in out.pixels_mut() {
        let v = p[0].max(p[1]).max(p[2]);
        *p = Rgba([v, v, v, p[3]]);
    }
    out
}

#[cfg(test)]
#[path = "paddle_tests.rs"]
mod tests;
