//! Handling large scans (> 1000 px wide): measure on an 800 px wide copy,
//! then snap both spine edges back onto the sharpest columns at full size.
use super::*;
use crate::features::{px, step};
use crate::native::split_native;

/// Snap both spine edges, estimated at low resolution, to the clearest
/// columns nearby at full size, still keeping the spine centred.
///
/// Each edge may move to within `ceil(k)` columns of its own estimate or of
/// the mirror image of the other edge (the spine is centred, so one clear
/// edge tells where the other should be). A pair whose centre is more than a
/// quarter of a low-resolution pixel off the jacket centre pays a little.
///
/// Big scans often have a one-pixel blend column at the edge. Gun's rule
/// (checked on 94 big scans): the front starts after the blend, the spine
/// starts at the blend. So when the next column outward is almost as strong,
/// step onto it. An edge with almost no sharp rows keeps its estimate.
pub(crate) fn refine_pair(img: &RgbImage, xl: f32, xr: f32, k: f32) -> (u32, u32) {
    let (w, h) = (img.width() as usize, img.height() as usize);
    if w < 2 || h == 0 {
        return (0, 0);
    }
    let wf = w as f32;
    let r = k.ceil() as isize;
    let (cl, cr) = (xl.round() as isize, xr.round() as isize);
    let ml = (wf + 0.5 * k - xr).round() as isize;
    let mr = (wf + 0.5 * k - xl).round() as isize;
    let clip = |v: isize| v.clamp(1, w as isize - 1) as usize;
    let (a0, a1) = (clip(cl.min(ml) - r), clip(cl.max(ml) + r));
    let (b0, b1) = (clip(cr.min(mr) - r), clip(cr.max(mr) + r));
    let lo = a0.min(b0).saturating_sub(1);
    let hi = (a1.max(b1) + 1).min(w - 1);
    let mut memo: Vec<Option<f32>> = vec![None; hi.saturating_sub(lo) + 1];
    let mut strength = |b: usize| -> f32 {
        if b < 1 || b >= w { return 0.0; }
        let idx = b.saturating_sub(lo);
        if let Some(Some(v)) = memo.get(idx) {
            return *v;
        }
        let mut n = 0u32;
        for y in 0..h {
            let a = px(img, b - 1, y);
            let q = px(img, b, y);
            if step(a, q) > 30 { n += 1; }
        }
        let v = n as f32 / h as f32;
        if let Some(slot) = memo.get_mut(idx) {
            *slot = Some(v);
        }
        v
    };
    let sa: Vec<f32> = (a0..=a1).map(&mut strength).collect();
    let sb: Vec<f32> = (b0..=b1).map(&mut strength).collect();
    let mut best = (f32::MIN, a0, b0);
    for (i, va) in sa.iter().enumerate() {
        for (j, vb) in sb.iter().enumerate() {
            let (a, b) = (a0 + i, b0 + j);
            let off = (((a + b) as f32) / 2.0 - wf / 2.0 - 0.25 * k).abs() / k;
            let v = va + vb - 0.1 * (off - 0.25).max(0.0);
            if v > best.0 { best = (v, a, b); }
        }
    }
    let (_, a, b) = best;
    let a = if strength(a) < 0.10 { cl.max(0) as usize } else if strength(a.saturating_sub(1)) >= 0.7 * strength(a) { a - 1 } else { a };
    let b = if strength(b) < 0.10 { cr.max(0) as usize } else if strength(b + 1) >= 0.7 * strength(b) { b + 1 } else { b };
    (a as u32, b as u32)
}

pub(crate) fn split_scaled(img: &RgbImage, opts: &Options) -> Split {
    let (w, h) = img.dimensions();
    if w <= 1000 || w <= h || h == 0 {
        return split_native(img, opts);
    }
    let nh = ((h as f32) * 800.0 / w as f32).round().clamp(1.0, 799.0) as u32;
    let small = image::imageops::resize(img, 800, nh, image::imageops::FilterType::Triangle);
    let s = split_native(&small, opts);
    let k = w as f32 / 800.0;
    let mut out = Split { width: w, height: h, ..s };
    match s.method {
        Method::Spine => {
            let l = s.spine_start.unwrap_or(s.front_x0) as f32 * k;
            let (a, b) = refine_pair(img, l, s.front_x0 as f32 * k, k);
            out.spine_start = Some(a);
            out.front_x0 = b;
            out.front_x1 = w;
        }
        Method::NotCover | Method::Portrait => {
            out.front_x0 = 0;
            out.front_x1 = w;
        }
        _ => {
            let cw = poster_width(w as usize, h as usize, opts) as u32;
            out.front_x0 = w - cw;
            out.front_x1 = w;
        }
    }
    out
}
