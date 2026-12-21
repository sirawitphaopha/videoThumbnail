//! ตัวช่วยเทียบภาพตัวอักษร รวมชิ้น ขยายชิ้น เส้นฐาน กรองรอบ นับจุดต่าง ตัวพิมพ์เล็กใหญ่ ตัดหาง
//! แยกจาก nocr/mod.rs ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 12) ย้ายมาทั้งก้อน · ของที่ mod.rs กับไฟล์ข้างกันใช้ร่วม เติม pub(crate) เท่าที่ตัวคอมไพล์ต้องการ
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

/// ทุกชิ้นที่ตัวอักษรหลายชิ้นอ้าง ต้องมีส่วนบนของชิ้นอื่นอยู่เหนือตัวหลัก (ตัวมีเครื่องหมายเช่น û) · ตาม IsPlausibleGroup
pub(crate) fn plausible_group(oc: &NChar, list: &[Piece], idx: usize) -> bool {
    use unicode_normalization_lite::decomposed_len;
    let mut ch = oc.text.chars();
    let one = matches!((ch.next(), ch.next()), (Some(c), None) if c.is_alphabetic());
    if !one || decomposed_len(&oc.text) < 2 || idx + oc.expand_count as usize > list.len() {
        return true;
    }
    let parts = &list[idx..idx + oc.expand_count as usize];
    if parts.iter().any(|p| p.bmp.is_none()) {
        return true;
    }
    let (li, letter) = parts
        .iter()
        .enumerate()
        .max_by_key(|(_, p)| p.bmp.as_ref().unwrap().height())
        .unwrap();
    let lh = letter.bmp.as_ref().unwrap().height() as i32;
    let tol = 2.max(lh / 6);
    parts.iter().enumerate().all(|(i, p)| {
        i == li || p.top + p.bmp.as_ref().unwrap().height() as i32 <= letter.top + tol
    })
}

/// ย่อขยายตัวหลายชิ้นได้ไม่เกิน 2.5 เท่า · ตาม IsScaleRatioSane
pub(crate) fn scale_sane(t: i32, c: i32) -> bool {
    t > 0 && c > 0 && t.max(c) * 2 <= t.min(c) * 5
}

/// ชิ้นที่มีหมึกที่ (x, y) ในกลุ่มที่อ้าง นับจากชิ้นแรกของกลุ่ม · ไม่มีคืน None · ตาม GroupForegroundPiece
fn group_piece(list: &[Piece], idx: usize, count: i32, x: i32, y: i32) -> Option<usize> {
    let end = list.len().min(idx + count.max(0) as usize);
    (idx..end)
        .find(|i| {
            let it = &list[*i];
            it.bmp.as_ref().is_some_and(|b| {
                let (lx, ly) = (x - it.x, y - it.y);
                inside(b, lx, ly) && alpha(b, lx, ly) > 150
            })
        })
        .map(|i| i - idx)
}

pub(crate) fn expanded_exact(
    oc: &NChar,
    item: &Piece,
    parent: &Bmp,
    list: &[Piece],
    idx: usize,
) -> bool {
    for op in &oc.fg {
        for p in op.points() {
            let (x, y) = (p.x + item.x, p.y + item.y - oc.margin_top);
            if !inside(parent, x, y) || group_piece(list, idx, oc.expand_count, x, y).is_none() {
                return false;
            }
        }
    }
    for op in &oc.bg {
        for p in op.points() {
            let (x, y) = (p.x + item.x, p.y + item.y - oc.margin_top);
            if inside(parent, x, y) && alpha(parent, x, y) > 150 {
                return false;
            }
        }
    }
    true
}

