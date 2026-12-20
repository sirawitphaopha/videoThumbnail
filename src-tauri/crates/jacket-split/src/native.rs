//! Finding the spine on an image at its own size (the models were trained on
//! scans about 800 px wide).
use super::*;
use crate::features::{cross, dot, run_len, Ctx};
use crate::weights::*;

/// Analyse at the native scale (the model was trained on ~800 px wide scans).
pub(crate) fn split_native(img: &RgbImage, opts: &Options) -> Split {
    let (w, h) = (img.width() as usize, img.height() as usize);
    let mk = |s, x0, x1, m, c, sc, ns, su| Split {
        width: w as u32, height: h as u32, spine_start: s, front_x0: x0,
        front_x1: x1, method: m, confidence: c, score: sc, no_spine: ns, sure: su,
    };
    if w == 0 || h == 0 {
        return mk(None, 0, w as u32, Method::NoSpine, Confidence::Low, 0.0, 99.0, 0.0);
    }
    if w <= h {
        return mk(None, 0, w as u32, Method::Portrait, Confidence::High, 0.0, 99.0, 0.0);
    }
    // landscape but too small to measure: a portrait box at the right, for a person to check
    if w < MIN_WIDTH as usize {
        let cw = poster_width(w, h, opts);
        return mk(None, (w - cw) as u32, w as u32, Method::NoSpine, Confidence::Low, 0.0, 99.0, 0.0);
    }
    let wf = w as f32;
    let (l0, l1) = ((wf * 0.435) as usize, (wf * 0.495) as usize);
    let (r0, r1) = ((wf * 0.505) as usize, (wf * 0.585) as usize);
    let ctx = Ctx::new(img, l0.saturating_sub(4), r1 + 4);
    // a column with no edge at all (same colour both sides) is no evidence
    // either way, not evidence against: the spine edge can be invisible when
    // the spine and the cover beside it share a colour. Floor the scores so the
    // whole-jacket rules below can still place such an edge.
    let sl: Vec<f32> = (l0..l1).map(|x| dot(&LEFT_W, &ctx.features(x, true), LEFT_B).max(EDGE_FLOOR)).collect();
    let sr: Vec<f32> = (r0..r1).map(|x| dot(&RIGHT_W, &ctx.features(x, false), RIGHT_B).max(EDGE_FLOOR)).collect();
    // how long each candidate edge runs unbroken from top to bottom
    let rl: Vec<f32> = (l0..l1).map(|x| run_len(img, x)).collect();
    let rr: Vec<f32> = (r0..r1).map(|x| run_len(img, x)).collect();

    // choose both edges together, looking at the whole jacket:
    // * back and front covers are the same width, so the spine sits in the
    //   middle (566 of 573 checked jackets within 1 px at 800 px wide);
    //   the usual 14 mm case gives about 41.5 px, so lean towards that;
    // * spines come in a few common widths (at 800 px): 40-45, 50-54, 78-84;
    //   outside a group costs per pixel, and wider than 46 pays a toll;
    // * real spine edges run long and unbroken from top to bottom.
    let k = wf / 800.0;
    let modes = [(40.0f32, 45.0f32), (50.0, 54.0), (78.0, 84.0)];
    let (wmin, wmax) = (34.0 * k, 90.0 * k);
    let mut best = (0usize, 0usize, f32::MIN);
    let mut cands: Vec<(usize, usize, f32)> = Vec::new();
    for (i, a) in sl.iter().enumerate() {
        for (j, b) in sr.iter().enumerate() {
            let (l, r) = (l0 + i, r0 + j);
            let d = r as f32 - l as f32;
            if d < wmin || d > wmax { continue; }
            let dk = d / k;
            let dist = modes.iter().map(|&(lo, hi)| if dk < lo { lo - dk } else if dk > hi { dk - hi } else { 0.0 }).fold(f32::MAX, f32::min);
            let mut pen = 1.0 * dist + if dk > 46.0 { 5.0 } else { 0.0 };
            // the common case is 14 mm thick, about 41.5 px at 800: lean towards it
            if (38.0..=46.0).contains(&dk) { pen += 1.0 * ((dk - 41.5).abs() - 0.5).max(0.0); }
            let off = ((l + r) as f32 / 2.0 - wf / 2.0) / k;
            let cpen = 3.0 * ((off - 0.25).abs() - 0.5).max(0.0);
            let mut v = a + b - pen - cpen + 5.0 * rl[i].min(rr[j]);
            // a genuine wide spine (>46 px) should not enclose a strong standard-position edge inside it
            if dk > 46.0 {
                let s30_full = &ctx.st[2].full;
                let il0 = (l + (3.0 * k).round().max(1.0) as usize).min(w - 1);
                let il1 = (l + (8.0 * k).round().max(1.0) as usize).min(r.saturating_sub((35.0 * k) as usize)).min(w - 1);
                let ir0 = r.saturating_sub((8.0 * k).round().max(1.0) as usize).max(l + (35.0 * k) as usize).min(w - 1);
                let ir1 = r.saturating_sub((3.0 * k).round().max(1.0) as usize).min(w - 1);
                let inner_l = if il0 <= il1 { s30_full[il0..=il1].iter().copied().fold(0.0f32, f32::max) } else { 0.0 };
                let inner_r = if ir0 <= ir1 { s30_full[ir0..=ir1].iter().copied().fold(0.0f32, f32::max) } else { 0.0 };
                v -= 8.0 * inner_l.max(inner_r);
            }
            if v > best.2 { best = (l, r, v); }
            cands.push((l, r, v));
        }
    }
    // how far ahead the winner is of the best pair that differs by 2 px or more
    let margin = cands.iter().filter(|c| c.0.abs_diff(best.0) > 1 || c.1.abs_diff(best.1) > 1)
        .map(|c| best.2 - c.2).fold(f32::MAX, f32::min).min(20.0);
    let (left, front, score) = best;

    // is there a spine at all? A small classifier over the chosen pair.
    let full = &ctx.st[2].full;
    let mx = |a: f32, b: f32| full[(wf * a) as usize + 1..(wf * b) as usize + 1].iter().cloned().fold(0.0, f32::max);
    let long_line = mx(0.455, 0.485).max(mx(0.510, 0.540));
    let (s30, s15) = (&ctx.st[2], &ctx.st[1]);
    let crossing = cross(img, left).max(cross(img, front));
    let f = [score, long_line, s30.full[left], s30.full[front], s30.bcnt[left], s30.bcnt[front],
        s30.top[left], s30.top[front], s30.bot[left], s30.bot[front], s15.bmax[left], s15.bmax[front], crossing];
    let no_spine = f.iter().zip(NOSPINE_W.iter()).map(|(a, b)| a * b).sum::<f32>() + NOSPINE_B;
    let has_spine = opts.has_spine.unwrap_or(no_spine < NOSPINE_T || crossing < CROSS_MIN);
    if !has_spine {
        let cw = poster_width(w, h, opts);
        let c = if opts.has_spine.is_some() || no_spine >= 3.0 { Confidence::Medium } else { Confidence::Low };
        return mk(None, (w - cw) as u32, w as u32, Method::NoSpine, c, score, no_spine, 0.0);
    }
    // chance that both edges are right, fitted on leave-one-set-out results
    // of the 573 checked jackets (joint score, lead over the runner-up pair,
    // spine classifier)
    let z = SURE_W[0] * score + SURE_W[1] * margin + SURE_W[2] * no_spine + SURE_B;
    let sure = 100.0 / (1.0 + (-z).exp());
    let conf = if sure >= 95.0 { Confidence::High } else if sure >= 80.0 { Confidence::Medium } else { Confidence::Low };
    mk(Some(left as u32), front as u32, w as u32, Method::Spine, conf, score, no_spine, sure)
}
