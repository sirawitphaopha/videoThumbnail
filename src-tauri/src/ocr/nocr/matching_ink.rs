//! เทียบภาพกับตัวในฐานแบบนับจุด แถวว่างหรือคอคอด จุดของเส้นบน นับจุดที่ผิด ตัวพิมพ์เล็กใหญ่ ตัดถึงหมึก และปลายเส้นย้อน
//! แยกจาก nocr/matching.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R3 (BUGS ข้อ 977.3) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]
use super::*;

/// แถวที่ว่างหรือคอคอดระหว่างส่วนบนกับส่วนที่เหลือ (จุดของ i) · ตาม HasGapOrNeck
pub(crate) fn has_gap_or_neck(b: &Bmp) -> bool {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let counts: Vec<i32> = (0..h)
        .map(|y| (0..w).filter(|x| alpha(b, *x, y) > 150).count() as i32)
        .collect();
    let mut max_above = counts.first().copied().unwrap_or(0);
    for y in 1..(h as usize).saturating_sub(1) {
        if counts[y] == 0 || counts[y] * 10 <= max_above.min(counts[y + 1]) * 4 {
            return true;
        }
        max_above = max_above.max(counts[y]);
    }
    false
}

/// จำนวนจุดที่จะเดินถ้าไม่มีจุดตกขอบ · ตาม CountPointsUpperBound
pub(crate) fn points_upper(oc: &NChar, w: i32, h: i32) -> i32 {
    oc.fg
        .iter()
        .chain(&oc.bg)
        .map(|op| {
            let (s, e) = (op.scaled_start(oc, w, h), op.scaled_end(oc, w, h));
            (e.x - s.x).abs().max((e.y - s.y).abs()) + 1
        })
        .sum()
}

/// นับจุดผิดกับจำนวนจุดที่เดิน · เกินงบคืน None · ตาม TryCountErrors
pub fn count_errors(b: &Bmp, oc: &NChar, allowed: i32) -> Option<(i32, i32)> {
    if allowed < 0 || oc.fg.len() + oc.bg.len() < 1 {
        return None;
    }
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (mut err, mut pts) = (0, 0);
    for (lines, fg) in [(&oc.fg, true), (&oc.bg, false)] {
        for op in lines {
            for p in op.scaled_points(oc, w, h) {
                if p.x >= 0 && p.y >= 0 && p.x < w && p.y < h {
                    pts += 1;
                    let on = alpha(b, p.x, p.y) > 150;
                    if on != fg {
                        err += 1;
                        if err > allowed {
                            return None;
                        }
                    }
                }
            }
        }
    }
    Some((err, pts))
}

/// เข้ากันโดยผิดไม่เกิน allowed จุด · ตาม IsMatch
pub fn is_match(b: &Bmp, oc: &NChar, allowed: i32) -> bool {
    count_errors(b, oc, allowed).is_some()
}

/// สองครึ่งที่สูงและบนเท่ากันเป็นตัวพิมพ์แบบเดียวกัน · ตาม HarmonizeCase
pub fn harmonize_case(l: &str, r: &str, lb: &Bmp, rb: &Bmp, lt: i32, rt: i32) -> String {
    let (mut lc, mut rc) = (l.chars(), r.chars());
    let (Some(a), None, Some(c), None) = (lc.next(), lc.next(), rc.next(), rc.next()) else {
        return format!("{l}{r}");
    };
    let (lh, rh) = (lb.height() as i32, rb.height() as i32);
    let tol = 2.max(lh.max(rh) / 8);
    if (lh - rh).abs() > tol || (lt - rt).abs() > tol {
        return format!("{l}{r}");
    }
    let (mut a, mut c) = (a, c);
    if a.is_lowercase() && c.is_uppercase() && SAME_SHAPE_CAPITALS.contains(c) {
        c = c.to_lowercase().next().unwrap_or(c);
    } else if a.is_uppercase() && c.is_lowercase() && SAME_SHAPE_CAPITALS.contains(a) {
        a = a.to_lowercase().next().unwrap_or(a);
    }
    format!("{a}{c}")
}