/// ตัวหลายชิ้นย่อขยายตามกรอบจริงของกลุ่ม · ทุกชิ้นที่อ้างต้องมีเส้นหน้าแตะ · จุดผิดไม่เกินราว 5% ของจุดที่เดิน · ตาม IsExpandedLineMatchScaled
pub(crate) fn expanded_scaled(
    oc: &NChar,
    item: &Piece,
    parent: &Bmp,
    tw: i32,
    th: i32,
    list: &[Piece],
    idx: usize,
) -> bool {
    let (mut err, mut pts) = (0, 0);
    let mt = round_away(oc.margin_top as f64 * th as f64 / oc.height.max(1) as f64);
    let oy = item.y - mt;
    let n = (oc.expand_count as usize).min(list.len() - idx);
    let mut touched = vec![false; n];
    for op in &oc.fg {
        for p in op.scaled_points(oc, tw, th) {
            pts += 1;
            let (x, y) = (p.x + item.x, p.y + oy);
            match if inside(parent, x, y) {
                group_piece(list, idx, oc.expand_count, x, y)
            } else {
                None
            } {
                Some(i) => touched[i] = true,
                None => err += 1,
            }
        }
    }
    if (0..n).any(|i| !touched[i] && list[idx + i].bmp.is_some()) {
        return false;
    }
    for op in &oc.bg {
        for p in op.scaled_points(oc, tw, th) {
            pts += 1;
            let (x, y) = (p.x + item.x, p.y + oy);
            if inside(parent, x, y) && alpha(parent, x, y) > 150 {
                err += 1;
            }
        }
    }
    err <= 4.max(pts / 20)
}

/// กรอบรวมของ count ชิ้นเริ่มที่ idx · ไม่ครบคืน (-100, -100) · ตาม GetTotalSize
pub(crate) fn total_size(idx: usize, list: &[Piece], count: i32) -> (i32, i32) {
    if idx + count as usize > list.len() {
        return (-100, -100);
    }
    let (mut x0, mut x1, mut y0, mut y1) = (i32::MAX, i32::MIN, i32::MAX, i32::MIN);
    for it in &list[idx..idx + count as usize] {
        let Some(b) = it.bmp.as_ref() else {
            return (-100, -100);
        };
        y0 = y0.min(it.y);
        y1 = y1.max(it.y + b.height() as i32);
        x0 = x0.min(it.x);
        x1 = x1.max(it.x + b.width() as i32);
    }
    (x1 - x0, y1 - y0)
}

/// ชิ้นห้อยใต้เส้นฐานเกินหนึ่งในยี่สิบของความสูงบรรทัด (หางของจุลภาค) · ตาม HangsBelowBaseline
pub(crate) fn hangs_below(it: &Piece) -> bool {
    matches!((it.baseline, it.bmp.as_ref()), (Some(b), Some(m)) if it.top + m.height() as i32 - b > 1.max(b / 20))
}

/// ตำแหน่งของเครื่องหมายเล็กเทียบเส้นฐาน · ต้องมีชิ้นที่สูงกว่าครึ่งเท่าอย่างน้อยสามชิ้นในบรรทัด · ตาม GetBaselinePlacement
pub fn baseline_placement(list: &[Piece], idx: usize) -> Placement {
    let item = &list[idx];
    let (Some(base), Some(b)) = (item.baseline, item.bmp.as_ref()) else {
        return Placement::Unknown;
    };
    if base <= 0 {
        return Placement::Unknown;
    }
    let mut start = idx;
    while start > 0 && !list[start - 1].is_newline() {
        start -= 1;
    }
    let taller = list[start..]
        .iter()
        .take_while(|p| !p.is_newline())
        .filter(|p| {
            p.bmp
                .as_ref()
                .is_some_and(|m| m.height() * 2 >= b.height() * 3)
        })
        .count();
    if taller < 3 {
        return Placement::Unknown;
    }
    let gap = base - (item.top + b.height() as i32);
    if gap <= 2.max(base / 10) {
        Placement::OnBaseline
    } else if gap >= 3.max(base / 5) {
        Placement::AboveBaseline
    } else {
        Placement::Unknown
    }
}

/// ขีดกับองศาไม่อยู่บนเส้นฐาน จุดกับขีดล่างไม่ลอยเหนือ · ตาม FitsBaselinePlacement
pub(crate) fn fits_placement(oc: &NChar, p: Placement) -> bool {
    match p {
        Placement::OnBaseline => !matches!(oc.text.as_str(), "-" | "‐" | "–" | "—" | "°" | "^"),
        Placement::AboveBaseline => !matches!(oc.text.as_str(), "." | "…" | "_"),
        Placement::Unknown => true,
    }
}

