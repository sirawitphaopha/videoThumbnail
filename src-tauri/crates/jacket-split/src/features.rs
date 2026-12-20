//! Measuring the image: colour steps between columns, edge statistics per
//! band of rows, and the features the edge models score.
use image::RgbImage;

use crate::weights::N_FEAT;

pub(crate) const TH: [i16; 4] = [8, 15, 30, 60];
pub(crate) const NBAND: usize = 8;

/// Per-boundary statistics for one threshold. Index = boundary x
/// (the edge between column x-1 and column x).
pub(crate) struct Stats {
    pub(crate) full: Vec<f32>,
    pub(crate) bmax: Vec<f32>,
    pub(crate) b2: Vec<f32>,
    pub(crate) bcnt: Vec<f32>,
    pub(crate) top: Vec<f32>,
    pub(crate) bot: Vec<f32>,
}

pub(crate) struct Ctx<'a> {
    img: &'a RgbImage,
    h: usize,
    pub(crate) st: Vec<Stats>, // one per threshold
}

pub(crate) fn px(img: &RgbImage, x: usize, y: usize) -> [i16; 3] {
    let p = img.get_pixel(x as u32, y as u32).0;
    [p[0] as i16, p[1] as i16, p[2] as i16]
}

/// Largest change in any one colour channel between two pixels.
pub(crate) fn step(a: [i16; 3], b: [i16; 3]) -> i16 {
    (a[0] - b[0]).abs().max((a[1] - b[1]).abs()).max((a[2] - b[2]).abs())
}

impl<'a> Ctx<'a> {
    pub(crate) fn new(img: &'a RgbImage, x0: usize, x1: usize) -> Self {
        let (w, h) = (img.width() as usize, img.height() as usize);
        let edges: Vec<usize> = (0..=NBAND).map(|i| h * i / NBAND).collect();
        let top = (h as f32 * 0.14) as usize;
        let bot = (h as f32 * 0.84) as usize;
        let mut st: Vec<Stats> = TH
            .iter()
            .map(|_| Stats {
                full: vec![0.0; w], bmax: vec![0.0; w], b2: vec![0.0; w],
                bcnt: vec![0.0; w], top: vec![0.0; w], bot: vec![0.0; w],
            })
            .collect();
        if h == 0 {
            return Ctx { img, h, st };
        }
        let mut col = vec![0i16; h];
        for x in x0.max(1)..x1.min(w) {
            for (y, slot) in col.iter_mut().enumerate() {
                *slot = step(px(img, x - 1, y), px(img, x, y));
            }
            for (ti, &t) in TH.iter().enumerate() {
                let cnt = |a: usize, b: usize| col[a..b].iter().filter(|&&d| d > t).count();
                let s = &mut st[ti];
                s.full[x] = cnt(0, h) as f32 / h as f32;
                let mut bands = [0f32; NBAND];
                for i in 0..NBAND {
                    let n = (edges[i + 1] - edges[i]).max(1);
                    bands[i] = cnt(edges[i], edges[i + 1]) as f32 / n as f32;
                }
                let mut sb = bands;
                sb.sort_by(f32::total_cmp);
                s.bmax[x] = sb[NBAND - 1];
                s.b2[x] = sb[NBAND - 2];
                s.bcnt[x] = bands.iter().filter(|&&v| v > 0.5).count() as f32 / NBAND as f32;
                s.top[x] = if top > 0 { cnt(0, top) as f32 / top as f32 } else { 0.0 };
                s.bot[x] = cnt(bot, h) as f32 / (h - bot).max(1) as f32;
            }
        }
        Ctx { img, h, st }
    }

    pub(crate) fn features(&self, x: usize, left_side: bool) -> [f32; N_FEAT] {
        let mut f = [0f32; N_FEAT];
        let mut k = 0;
        for s in &self.st {
            let nb = s.full[x - 2].max(s.full[x + 2]);
            for v in [s.full[x], s.bmax[x], s.b2[x], s.bcnt[x], s.top[x], s.bot[x], s.full[x] - nb] {
                f[k] = v;
                k += 1;
            }
        }
        // colour step between the 4 columns on each side
        let (mut sum, mut c20, mut c40) = (0f32, 0u32, 0u32);
        let (mut pos, mut neg, mut nsel) = (0i32, 0i32, 0i32);
        for y in 0..self.h {
            let mut l = [0f32; 3];
            let mut r = [0f32; 3];
            for d in 0..4 {
                let a = px(self.img, x - 4 + d, y);
                let b = px(self.img, x + d, y);
                for c in 0..3 {
                    l[c] += a[c] as f32;
                    r[c] += b[c] as f32;
                }
            }
            let cd = (0..3).map(|c| ((l[c] - r[c]) / 4.0).abs()).fold(0.0, f32::max);
            sum += cd;
            if cd > 20.0 { c20 += 1; }
            if cd > 40.0 { c40 += 1; }
            let a = px(self.img, x - 1, y);
            let b = px(self.img, x, y);
            let lum = (b[0] + b[1] + b[2]) as f32 / 3.0 - (a[0] + a[1] + a[2]) as f32 / 3.0;
            if lum.abs() > 8.0 {
                nsel += 1;
                if lum > 0.0 { pos += 1 } else { neg += 1 }
            }
        }
        let hf = self.h as f32;
        f[k] = sum / hf / 255.0;
        f[k + 1] = c20 as f32 / hf;
        f[k + 2] = c40 as f32 / hf;
        f[k + 3] = if nsel > 10 { ((pos - neg) as f32 / nsel as f32).abs() } else { 0.0 };
        // 2 px rule: a picture box inside the spine starts 2 px inward
        let o = if left_side { x + 2 } else { x - 2 };
        f[k + 4] = self.st[2].full[o];
        f[k + 5] = self.st[2].bmax[o];
        f
    }
}

