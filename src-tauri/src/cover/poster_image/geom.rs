//! ค่าครอปกับการทำรูปตามค่าครอป หมุน พลิก เอียง ตัด เติมขอบ ครอปละเอียด · แยกจาก poster_image.rs ตอนจัดรูปแบบแล้วเกิน 450 บรรทัด (BUGS ข้อ 692)
use image::{Rgb, RgbImage, imageops};
use serde::{Deserialize, Serialize};

use super::{OUT_H, OUT_W};

/// ค่าที่ผู้ใช้ตั้งในหน้าต่างครอป · กรอบเป็นสัดส่วน 0–1 ของรูปหลังหมุนและพลิกแล้ว
#[derive(Deserialize, Serialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Geometry {
    /// 0 90 180 270 หมุนตามเข็มนาฬิกา
    pub rotate: u16,
    /// พลิกซ้ายขวา (ทำหลังหมุน)
    pub flip: bool,
    /// "free" ครอปละเอียด รูปที่ได้สัดส่วนตามกรอบที่ลาก (BUGS ข้อ 682.3)
    /// "crop" ตัดให้พอดี 2 : 3 · "pad" เติมขอบ · "original" ตามรูปเดิม คงสัดส่วน (ปกแนวนอนเป็นแนวนอน)
    pub mode: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    /// สีขอบตอนเติมขอบ "#rrggbb"
    pub pad: String,
    /// ปรับเอียงกี่องศา ตามเข็มนาฬิกา ทำหลังหมุนและพลิก ขยายภาพให้เต็มกรอบไม่มีมุมว่าง (แผนจับคู่รูปปก · หน้าจออื่นไม่ส่งค่านี้ได้ 0)
    #[serde(default)]
    pub tilt: f64,
    /// ตอนตัดให้พอดี "wide" กรอบ 16 : 9 ได้รูปไม่เกิน 1920 × 1080 · ว่าง กรอบ 2 : 3 แบบเดิม (ปกนอนของระบบจับคู่รูปปก)
    #[serde(default)]
    pub aspect: String,
}

/// ปกนอนที่ตัดกรอบ 16 : 9
pub const WIDE_W: u32 = 1920;
pub const WIDE_H: u32 = 1080;

/// ปรับเอียง ขยายภาพจากจุดกลางพอให้เต็มกรอบเดิมไม่มีมุมว่าง · หน้าต่างครอปใช้สูตรขยายเดียวกันในตัวอย่าง (CropDialog tiltScale)
/// เดินทุกจุดของรูปผลลัพธ์ หาจุดในรูปเดิมด้วยการหมุนกลับ เฉลี่ยสี่จุดรอบ ๆ
pub fn tilt_fill(src: &RgbImage, deg: f64) -> RgbImage {
    let (w, h) = src.dimensions();
    let (fw, fh) = (w as f64, h as f64);
    let th = deg.to_radians();
    let (sin, cos) = th.sin_cos();
    let k = ((fw * cos.abs() + fh * sin.abs()) / fw).max((fw * sin.abs() + fh * cos.abs()) / fh);
    let (cx, cy) = (fw / 2.0, fh / 2.0);
    let raw = src.as_raw();
    let stride = w as usize * 3;
    let mut out = RgbImage::new(w, h);
    for (y, row) in out.as_mut().chunks_exact_mut(stride).enumerate() {
        let dy = y as f64 + 0.5 - cy;
        for (x, px) in row.as_chunks_mut::<3>().0.iter_mut().enumerate() {
            let dx = x as f64 + 0.5 - cx;
            let sx = (cx + (dx * cos + dy * sin) / k - 0.5).clamp(0.0, fw - 1.0);
            let sy = (cy + (-dx * sin + dy * cos) / k - 0.5).clamp(0.0, fh - 1.0);
            let (x0, y0) = (sx.floor() as usize, sy.floor() as usize);
            let (x1, y1) = ((x0 + 1).min(w as usize - 1), (y0 + 1).min(h as usize - 1));
            let (ax, ay) = (sx - x0 as f64, sy - y0 as f64);
            for (c, v) in px.iter_mut().enumerate() {
                let at = |xx: usize, yy: usize| raw[yy * stride + xx * 3 + c] as f64;
                let top = at(x0, y0) * (1.0 - ax) + at(x1, y0) * ax;
                let bot = at(x0, y1) * (1.0 - ax) + at(x1, y1) * ax;
                *v = (top * (1.0 - ay) + bot * ay).round() as u8;
            }
        }
    }
    out
}

