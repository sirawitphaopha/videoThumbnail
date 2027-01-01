//! ตัวสอนเองของชั้นหนัง (แผน OCR ขั้น 7 · BUGS ข้อ 143 คำเคาะ ⑪) อ่านภาษาที่มีสระวรรณยุกต์ซ้อนบนล่างอย่างภาษาไทย
//! nOCR กับ Binary OCR ตัดตัวอักษรตามแนวตั้ง พยัญชนะกับสระบนวรรณยุกต์ที่ซ้อนกันจึงกลายเป็นชิ้นเดียว จำนวนแบบที่ต้องสอนบานตามทุกคู่ที่ซ้อน
//! ตัวนี้แยกทีละก้อนหมึก จัดว่าก้อนไหนเป็นตัวหลัก ก้อนไหนอยู่เหนือหรือใต้แถบตัวอักษร ผูกก้อนบนล่างกับตัวหลักที่อยู่ใต้หรือเหนือมัน
//! เทียบทีละก้อนด้วยเส้นแบบ nOCR (ฐานเป็นไฟล์ .nocr ใช้ตัวจับคู่ หน้าต่างสอน และหน้าต่างแก้ฐานชุดเดียวกับ nOCR)
//! แล้วเรียงเป็นข้อความตามลำดับที่ภาษาไทยเก็บ ตัวหลัก สระล่าง สระบน วรรณยุกต์ · นิคหิตกับสระอาต่อเป็นสระอำ
//! ฝึกจากฟอนต์ได้เอง วาดพยางค์ที่รู้ว่าก้อนไหนคืออะไร (พยัญชนะกับสระบนสองชั้น) แล้วสอนทีละก้อน
//! ไม่ได้แปลจากโปรแกรมอื่น ใช้ตัวจับคู่ nOCR (nocr.rs) และตัวสร้างเส้น (nocr_lines.rs) ที่แปลจาก Subtitle Edit

use crate::ocr::nocr::{Bmp, NChar, NOcrDb, Piece, Placement};
use crate::ocr::nocr_lines::{Algo, Rng, generate};
use crate::ocr::nocr_text::{Hit, LineRead, ReadOut, merge_italic};
use image::RgbaImage;
use std::collections::{HashMap, HashSet};
use std::path::Path;

// ---------------------------------------------------------------- ข้อความ

/// ค่าที่ใช้อ่าน
/// ความเยื้องของตัวเอียงต่อความสูง ราว tan 12 องศา (ตัวเอียงของ libass กับ SeConv) ใช้ชดเชยตอนผูกก้อนบน (BUGS ข้อ 500.9)
const ITALIC_SKEW: f32 = 0.21;

#[derive(Clone)]
pub struct OwnOpts {
    pub max_wrong: i32,
    pub teach: bool,
}
impl Default for OwnOpts {
    fn default() -> Self {
        OwnOpts {
            max_wrong: 25,
            teach: false,
        }
    }
}

/// ช่องระหว่างกลุ่มที่นับเป็นเว้นวรรค เทียบความสูงแถบ · หาช่วงกระโดดใหญ่สุดของช่องที่เรียงแล้วแบบตัวตรวจเว้นวรรคของ nOCR ไม่เจอใช้ 0.35
fn space_threshold(gaps: &[f64]) -> f64 {
    let mut g = gaps.to_vec();
    g.sort_by(f64::total_cmp);
    let (mut best, mut thr) = (0.0, 0.35);
    for w in g.windows(2) {
        let (lo, hi) = (w[0], w[1]);
        if hi < 0.25 || lo > 0.9 || hi - lo < 0.1 {
            continue;
        }
        let r = hi / lo.max(0.03);
        if r > best {
            best = r;
            thr = (lo + hi) / 2.0;
        }
    }
    if best >= 1.5 { thr } else { 0.35 }
}

/// ภาพบรรทัดเป็นชิ้นตามลำดับการอ่าน (ใช้กับหน้าต่างสอน) · ชิ้นของกลุ่มเรียง ตัวหลัก ก้อนล่าง ก้อนบน
pub fn line_pieces(l: &Layout, y_off: i32) -> Vec<(Piece, usize)> {
    let mut v = vec![];
    for g in &l.groups {
        for &i in g.bases.iter().chain(&g.below).chain(&g.above) {
            let b = &l.blobs[i];
            let mut p = Piece::glyph(b.x0, b.y0 + y_off, b.bmp.clone());
            p.top = l.margin(b);
            v.push((p, i));
        }
    }
    v
}

