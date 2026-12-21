//! แบ่งภาพซับเป็นบรรทัด ตามแถวมีหมึก ตามแถวใสหรือดำ และแบบ Subtitle Edit
//! แยกจาก ocrprep.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::blobs::split_by_components;
use super::*;

// ---------------------------------------------------------------- แบ่งบรรทัด

/// บรรทัดหนึ่งในภาพ · y คือแถวบนสุดในภาพเดิม · img กว้างเท่าภาพเดิม
#[derive(Debug, Clone)]
pub struct Line {
    pub y: u32,
    pub h: u32,
    pub img: RgbaImage,
}

/// แถวที่มีจุดทึบเกิน 40 อย่างน้อยหนึ่งจุด (ค่าเดียวกับตอนลองกับซับ ACCA)
fn ink_rows(img: &RgbaImage, min_alpha: u8) -> Vec<bool> {
    (0..img.height())
        .map(|y| (0..img.width()).any(|x| img.get_pixel(x, y)[3] > min_alpha))
        .collect()
}

/// ช่วงแถวที่มีหมึกติดกัน (เริ่ม, สิ้นสุดแบบไม่รวม)
fn runs(rows: &[bool]) -> Vec<(u32, u32)> {
    let mut out = vec![];
    let mut y = 0usize;
    while y < rows.len() {
        if !rows[y] {
            y += 1;
            continue;
        }
        let s = y;
        while y < rows.len() && rows[y] {
            y += 1;
        }
        out.push((s as u32, y as u32));
    }
    out
}

/// ต่อแถบบางเข้าบรรทัดของมัน · แถบที่สูงไม่ถึง 45% ของแถบที่สูงที่สุด (เกณฑ์เดียวกับเครื่องหมายลอยในตัวหาเส้นฐานของ Subtitle Edit)
/// คือสระบน วรรณยุกต์ สระล่าง จุด หรือเครื่องหมายเหนือตัวอักษร · ต่อเข้าบรรทัดหลักที่ช่องว่างใกล้กว่า เท่ากันเลือกบรรทัดล่าง (ของที่ลอยเหนือบรรทัดพบบ่อยกว่า)
/// ช่องว่างไกลเกินครึ่งความสูงของบรรทัดหลักนั้น ไม่ต่อ เป็นบรรทัดของตัวเอง (บรรทัดที่มีแต่จุดสามจุด ขีด)
pub fn merge_marks(runs: &[(u32, u32)]) -> Vec<(u32, u32)> {
    if runs.len() < 2 {
        return runs.to_vec();
    }
    let tallest = runs.iter().map(|r| r.1 - r.0).max().unwrap_or(0);
    let main: Vec<bool> = runs
        .iter()
        .map(|r| (r.1 - r.0) * 100 >= tallest * 45)
        .collect();
    let mut groups: Vec<(u32, u32)> = runs
        .iter()
        .zip(&main)
        .filter(|(_, m)| **m)
        .map(|(r, _)| *r)
        .collect();
    if groups.is_empty() {
        return runs.to_vec();
    }
    let mut alone: Vec<(u32, u32)> = vec![];
    for (r, m) in runs.iter().zip(&main) {
        if *m {
            continue;
        }
        // บรรทัดหลักที่อยู่ใต้กับเหนือแถบนี้
        let below = groups
            .iter()
            .enumerate()
            .filter(|(_, g)| g.0 >= r.1)
            .min_by_key(|(_, g)| g.0 - r.1)
            .map(|(i, g)| (i, g.0 - r.1, g.1 - g.0));
        let above = groups
            .iter()
            .enumerate()
            .filter(|(_, g)| g.1 <= r.0)
            .min_by_key(|(_, g)| r.0 - g.1)
            .map(|(i, g)| (i, r.0 - g.1, g.1 - g.0));
        let pick = match (below, above) {
            (Some(b), Some(a)) => {
                if b.1 <= a.1 {
                    Some(b)
                } else {
                    Some(a)
                }
            }
            (b, a) => b.or(a),
        };
        match pick {
            Some((i, gap, h)) if gap * 2 <= h.max(4) => {
                let g = &mut groups[i];
                g.0 = g.0.min(r.0);
                g.1 = g.1.max(r.1);
            }
            _ => alone.push(*r),
        }
    }
    groups.extend(alone);
    groups.sort();
    groups
}

/// แบ่งภาพเป็นบรรทัดจากแถวที่ใส แล้วต่อแถบบางเข้าบรรทัดของมัน (merge_marks) · ใช้ก่อนส่งให้ PaddleOCR กับ Tesseract
pub fn split_lines(img: &RgbaImage) -> Vec<Line> {
    split_lines_alpha(img, 40)
}