fn parse_color(s: &str) -> Rgb<u8> {
    let h = s.trim_start_matches('#');
    let v = |i: usize| u8::from_str_radix(h.get(i..i + 2).unwrap_or("ff"), 16).unwrap_or(255);
    Rgb([v(0), v(2), v(4)])
}

/// ด้านยาวสูงสุดที่ยอมคงขนาดเดิมตอนปิดสวิตช์ย่อรูป · ใหญ่กว่านี้ย่อเป็นขนาดปกติ
pub const KEEP_MAX: u32 = 6000;

/// ย่อรูปเป็นขนาดที่ขอ · ขนาดเท่าเดิมคืนรูปเดิม ไม่คำนวณจุดภาพซ้ำให้เบลอ
fn sized(img: RgbImage, w: u32, h: u32) -> RgbImage {
    if img.dimensions() == (w, h) {
        return img;
    }
    crate::app::imgresize::rgb(&img, w, h, crate::app::imgresize::Q::Sharp)
}

/// ย่อให้ด้านยาวไม่เกิน base คงสัดส่วน · เล็กกว่า base คงขนาดจริง
fn cap_long(img: RgbImage, base: u32, shrink: bool) -> RgbImage {
    let (w, h) = img.dimensions();
    let long = w.max(h);
    if !shrink || long <= base {
        return img;
    }
    let k = base as f64 / long as f64;
    let side = |v: u32| ((v as f64 * k).round() as u32).max(1);
    sized(img, side(w), side(h))
}

/// หมุน พลิก ครอปหรือเติมขอบ · คืนรูปกับขนาดส่วนที่ครอปจริงในรูปต้นฉบับ (พิกเซล)
/// shrink = สวิตช์ ย่อรูปโปสเตอร์ที่ใหญ่เกิน ในหน้าตั้งค่า · เปิด รูปที่ใหญ่กว่า 1000 × 1500 ย่อลง · ปิด คงความละเอียดเดิม
/// 🔴 รูปที่เล็กกว่าไม่ขยาย เก็บขนาดจริงทุกแบบ ขยายแล้วรายละเอียดไม่เพิ่ม คนดูซูมเองได้ (พี่กันสั่ง 19 ธ.ค. 2569 BUGS ข้อ 735)
pub fn render(src: &RgbImage, g: &Geometry, shrink: bool) -> (RgbImage, (u32, u32)) {
    let turned: RgbImage = match g.rotate % 360 {
        90 => imageops::rotate90(src),
        180 => imageops::rotate180(src),
        270 => imageops::rotate270(src),
        _ => src.clone(),
    };
    let turned = if g.flip {
        imageops::flip_horizontal(&turned)
    } else {
        turned
    };
    let turned = if g.tilt.abs() > 0.001 {
        tilt_fill(&turned, g.tilt)
    } else {
        turned
    };
    let (w, h) = turned.dimensions();
    // รูปใหญ่มาก (ด้านยาวเกิน KEEP_MAX) ย่อเสมอแม้ปิดสวิตช์ · เติมขอบภาพพาโนรามาแล้วกรอบใหญ่เกินที่ JPG รับได้ (65,535 px) และกินหน่วยความจำหลายร้อย MB
    let shrink = shrink || w.max(h) > KEEP_MAX;
    if g.mode == "original" {
        // ตามรูปเดิม ไม่ตัด ไม่เติมขอบ คงสัดส่วน ปกแนวนอนจึงเป็นแนวนอน
        // (พี่กัน 7 พ.ย. 2569 *"ถ้าเราเอาโปสเตอร์แบบเเนวนอนมา มันก็จะเเสดงเป็เเเนวนอนด้วยนะ"*)
        return (cap_long(turned, OUT_H, shrink), (w, h));
    }
    if g.mode == "pad" {
        return (pad_to_cover(turned, &g.pad, shrink), (w, h));
    }
    let cx = ((g.x.clamp(0.0, 1.0) * w as f64).round() as u32).min(w - 1);
    let cy = ((g.y.clamp(0.0, 1.0) * h as f64).round() as u32).min(h - 1);
    let cw = ((g.w.clamp(0.0, 1.0) * w as f64).round() as u32).clamp(1, w - cx);
    let ch = ((g.h.clamp(0.0, 1.0) * h as f64).round() as u32).clamp(1, h - cy);
    let part = imageops::crop_imm(&turned, cx, cy, cw, ch).to_image();
    if g.mode == "free" {
        // ครอปละเอียดลากกรอบสัดส่วนไหนก็ได้ รูปที่ได้สัดส่วนตามกรอบ
        // เดิมยัดลงกรอบ 2 : 3 เสมอ ภาพโดนยืดหรือบีบ ไม่ตรงกับตัวอย่าง (BUGS ข้อ 682.3)
        let base = if g.aspect == "wide" { WIDE_W } else { OUT_H };
        return (cap_long(part, base, shrink), (cw, ch));
    }
    (fit_cover(part, g.aspect == "wide", shrink), (cw, ch))
}