/// ตัวอ่านของตัวสอนเอง
#[derive(Default)]
pub struct OwnReader;

impl OwnReader {
    /// อ่านภาพซับหนึ่งภาพ · ภาพสองสี แบ่งบรรทัดทีละก้อนหมึก (ocrprep) จัดผังแต่ละบรรทัด เทียบทีละก้อน แล้วเรียงเป็นข้อความ
    /// pieces ของผลคือทุกก้อนทุกบรรทัดตามลำดับการอ่าน letter ของการหยุดสอนชี้ในรายการนี้ · skip กับ run_once ชี้ด้วยลำดับเดียวกัน
    pub fn read(
        &self,
        db: &NOcrDb,
        img: &Bmp,
        o: &OwnOpts,
        skip: &HashSet<usize>,
        run_once: &HashMap<usize, String>,
    ) -> ReadOut {
        let empty = || {
            ReadOut::Done(LineRead {
                text: String::new(),
                hits: vec![],
                pieces: vec![],
                parent: img.clone(),
                space_px: 0,
                unknown: 0,
            })
        };
        if img.width() == 0 || img.height() == 0 {
            return empty();
        }
        // แบ่งบรรทัดจากภาพเดิมด้วยตัวแบ่งที่ใช้กับ PaddleOCR ก่อน แล้วค่อยทำภาพสองสีทีละบรรทัด
        // (แบ่งจากภาพสองสีแล้วสระบนบางตัวแยกเป็นบรรทัดของตัวเอง เจอตอนเทส 16 พ.ย. 2569)
        let thr2 = crate::ocr::ocrprep::two_color_threshold(img);
        let parent = crate::ocr::ocrprep::make_two_color(img, thr2);
        let lines = crate::ocr::ocrprep::split_lines(img);
        let mut pieces: Vec<Piece> = vec![];
        let mut hits: Vec<Hit> = vec![];
        let mut unknown = 0;
        for (li, line) in lines.iter().enumerate() {
            if li > 0 {
                hits.push(Hit::text("\n", None));
                // ชิ้นคั่นบรรทัด ขยายกรอบตอนสอนไม่ข้ามไปบรรทัดถัดไป
                pieces.push(Piece::special("\n"));
            }
            let (h0, p0, u0) = (hits.len(), pieces.len(), unknown);
            for skew in [0.0f32, ITALIC_SKEW] {
                if skew > 0.0 {
                    // รอบแรกตัวหลักส่วนใหญ่เป็นตัวเอียง อ่านบรรทัดใหม่โดยชดเชยความเยื้องของก้อนบน
                    let it = hits[h0..].iter().filter(|h| !h.text.trim().is_empty());
                    let (n, ni) = it.fold((0, 0), |(n, ni), h| (n + 1, ni + usize::from(h.italic)));
                    if n == 0 || ni * 2 <= n {
                        break;
                    }
                    hits.truncate(h0);
                    pieces.truncate(p0);
                    unknown = u0;
                }
                let l = layout_skew(
                    blobs(&crate::ocr::ocrprep::make_two_color(&line.img, thr2)),
                    skew,
                );
                let start = pieces.len();
                let lp = line_pieces(&l, line.y as i32);
                let seq: Vec<usize> = lp.iter().map(|(_, bi)| *bi).collect();
                let order: HashMap<usize, usize> = lp
                    .iter()
                    .enumerate()
                    .map(|(k, (_, bi))| (*bi, start + k))
                    .collect();
                pieces.extend(lp.into_iter().map(|x| x.0));
                let gaps: Vec<f64> = l
                    .groups
                    .windows(2)
                    .map(|w| (l.span(&w[1]).0 - l.span(&w[0]).1) as f64 / l.body() as f64)
                    .collect();
                let thr = space_threshold(&gaps);
                // ชิ้นที่ใช้ไปแล้วกับตัวที่สอนแบบรวมหลายชิ้น
                let mut used: HashSet<usize> = HashSet::new();
                for (gi, g) in l.groups.iter().enumerate() {
                    let of_group = || g.bases.iter().chain(&g.below).chain(&g.above);
                    if of_group().all(|bi| used.contains(bi)) {
                        continue;
                    }
                    if gi > 0 && gaps[gi - 1] >= thr {
                        hits.push(Hit::text(" ", None));
                    }
                    // กลุ่มทั้งกลุ่มตรงกับตัวที่สอนเป็นกลุ่ม (ะ ทวิภาค i) ใช้ทั้งกลุ่ม · ไม่ตรง ลองตัวหลักกับก้อนล่าง (ญ ฐ ที่หางแยก) แล้วก้อนบนทีละก้อน
                    let parts: Vec<usize> = of_group()
                        .filter(|bi| !used.contains(bi))
                        .copied()
                        .collect();
                    let answered = parts.iter().any(|bi| run_once.contains_key(&order[bi]));
                    let mut rest = parts.clone();
                    if parts.len() > 1 && !answered {
                        if let Some(c) = match_group(db, &l, &parts, o.max_wrong) {
                            hits.push(Hit {
                                text: c.text,
                                italic: c.italic,
                                piece: Some(order[&parts[0]]),
                                ..Default::default()
                            });
                            continue;
                        }
                        let low: Vec<usize> = g
                            .bases
                            .iter()
                            .chain(&g.below)
                            .filter(|bi| !used.contains(bi))
                            .copied()
                            .collect();
                        if low.len() > 1
                            && !g.above.is_empty()
                            && let Some(c) = match_group(db, &l, &low, o.max_wrong)
                        {
                            hits.push(Hit {
                                text: c.text,
                                italic: c.italic,
                                piece: Some(order[&low[0]]),
                                ..Default::default()
                            });
                            rest.clone_from(&g.above);
                        }
                    }
                    for &bi in &rest {
                        let k = order[&bi];
                        if used.contains(&bi) {
                            continue;
                        }
                        // คำตอบใช้ครั้งเดียวมาก่อนฐาน
                        if let Some(t) = run_once.get(&k) {
                            hits.push(Hit::text(t, Some(k)));
                            continue;
                        }
                        // ตัวที่สอนแบบรวมหลายชิ้นซึ่งผังแยกเป็นคนละกลุ่ม เช่น % หรือ … (BUGS ข้อ 1526)
                        if let Some((c, n)) = match_wide(db, &l, &seq[k - start..], o.max_wrong) {
                            used.extend(&seq[k - start..k - start + n]);
                            hits.push(Hit {
                                text: c.text,
                                italic: c.italic,
                                piece: Some(k),
                                ..Default::default()
                            });
                            continue;
                        }
                        let b = &l.blobs[bi];
                        let (mut m, _) = db.match_single(
                            &b.bmp,
                            l.margin(b),
                            crate::ocr::nocr::Look::new(true, o.max_wrong, false),
                            false,
                            Placement::Unknown,
                        );
                        // ก้อนที่อยู่เหนือหรือใต้ตัวหลักต้องเป็นสระวรรณยุกต์ของตำแหน่งนั้น · ไม้เอกกับอะพอสทรอฟีรูปเดียวกันในหลายฟอนต์
                        // (เจอตอนเทส 16 พ.ย. 2569 ไม้เอกทุกตัวอ่านเป็น ') ผลที่ไม่ใช่ของตำแหน่งนั้นหรือหาไม่เจอ เลือกตัวที่ใกล้ที่สุดในตำแหน่งนั้น
                        let set = match l.zones[bi] {
                            Zone::Above => THAI_ABOVE,
                            Zone::Below => THAI_BELOW,
                            Zone::Base => "",
                        };
                        if !set.is_empty()
                            && m.as_ref().is_none_or(|c| {
                                c.text.is_empty() || !c.text.chars().all(|ch| set.contains(ch))
                            })
                        {
                            m = zone_best(db, &b.bmp, set).or(m.filter(|c| c.text.is_empty()));
                        }
                        // ตัวหลักที่อ่านไม่ออกและสูงเกินขอบบนแถบ มักเป็นพยัญชนะที่วรรณยุกต์หรือสระบนชนหัว (ส ช ร ที่มีหัวยื่นขึ้น ตัววาดเส้นหนาทำให้ชนกัน)
                        // ลองตัดตรงแถวที่หมึกบางที่สุดรอบขอบบนแถบ อ่านส่วนล่างเป็นตัวหลัก ส่วนบนเป็นสระวรรณยุกต์ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.9)
                        if m.is_none()
                            && l.zones[bi] == Zone::Base
                            && let Some((base, top)) = split_attached(db, &l, b, o.max_wrong)
                        {
                            hits.push(Hit {
                                text: base.text,
                                italic: base.italic,
                                piece: Some(k),
                                ..Default::default()
                            });
                            if let Some(c) = top {
                                hits.push(Hit {
                                    text: c.text,
                                    italic: c.italic,
                                    piece: Some(k),
                                    ..Default::default()
                                });
                            }
                            continue;
                        }
                        match m {
                            Some(c) => {
                                if !c.text.is_empty() {
                                    hits.push(Hit {
                                        text: c.text,
                                        italic: c.italic,
                                        piece: Some(k),
                                        ..Default::default()
                                    });
                                }
                            }
                            None if o.teach && !skip.contains(&k) => {
                                return ReadOut::Teach {
                                    letter: k,
                                    parent,
                                    pieces,
                                };
                            }
                            None => {
                                hits.push(Hit::text("*", Some(k)));
                                unknown += 1;
                            }
                        }
                    }
                }
            }
        }
        let text = normalize_thai(&join_quotes(&merge_italic(&hits)))
            .trim()
            .to_string();
        ReadOut::Done(LineRead {
            text,
            hits,
            pieces,
            parent,
            space_px: 0,
            unknown,
        })
    }