/// แบ่งทีละก้อนหมึกทั้งภาพ แทนการแบ่งทีละแถวแบบเดิม (merge_marks) · สระล่างของบรรทัดบนกับสระบนวรรณยุกต์ของบรรทัดล่างอยู่แถวเดียวกันได้
/// โดยไม่มีแถวใสคั่น แบ่งทีละแถวแล้วสระบนของบรรทัดล่างไปติดบรรทัดบน · ภาพของแต่ละบรรทัดลบหมึกของบรรทัดอื่นออกแล้ว
/// (เจอตอนเทส 16 พ.ย. 2569 ซับไทย "ปู่ของฉันเล่าว่า" ได้สระบนของบรรทัดล่างติดมา PaddleOCR อ่านเป็นขีดสองข้าง)
pub fn split_lines_alpha(img: &RgbaImage, min_alpha: u8) -> Vec<Line> {
    split_by_components(img, min_alpha)
        .into_iter()
        .map(|(y, im)| Line {
            y,
            h: im.height(),
            img: im,
        })
        .collect()
}

/// แถวนี้ใสทั้งแถว (alpha เป็น 0 ทุกจุด) · ตาม NikseBitmap2.IsLineTransparent
fn row_clear(img: &RgbaImage, y: u32) -> bool {
    y >= img.height() || (0..img.width()).all(|x| img.get_pixel(x, y)[3] == 0)
}

fn copy_rows(img: &RgbaImage, y: u32, h: u32) -> Line {
    let h = h.min(img.height().saturating_sub(y));
    Line {
        y,
        h,
        img: image::imageops::crop_imm(img, 0, y, img.width(), h).to_image(),
    }
}

/// ตัวแบ่งบรรทัดของ Subtitle Edit นับแถวที่ไม่ใสหรือไม่ดำ (alpha > 20 และ R+G+B > 20) · ส่วนบนที่สูงไม่เกิน 15 จุดต่อเข้าบรรทัดถัดไป
/// ตาม NikseBitmapImageSplitter2.SplitToLinesTransparentOrBlack
pub fn split_lines_transparent_or_black(img: &RgbaImage) -> Vec<Line> {
    let (mut start, mut size) = (0u32, 0u32);
    let mut parts = vec![];
    for y in 0..img.height() {
        let clear = (0..img.width()).all(|x| {
            let c = img.get_pixel(x, y);
            !(c[3] > 20 && c[0] as u32 + c[1] as u32 + c[2] as u32 > 20)
        });
        if clear {
            if size > 2 && size <= 15 {
                size += 1;
            } else {
                if size > 8 {
                    parts.push(copy_rows(img, start, size + 1));
                }
                size = 0;
                start = y;
            }
        } else {
            size += 1;
        }
    }
    if size > 2 {
        parts.push(if size == img.height() {
            Line {
                y: start,
                h: size,
                img: img.clone(),
            }
        } else {
            copy_rows(img, start, size + 1)
        });
    }
    parts
}

/// ตัวแบ่งบรรทัดของ Subtitle Edit · ส่วนบนที่สูงไม่เกิน min_line_height (จุดของ i) ต่อเข้าบรรทัดถัดไป
/// ส่วนห้อยใต้บรรทัด (หางของ g ที่แยกแถว) ต่อเข้าบรรทัดเดิม · ภาพเป็นบรรทัดเดียวสูงเกิน 100 ใช้ตัวแบ่งแบบไม่ใสหรือไม่ดำ
/// ตาม NikseBitmapImageSplitter2.SplitToLines (average_line_height ไม่ใช้ แบบแบ่งเข้มขึ้นทำในขั้น 5 ถ้าจำเป็น)
pub fn split_lines_se(img: &RgbaImage, min_line_height: u32) -> Vec<Line> {
    split_lines_se_ex(img, min_line_height).0
}

/// เหมือน split_lines_se และบอกด้วยว่าไปทางภาพทึบทั้งภาพ (split_lines_transparent_or_black) ไหม · ทางนั้น Subtitle Edit ไม่ลองแบ่งแบบเข้มต่อ
pub fn split_lines_se_ex(img: &RgbaImage, min_line_height: u32) -> (Vec<Line>, bool) {
    let h = img.height();
    let (mut start, mut size) = (0u32, 0u32);
    let mut parts = vec![];
    for y in 0..h {
        if row_clear(img, y) {
            let mut appendix = y + min_line_height >= h;
            if !appendix && y + 10 < h && size > min_line_height && min_line_height > 15 {
                let near = (1..=5).all(|k| row_clear(img, y + k));
                if !near && (6..=9).all(|k| row_clear(img, y + k)) {
                    appendix = true;
                }
            }
            if appendix || (size > 1 && size <= min_line_height) {
                size += 1;
            } else {
                if size > 1 {
                    parts.push(copy_rows(img, start, size + 1));
                }
                size = 0;
                start = y;
            }
        } else {
            size += 1;
        }
    }
    if size > 1 {
        if size == h {
            if size > 100 {
                return (split_lines_transparent_or_black(img), true);
            }
            parts.push(Line {
                y: start,
                h: size,
                img: img.clone(),
            });
        } else {
            parts.push(copy_rows(img, start, size + 1));
        }
    }
    (parts, false)
}
