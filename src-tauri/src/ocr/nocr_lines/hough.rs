//! สร้างเส้นแบบ EdgeHough หาเส้นตรงจากขอบ (แบ่งจาก nocr_lines.rs BUGS ข้อ 850)

use super::*;

pub(super) fn edge_hough(max: usize, very_precise: bool, c: &mut NChar, b: &Bmp, rng: &mut Rng) {
    let (w, h) = (b.width() as i32, b.height() as i32);
    if w < 6 || h < 6 {
        return random_lines(max, very_precise, c, b, rng);
    }
    let fg = mask(b);
    // ขอบแบบ Sobel บนภาพหมึก ใช้เพิ่มน้ำหนักจุดขอบตอนลงคะแนน
    let mut edges = vec![vec![false; h as usize]; w as usize];
    for y in 1..h - 1 {
        for x in 1..w - 1 {
            let v = |xx: i32, yy: i32| fg[xx as usize][yy as usize] as i32;
            let gx = -v(x - 1, y - 1) - 2 * v(x - 1, y) - v(x - 1, y + 1)
                + v(x + 1, y - 1)
                + 2 * v(x + 1, y)
                + v(x + 1, y + 1);
            let gy = -v(x - 1, y - 1) - 2 * v(x, y - 1) - v(x + 1, y - 1)
                + v(x - 1, y + 1)
                + 2 * v(x, y + 1)
                + v(x + 1, y + 1);
            edges[x as usize][y as usize] = gx.abs() + gy.abs() > 0;
        }
    }
    let min_run = 3.max(w.min(h) / 4);
    for want in [true, false] {
        let peaks = hough_peaks(&fg, &edges, w, h, want, (max * 3).max(60));
        for (theta, rho) in peaks {
            if (if want { c.fg.len() } else { c.bg.len() }) >= max {
                break;
            }
            let Some((x1, y1, x2, y2)) = longest_run(theta, rho, &fg, w, h, want, min_run) else {
                continue;
            };
            if let Some(l) = make_line(x1, y1, x2, y2, c, b) {
                if want && fg_center(&l, b, c) {
                    c.fg.push(l);
                } else if !want && bg_center(&l, b, c) {
                    c.bg.push(l);
                }
            }
        }
    }
    corner_cuts(c, b, max);
    finish(c);
}

/// จุดยอดของ Hough ทีละ 2 องศา ระงับจุดที่ไม่ใช่ค่าสูงสุดในกรอบ ±4 องศา ±2 จุด · ตาม HoughPeaksOnMask
pub(super) fn hough_peaks(
    fg: &[Vec<bool>],
    edges: &[Vec<bool>],
    w: i32,
    h: i32,
    want: bool,
    max_peaks: usize,
) -> Vec<(f64, i32)> {
    const T: usize = 90;
    let diag = ((w * w + h * h) as f64).sqrt().ceil() as i32;
    let rc = (2 * diag + 1) as usize;
    let (sin, cos): (Vec<f64>, Vec<f64>) = (0..T)
        .map(|t| {
            let a = std::f64::consts::PI * t as f64 / T as f64;
            (a.sin(), a.cos())
        })
        .unzip();
    let mut acc = vec![vec![0i32; rc]; T];
    for y in 0..h {
        for x in 0..w {
            if fg[x as usize][y as usize] != want {
                continue;
            }
            let wt = 1 + edges[x as usize][y as usize] as i32;
            for t in 0..T {
                let r = (x as f64 * cos[t] + y as f64 * sin[t]).round_ties_even() as i32 + diag;
                if r >= 0 && (r as usize) < rc {
                    acc[t][r as usize] += wt;
                }
            }
        }
    }
    let min_votes = 4.max(w.min(h) / 3);
    let mut peaks: Vec<(f64, i32, i32)> = vec![];
    for t in 0..T {
        for r in 1..rc - 1 {
            let v = acc[t][r];
            if v < min_votes {
                continue;
            }
            let mut peak = true;
            'n: for dt in -2i32..=2 {
                for dr in -2i32..=2 {
                    if dt == 0 && dr == 0 {
                        continue;
                    }
                    let tt = ((t as i32 + dt + T as i32) % T as i32) as usize;
                    let rr = r as i32 + dr;
                    if rr < 0 || rr as usize >= rc {
                        continue;
                    }
                    let o = acc[tt][rr as usize];
                    if o > v || (o == v && (tt < t || (tt == t && (rr as usize) < r))) {
                        peak = false;
                        break 'n;
                    }
                }
            }
            if peak {
                peaks.push((
                    std::f64::consts::PI * t as f64 / T as f64,
                    r as i32 - diag,
                    v,
                ));
            }
        }
    }
    peaks.sort_by_key(|p| std::cmp::Reverse(p.2));
    peaks.truncate(max_peaks);
    peaks.into_iter().map(|p| (p.0, p.1)).collect()
}

/// ช่วงที่ยาวที่สุดของจุดชนิดที่ต้องการตามเส้นของจุดยอด · ตาม LongestRunAlongLine
pub(super) fn longest_run(
    theta: f64,
    rho: i32,
    fg: &[Vec<bool>],
    w: i32,
    h: i32,
    want: bool,
    min_run: i32,
) -> Option<(i32, i32, i32, i32)> {
    let (ct, st) = (theta.cos(), theta.sin());
    let diag = ((w * w + h * h) as f64).sqrt().ceil() as i32;
    let (mut best, mut bs, mut be) = (0, (0, 0), (0, 0));
    let (mut inrun, mut run, mut rs, mut re, mut last_in) = (false, 0, (0, 0), (0, 0), false);
    for t in -diag..=diag {
        let x = (rho as f64 * ct - t as f64 * st).round_ties_even() as i32;
        let y = (rho as f64 * st + t as f64 * ct).round_ties_even() as i32;
        let inside = x >= 0 && y >= 0 && x < w && y < h;
        if inside && last_in && (x, y) == re && inrun {
            continue;
        }
        if inside && fg[x as usize][y as usize] == want {
            if !inrun {
                inrun = true;
                run = 1;
                rs = (x, y);
            } else {
                run += 1;
            }
            re = (x, y);
        } else {
            if inrun && run > best {
                best = run;
                bs = rs;
                be = re;
            }
            inrun = false;
            run = 0;
        }
        last_in = inside;
    }
    if inrun && run > best {
        best = run;
        bs = rs;
        be = re;
    }
    (best >= min_run).then_some((bs.0, bs.1, be.0, be.1))
}