/// ส่วนที่มีหมึกของภาพกับจำนวนแถวที่ตัดออกด้านบน · เล็กเกินเป็นตัวอักษรคืน None · ตาม TrimToInk
pub(crate) fn trim_to_ink(b: &Bmp) -> Option<(Bmp, i32)> {
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (mut x0, mut y0, mut x1, mut y1) = (w, h, -1, -1);
    for y in 0..h {
        for x in 0..w {
            if alpha(b, x, y) > 150 {
                x0 = x0.min(x);
                x1 = x1.max(x);
                y0 = y0.min(y);
                y1 = y1.max(y);
            }
        }
    }
    if x1 < 0 || x1 - x0 + 1 < 3 || y1 - y0 + 1 < h / 3 {
        return None;
    }
    Some((copy_rect(b, x0, y0, x1 - x0 + 1, y1 - y0 + 1), y0))
}

/// ปลายเส้นของตัวซ้ายที่เลยรอยตัดไปทางขวา (แขนของ f ขีดของ t) ส่งกลับให้ครึ่งซ้าย · คืน None เมื่อไม่มีอะไรต้องย้าย · ตาม ReturnStrokeEnds
pub(crate) fn return_stroke_ends(
    whole: &Bmp,
    cut: i32,
    left: &Bmp,
    right: &mut Bmp,
) -> Option<Bmp> {
    let (w, h) = (right.width() as i32, right.height() as i32);
    if w <= 0 || h <= 0 {
        return None;
    }
    let mut label = vec![0usize; (w * h) as usize];
    let (mut sizes, mut cont, mut maxx, mut miny, mut maxy) =
        (vec![0i32], vec![false], vec![0i32], vec![0i32], vec![0i32]);
    let mut stack = vec![];
    for s in 0..(w * h) as usize {
        let (sx, sy) = (s as i32 % w, s as i32 / w);
        if label[s] != 0 || alpha(right, sx, sy) <= 150 {
            continue;
        }
        let id = sizes.len();
        sizes.push(0);
        cont.push(false);
        maxx.push(0);
        miny.push(h);
        maxy.push(0);
        label[s] = id;
        stack.push(s);
        while let Some(i) = stack.pop() {
            let (x, y) = (i as i32 % w, i as i32 / w);
            sizes[id] += 1;
            maxx[id] = maxx[id].max(x);
            miny[id] = miny[id].min(y);
            maxy[id] = maxy[id].max(y);
            if x == 0 && alpha(whole, cut, y) > 150 {
                cont[id] = true;
            }
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let (nx, ny) = (x + dx, y + dy);
                    if nx < 0 || ny < 0 || nx >= w || ny >= h {
                        continue;
                    }
                    let n = (ny * w + nx) as usize;
                    if label[n] == 0 && alpha(right, nx, ny) > 150 {
                        label[n] = id;
                        stack.push(n);
                    }
                }
            }
        }
    }
    if sizes.len() <= 2 {
        return None;
    }
    let main = (1..sizes.len())
        .max_by_key(|i| (sizes[*i], std::cmp::Reverse(*i)))
        .unwrap();
    let mut extent = 0;
    for id in 1..sizes.len() {
        if id != main
            && cont[id]
            && (maxy[id] - miny[id] + 1) * 4 <= h
            && sizes[id] * 4 <= sizes[main]
        {
            extent = extent.max(maxx[id] + 1);
        } else {
            cont[id] = false;
        }
    }
    if extent == 0 {
        return None;
    }
    let mut wide = RgbaImage::new((cut + 1 + extent) as u32, h as u32);
    for y in 0..h {
        for x in 0..cut.min(left.width() as i32) {
            let p = *left.get_pixel(x as u32, y as u32);
            if p[3] > 0 {
                wide.put_pixel(x as u32, y as u32, p);
            }
        }
    }
    for (i, &id) in label.iter().enumerate() {
        if id == 0 || id == main || !cont[id] {
            continue;
        }
        let (x, y) = (i as i32 % w, i as i32 / w);
        wide.put_pixel(
            (cut + 1 + x) as u32,
            y as u32,
            *right.get_pixel(x as u32, y as u32),
        );
        right.get_pixel_mut(x as u32, y as u32)[3] = 0;
        if x == 0 && alpha(whole, cut, y) > 150 {
            wide.put_pixel(cut as u32, y as u32, *whole.get_pixel(cut as u32, y as u32));
        }
    }
    Some(wide)
}