/// ทั้งรูปอยู่ในกรอบ 2 : 3 ไม่ตัดส่วนไหนเลย ที่ว่างเติมสีขอบ · กรอบใหญ่ตามรูปเดิม เปิดสวิตช์ย่อได้ไม่เกิน 1000 × 1500
fn pad_to_cover(img: RgbImage, color: &str, shrink: bool) -> RgbImage {
    let (w, h) = img.dimensions();
    let fit = (w as f64 / OUT_W as f64).max(h as f64 / OUT_H as f64);
    let k = if shrink { fit.min(1.0) } else { fit };
    let side = |v: u32| ((v as f64 * k).round() as u32).max(1);
    let (cw, ch) = (side(OUT_W), side(OUT_H));
    let scale = (cw as f64 / w as f64).min(ch as f64 / h as f64);
    let nw = ((w as f64 * scale).round() as u32).clamp(1, cw);
    let nh = ((h as f64 * scale).round() as u32).clamp(1, ch);
    let small = sized(img, nw, nh);
    let mut canvas = RgbImage::from_pixel(cw, ch, parse_color(color));
    imageops::overlay(
        &mut canvas,
        &small,
        ((cw - nw) / 2) as i64,
        ((ch - nh) / 2) as i64,
    );
    canvas
}

/// ส่วนที่ตัดแล้วเป็นปก 2 : 3 หรือปกนอน 16 : 9 · ใหญ่เกินและเปิดสวิตช์ย่อได้ 1000 × 1500 หรือ 1920 × 1080 นอกนั้นคงขนาดจริง
/// ปกนอนเฉพาะเมื่อกรอบที่ตัดเป็น 16 : 9 จริง (คลาดได้ 3%) · เดิมเชื่อค่า aspect อย่างเดียว กรอบ 2 : 3 ที่ติดค่าปกนอนมาถูกบีบลง 1920 × 1080 (AUDIT 12 พ.ย. 2569 ข้อ 8)
fn fit_cover(part: RgbImage, wide: bool, shrink: bool) -> RgbImage {
    let (cw, ch) = part.dimensions();
    let wide =
        wide && ((cw as f64 / ch as f64) / (WIDE_W as f64 / WIDE_H as f64) - 1.0).abs() < 0.03;
    let (bw, bh) = if wide {
        (WIDE_W, WIDE_H)
    } else {
        (OUT_W, OUT_H)
    };
    if shrink && cw > bw {
        return sized(part, bw, bh);
    }
    // กรอบเป็นสัดส่วนปกอยู่แล้ว ต่างแค่จุดเดียวจากการปัดเศษไม่ต้องคำนวณภาพใหม่ทั้งใบ
    let want = ((cw as f64 * bh as f64 / bw as f64).round() as u32).max(1);
    if want.abs_diff(ch) <= 1 {
        return part;
    }
    sized(part, cw, want)
}

/// กรอบ 16 : 9 ใหญ่สุดที่อยู่กลางรูป · ค่าเป็นสัดส่วนของรูปหลังหมุน
pub fn default_crop_wide(w: u32, h: u32) -> (f64, f64, f64, f64) {
    let target = WIDE_W as f64 / WIDE_H as f64;
    let ratio = w as f64 / h as f64;
    if ratio > target {
        let cw = target / ratio;
        ((1.0 - cw) / 2.0, 0.0, cw, 1.0)
    } else {
        let ch = ratio / target;
        (0.0, (1.0 - ch) / 2.0, 1.0, ch)
    }
}

/// กรอบ 2 : 3 ใหญ่สุดที่อยู่กลางรูป (ซูม 100%) · ค่าเป็นสัดส่วนของรูปหลังหมุน
pub fn default_crop(w: u32, h: u32) -> (f64, f64, f64, f64) {
    let target = OUT_W as f64 / OUT_H as f64;
    let ratio = w as f64 / h as f64;
    if ratio > target {
        let cw = target / ratio;
        ((1.0 - cw) / 2.0, 0.0, cw, 1.0)
    } else {
        let ch = ratio / target;
        (0.0, (1.0 - ch) / 2.0, 1.0, ch)
    }
}