    pub fn read_text(&self, db: &NOcrDb, img: &Bmp, o: &OwnOpts) -> LineRead {
        let o = OwnOpts {
            teach: false,
            ..o.clone()
        };
        match self.read(db, img, &o, &HashSet::new(), &HashMap::new()) {
            ReadOut::Done(r) => r,
            ReadOut::Teach { .. } => unreachable!(),
        }
    }
}

/// ตัวในฐานที่ข้อความเป็นอักขระของตำแหน่งนั้นล้วน ที่สัดส่วนจุดผิดต่ำสุดไม่เกิน 0.15
/// ภาพส่วนหนึ่งของก้อนตามแถว ตัดแถวกับคอลัมน์ว่างรอบนอกออก · คืนภาพกับระยะเลื่อนแนวตั้งจากขอบบนของก้อน
fn rows_tight(b: &Bmp, y_from: u32, y_to: u32) -> Option<(Bmp, u32)> {
    let (w, _) = b.dimensions();
    let ink = |x: u32, y: u32| b.get_pixel(x, y)[3] > 0;
    let ys: Vec<u32> = (y_from..y_to)
        .filter(|&y| (0..w).any(|x| ink(x, y)))
        .collect();
    let xs: Vec<u32> = (0..w)
        .filter(|&x| (y_from..y_to).any(|y| ink(x, y)))
        .collect();
    let (y0, y1, x0, x1) = (*ys.first()?, *ys.last()?, *xs.first()?, *xs.last()?);
    Some((
        image::imageops::crop_imm(b, x0, y0, x1 - x0 + 1, y1 - y0 + 1).to_image(),
        y0,
    ))
}