/// จุลภาคเหนือเส้นฐานคืออะพอสทรอฟี เครื่องหมายคำพูดบนเส้นฐานคือจุลภาค จุลภาคที่ไม่ห้อยและกว้างพอคือจุด · ตาม PlaceMark
pub(crate) fn place_mark(m: Option<NChar>, p: Placement, item: &Piece) -> Option<NChar> {
    let mc = m.as_ref()?;
    let b = item.bmp.as_ref()?;
    let t = match (p, mc.text.as_str()) {
        (Placement::OnBaseline, ",") if !hangs_below(item) && b.height() * 2 <= b.width() * 3 => {
            "."
        }
        (Placement::AboveBaseline, ",") => "'",
        (Placement::AboveBaseline, "„") => "\"",
        (Placement::OnBaseline, "'" | "’" | "‘" | "`" | "´") => ",",
        (Placement::OnBaseline, "\"" | "“" | "”") => "„",
        _ => return m,
    };
    Some(NChar {
        text: t.into(),
        expand_count: mc.expand_count,
        ..mc.copy()
    })
}

/// จุด จุลภาค เครื่องหมายคำพูดล่าง บนเส้นฐาน จับคู่ด้วยตำแหน่งนั้นแทนตำแหน่งบนที่สอน · ตาม MatchesByBaseline
pub(crate) fn by_baseline(b: &Bmp, oc: &NChar, p: Placement) -> bool {
    p == Placement::OnBaseline
        && ((b.width() * b.height()) as i32) < SMALL_AREA
        && is_baseline_mark(&oc.text)
}

pub(crate) fn pass_filter(
    b: &Bmp,
    h2w: f64,
    oc: &NChar,
    top: i32,
    pass: &Pass,
    place: Placement,
) -> bool {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (area, oa) = (w * h, oc.width * oc.height);
    let small = area.min(oa);
    if small < SMALL_AREA && area.max(oa) > small * SMALL_MAX_AREA_RATIO {
        return false;
    }
    if area < SMALL_AREA {
        let (big, sm) = (h2w.max(oc.h2w()), h2w.min(oc.h2w()));
        if sm <= 0.0 || big / sm > SMALL_MAX_ASPECT {
            return false;
        }
    } else {
        let amax = if oc.is_sensitive() && pass.aspect_sensitive != 0 {
            pass.aspect_sensitive
        } else {
            pass.aspect_max
        };
        let delta = (h2w - oc.h2w()).abs() * 100.0 / h2w.min(oc.h2w());
        if amax != NO && delta >= amax as f64 {
            return false;
        }
    }
    if pass.size_max != NO
        && ((w - oc.width).abs() >= pass.size_max || (h - oc.height).abs() >= pass.size_max)
    {
        return false;
    }
    let scale = h as f64 / oc.height as f64;
    if (oc.margin_top as f64 * scale - top as f64).abs() >= pass.top_max as f64 * scale.max(1.0)
        && !by_baseline(b, oc, place)
    {
        return false;
    }
    !(pass.min_lines > 0 && oc.fg.len() + oc.bg.len() < pass.min_lines)
}

/// ตัวที่หน้าตาเหมือนกันทั้งพิมพ์ใหญ่เล็ก ถ้าอีกแบบเข้ากันใกล้เคียง เลือกแบบที่ตำแหน่งบนที่สอนใกล้ตำแหน่งจริงกว่า · ตาม ResolveCaseTwin
pub(crate) fn resolve_case_twin(
    (best, br): (Option<NChar>, f64),
    (up, ur): (Option<NChar>, f64),
    (lo, lr): (Option<NChar>, f64),
    h: i32,
    top: i32,
) -> Option<NChar> {
    let (Some(b), Some(u), Some(l)) = (best.as_ref(), up.as_ref(), lo.as_ref()) else {
        return best;
    };
    if !is_case_twin(&b.text)
        || u.text.to_lowercase() != l.text.to_lowercase()
        || ur.max(lr) > br + CASE_TWIN_MARGIN
    {
        return best;
    }
    let d = |oc: &NChar| (oc.margin_top as f64 * h as f64 / oc.height as f64 - top as f64).abs();
    if d(u) <= d(l) { up } else { lo }
}
