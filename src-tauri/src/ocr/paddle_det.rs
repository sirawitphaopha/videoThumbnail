//! ตัวหาบรรทัดของ PaddleOCR สำหรับซับแนวตั้ง · แยกจาก paddle.rs 12 ธ.ค. 2569 เนื้อโค้ดย้ายมาตรง ๆ ไม่ได้แก้ (BUGS ข้อ 464.5 กฎขนาดไฟล์ BUGS ข้อ 173)
use super::*;

// ---------------------------------------------------------------- ตัวหาบรรทัด (det) สำหรับซับแนวตั้ง

pub struct Det {
    session: Mutex<Session>,
    thresh: f32,
    box_thresh: f32,
    unclip: f32,
}

/// กรอบข้อความที่หาได้ในภาพ x y กว้าง สูง
pub type Rect = (u32, u32, u32, u32);

fn yml_num(yml: &str, key: &str, def: f32) -> f32 {
    yml.lines()
        .find_map(|l| {
            l.trim()
                .strip_prefix(&format!("{key}:"))
                .and_then(|v| v.trim().parse().ok())
        })
        .unwrap_or(def)
}

impl Det {
    pub fn load(ocr: &Path, model: &Path) -> Result<Det, String> {
        ensure_env(ocr)?;
        let yml = std::fs::read_to_string(model.join("inference.yml")).unwrap_or_default();
        Ok(Det {
            session: Mutex::new(open_session(model)?),
            thresh: yml_num(&yml, "thresh", 0.2),
            box_thresh: yml_num(&yml, "box_thresh", 0.45),
            unclip: yml_num(&yml, "unclip_ratio", 1.4),
        })
    }

    /// หากรอบข้อความ · ภาพวางบนพื้นดำเผื่อขอบ 16 จุด ย่อให้ด้านยาวไม่เกิน 960 แล้วปัดทั้งสองด้านเป็นพหุคูณของ 32
    /// ปรับค่าแบบ ImageNet (ลำดับ BGR ตามที่ PaddleOCR อ่าน) · แผนที่ความน่าจะเป็นเกิน thresh เป็นจุดข้อความ หากลุ่มที่ติดกัน
    /// กลุ่มที่ค่าเฉลี่ยไม่ถึง box_thresh ทิ้ง · ขยายกรอบด้วยระยะ พื้นที่ × unclip ÷ เส้นรอบรูป แบบ DBPostProcess
    pub fn boxes(&self, img: &RgbaImage) -> Result<Vec<Rect>, String> {
        let pad = 16u32;
        let rgb = crate::ocr::ocrprep::on_black(img, pad);
        let (w0, h0) = rgb.dimensions();
        let scale = (960.0 / w0.max(h0) as f64).min(1.0);
        let r32 = |v: f64| (((v / 32.0).round() as u32).max(1)) * 32;
        let (w, h) = (r32(w0 as f64 * scale), r32(h0 as f64 * scale));
        let im = image::imageops::resize(&rgb, w, h, image::imageops::FilterType::Triangle);
        let plane = (w * h) as usize;
        let mut data = vec![0f32; 3 * plane];
        let (mean, std) = ([0.485f32, 0.456, 0.406], [0.229f32, 0.224, 0.225]);
        for (x, y, p) in im.enumerate_pixels() {
            let i = (y * w + x) as usize;
            for (c, v) in [p[2], p[1], p[0]].into_iter().enumerate() {
                data[c * plane + i] = (v as f32 / 255.0 - mean[c]) / std[c];
            }
        }
        let input = Tensor::from_array(([1usize, 3, h as usize, w as usize], data))
            .map_err(|e| e.to_string())?;
        let mut s = self.session.lock_or_recover();
        let out = s
            .run(ort::inputs![input])
            .map_err(|e| format!("ตัวหาบรรทัดของ PaddleOCR ทำงานไม่สำเร็จ ({e})"))?;
        let (shape, prob) = out[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let (ph, pw) = (
            shape[shape.len() - 2] as usize,
            shape[shape.len() - 1] as usize,
        );
        let found = db_boxes(prob, pw, ph, self.thresh, self.box_thresh, self.unclip);
        // กลับเป็นพิกัดของภาพเดิม (หักขอบที่เผื่อ)
        let (sx, sy) = (w0 as f64 / pw as f64, h0 as f64 / ph as f64);
        Ok(found
            .into_iter()
            .filter_map(|(x, y, bw, bh)| {
                let x0 = ((x as f64 * sx) as i64 - pad as i64).max(0) as u32;
                let y0 = ((y as f64 * sy) as i64 - pad as i64).max(0) as u32;
                // ค่าติดลบ (กรอบอยู่ในขอบที่เผื่อ) แปลงเป็น u32 แล้ววนเป็นเลขใหญ่มาก จึงหนีบไว้ในภาพ (ผู้ช่วยตรวจทาน R17)
                let x1 = (((x + bw) as f64 * sx) as i64 - pad as i64).clamp(0, img.width() as i64)
                    as u32;
                let y1 = (((y + bh) as f64 * sy) as i64 - pad as i64).clamp(0, img.height() as i64)
                    as u32;
                (x1 > x0 + 2 && y1 > y0 + 2).then_some((x0, y0, x1 - x0, y1 - y0))
            })
            .collect())
    }
}

/// หากลุ่มจุดข้อความจากแผนที่ความน่าจะเป็น (ติดกันสี่ทิศ) เป็นกรอบตั้งตรง · ตาม DBPostProcess แบบกรอบสี่เหลี่ยม (ซับไม่เอียง)
pub fn db_boxes(
    prob: &[f32],
    w: usize,
    h: usize,
    thresh: f32,
    box_thresh: f32,
    unclip: f32,
) -> Vec<Rect> {
    let mut seen = vec![false; w * h];
    let mut out = vec![];
    let mut stack = vec![];
    for start in 0..w * h {
        if seen[start] || prob[start] <= thresh {
            continue;
        }
        seen[start] = true;
        stack.push(start);
        let (mut x0, mut y0, mut x1, mut y1) = (w, h, 0usize, 0usize);
        let (mut sum, mut n) = (0f32, 0usize);
        while let Some(i) = stack.pop() {
            let (x, y) = (i % w, i / w);
            x0 = x0.min(x);
            y0 = y0.min(y);
            x1 = x1.max(x);
            y1 = y1.max(y);
            sum += prob[i];
            n += 1;
            let mut push = |j: usize| {
                if !seen[j] && prob[j] > thresh {
                    seen[j] = true;
                    stack.push(j);
                }
            };
            if x > 0 {
                push(i - 1);
            }
            if x + 1 < w {
                push(i + 1);
            }
            if y > 0 {
                push(i - w);
            }
            if y + 1 < h {
                push(i + w);
            }
        }
        let (bw, bh) = ((x1 - x0 + 1) as f32, (y1 - y0 + 1) as f32);
        if bw.min(bh) < 3.0 || sum / (n as f32) < box_thresh {
            continue;
        }
        let d = bw * bh * unclip / (2.0 * (bw + bh));
        let nx0 = (x0 as f32 - d).max(0.0) as u32;
        let ny0 = (y0 as f32 - d).max(0.0) as u32;
        let nx1 = ((x1 + 1) as f32 + d).min(w as f32) as u32;
        let ny1 = ((y1 + 1) as f32 + d).min(h as f32) as u32;
        out.push((nx0, ny0, nx1 - nx0, ny1 - ny0));
    }
    out
}