/// ตัวหลักที่สระบนหรือวรรณยุกต์ชนหัว · ตัดตรงแถวที่หมึกน้อยที่สุดช่วงขอบบนแถบ อ่านส่วนล่างเป็นตัวหลัก ส่วนบนเป็นก้อนบน · ส่วนล่างอ่านไม่ออกคืน None
fn split_attached(
    db: &NOcrDb,
    l: &Layout,
    b: &Blob,
    max_wrong: i32,
) -> Option<(NChar, Option<NChar>)> {
    let tol = 1.max(l.body() / 8);
    // ต้องสูงเกินขอบบนแถบชัดเจน ก้อนที่อยู่ในแถบพอดีไม่ใช่กรณีนี้
    if b.y0 >= l.body_top - tol {
        return None;
    }
    let (w, h) = b.bmp.dimensions();
    let rel = |y: i32| (y - b.y0).clamp(1, h as i32 - 1) as u32;
    let (lo, hi) = (rel(l.body_top - 2 * tol), rel(l.body_top));
    let count = |y: u32| (0..w).filter(|&x| b.bmp.get_pixel(x, y)[3] > 0).count();
    let cut =
        (lo..=hi.max(lo)).min_by_key(|&y| (count(y), (y as i32 - rel(l.body_top) as i32).abs()))?;
    let (bot, dy) = rows_tight(&b.bmp, cut, h)?;
    let blob = Blob {
        x0: b.x0,
        y0: b.y0 + dy as i32,
        x1: b.x1,
        y1: b.y1,
        bmp: bot,
    };
    let (base, _) = db.match_single(
        &blob.bmp,
        l.margin(&blob),
        crate::ocr::nocr::Look::new(true, max_wrong, false),
        false,
        Placement::Unknown,
    );
    let base =
        base.filter(|c| !c.text.is_empty() && c.text.chars().all(|ch| THAI_BASES.contains(ch)))?;
    let top = rows_tight(&b.bmp, 0, cut).and_then(|(img, _)| zone_best(db, &img, THAI_ABOVE));
    Some((base, top))
}