/// Longest unbroken vertical run (fraction of height) of a strong colour step
/// (> 30) at boundary x, allowing the edge to wander up to 2 px.
pub(crate) fn run_len(img: &RgbImage, x: usize) -> f32 {
    let (w, h) = (img.width() as usize, img.height() as usize);
    if w < 2 || h == 0 {
        return 0.0;
    }
    let (mut best, mut cur) = (0usize, 0usize);
    for y in 0..h {
        let hit = (x.saturating_sub(2)..=(x + 2).min(w - 1)).any(|b| {
            b >= 1 && step(px(img, b - 1, y), px(img, b, y)) > 30
        });
        if hit { cur += 1; best = best.max(cur) } else { cur = 0 }
    }
    best as f32 / h as f32
}

/// How often a picture runs straight across boundary x: the fraction of rows
/// that are textured around x (vertical change > 12 on average over 8 columns)
/// but show no colour step (> 30) at x-1, x or x+1. At a real spine edge the
/// print changes, so textured rows almost always break there; on a cover that
/// is one picture (or two halves with no strip between) they do not.
pub(crate) fn cross(img: &RgbImage, x: usize) -> f32 {
    let (w, h) = (img.width() as usize, img.height() as usize);
    if x < 5 || x + 4 > w || h < 2 { return 0.0; }
    let mut n = 0usize;
    for y in 0..h - 1 {
        let edge = (x - 1..=x + 1).any(|b| b < w && {
            let a = px(img, b - 1, y); let q = px(img, b, y);
            step(a, q) > 30
        });
        if edge { continue; }
        let mut t = 0i32;
        for c in x - 4..x + 4 {
            let a = px(img, c, y); let q = px(img, c, y + 1);
            t += step(a, q) as i32;
        }
        if t as f32 / 8.0 > 12.0 { n += 1; }
    }
    n as f32 / h as f32
}

pub(crate) fn dot(w: &[f32; N_FEAT], f: &[f32; N_FEAT], b: f32) -> f32 {
    w.iter().zip(f).map(|(a, b)| a * b).sum::<f32>() + b
}

/// Share of side-by-side pixel pairs with a strong colour step (more than 60
/// in any channel), measured on a copy whose longer side is at most 800 px.
///
/// Printed covers, with their text and logos, score high. A plain photo or a
/// still from a film scores low. [`split`](crate::split) uses this, with a threshold of
/// 0.03, to report [`Method::NotCover`](crate::Method::NotCover).
#[must_use]
pub fn edge_density(img: &RgbImage) -> f32 {
    let (w, h) = img.dimensions();
    if w < 2 || h == 0 {
        return 0.0;
    }
    let m = w.max(h);
    let small;
    let im = if m > 800 {
        let (nw, nh) = (((w as f32) * 800.0 / m as f32).round().max(2.0) as u32, ((h as f32) * 800.0 / m as f32).round().max(1.0) as u32);
        small = image::imageops::resize(img, nw, nh, image::imageops::FilterType::Triangle);
        &small
    } else { img };
    let (w, h) = (im.width() as usize, im.height() as usize);
    if w < 2 || h == 0 { return 0.0; }
    let raw = im.as_raw();
    let mut n = 0u64;
    for y in 0..h {
        let row = &raw[y * w * 3..(y + 1) * w * 3];
        for x in 0..w - 1 {
            let rgb = |i: usize| [row[i] as i16, row[i + 1] as i16, row[i + 2] as i16];
            let d = step(rgb(x * 3), rgb(x * 3 + 3));
            if d > 60 { n += 1; }
        }
    }
    n as f32 / (h * (w - 1)) as f32
}