fn zone_best(db: &NOcrDb, b: &Bmp, set: &str) -> Option<NChar> {
    let mut texts: Vec<&str> = db
        .chars
        .iter()
        .map(|c| c.text.as_str())
        .filter(|t| !t.is_empty() && t.chars().all(|ch| set.contains(ch)))
        .collect();
    texts.sort();
    texts.dedup();
    texts
        .into_iter()
        .map(|t| db.best_by_text(b, t, 0.15))
        .filter(|r| r.0.is_some())
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .and_then(|r| r.0)
}

/// ภาพรวมของหลายก้อนในกรอบที่ครอบทุกก้อน
fn union(l: &Layout, parts: &[usize]) -> (Bmp, i32) {
    let (x0, y0) = (
        parts.iter().map(|&i| l.blobs[i].x0).min().unwrap_or(0),
        parts.iter().map(|&i| l.blobs[i].y0).min().unwrap_or(0),
    );
    let (x1, y1) = (
        parts.iter().map(|&i| l.blobs[i].x1).max().unwrap_or(0),
        parts.iter().map(|&i| l.blobs[i].y1).max().unwrap_or(0),
    );
    let mut im = RgbaImage::new((x1 - x0) as u32, (y1 - y0) as u32);
    for &i in parts {
        let b = &l.blobs[i];
        for (x, y, p) in b.bmp.enumerate_pixels() {
            if p[3] > 0 {
                im.put_pixel(x + (b.x0 - x0) as u32, y + (b.y0 - y0) as u32, *p);
            }
        }
    }
    (im, (y0 - l.body_top + l.body()).max(0))
}

/// เทียบทั้งกลุ่มกับตัวที่สอนเป็นกลุ่ม (expand_count เท่าจำนวนก้อน) · สัดส่วนต่างไม่เกิน 25% ขนาดต่างไม่เกินสองเท่า ผิดไม่เกินงบ เลือกสัดส่วนจุดผิดต่ำสุด
/// ชิ้นติดกันในบรรทัดเดียวกันตรงกับตัวที่สอนแบบรวมหลายชิ้นไหม · ลองเฉพาะจำนวนชิ้นที่ฐานมี มากชิ้นก่อน · คืนจำนวนชิ้นที่ใช้
fn match_wide(db: &NOcrDb, l: &Layout, seq: &[usize], max_wrong: i32) -> Option<(NChar, usize)> {
    let mut sizes: Vec<usize> = db
        .expanded
        .iter()
        .filter_map(|c| usize::try_from(c.expand_count).ok())
        .filter(|n| (2..=seq.len()).contains(n))
        .collect();
    sizes.sort_unstable();
    sizes.dedup();
    sizes
        .into_iter()
        .rev()
        .find_map(|n| match_group(db, l, &seq[..n], max_wrong).map(|c| (c, n)))
}

fn match_group(db: &NOcrDb, l: &Layout, parts: &[usize], max_wrong: i32) -> Option<NChar> {
    let (im, _) = union(l, parts);
    let (w, h) = (im.width() as i32, im.height() as i32);
    let h2w = h as f64 * 100.0 / w as f64;
    let mut best: Option<(&NChar, f64)> = None;
    for oc in db
        .expanded
        .iter()
        .filter(|c| c.expand_count == parts.len() as i32)
    {
        if (h2w - oc.h2w()).abs() * 100.0 / h2w.min(oc.h2w()) > 25.0 {
            continue;
        }
        if h.max(oc.height) > 2 * h.min(oc.height) {
            continue;
        }
        let scale = (h as f64 / oc.height as f64).max(1.0);
        let budget = ((max_wrong as f64 * scale).round_ties_even() as i32).min(8.max(w * h / 8));
        if let Some((e, p)) = crate::ocr::nocr::count_errors(&im, oc, budget) {
            if p == 0 {
                continue;
            }
            let r = e as f64 / p as f64;
            if best.is_none_or(|b| r < b.1) {
                best = Some((oc, r));
            }
        }
    }
    best.map(|b| b.0.clone())
}

/// อะพอสทรอฟีสองตัวติดกันเป็นเครื่องหมายคำพูด
pub fn join_quotes(s: &str) -> String {
    s.replace("''", "\"")
}

#[path = "ownocr_thai.rs"]
mod thai;
pub use thai::*;

/// ก้อนหมึกกับการจัดตำแหน่ง (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ownocr_layout.rs"]
mod layout;
pub use layout::*;

/// สอนกับฝึกจากฟอนต์ (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ownocr_train.rs"]
mod train;
pub use train::*;

#[cfg(test)]
#[path = "ownocr_tests.rs"]
mod tests;
