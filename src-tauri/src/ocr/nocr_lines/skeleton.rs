//! สร้างเส้นแบบ SkeletonDistance แกนกลางของตัวอักษรกับระยะห่าง (แบ่งจาก nocr_lines.rs BUGS ข้อ 850)

use super::*;

pub(super) fn zhang_suen(mut im: Vec<Vec<bool>>, w: i32, h: i32) -> Vec<Vec<bool>> {
    let (w, h) = (w as usize, h as usize);
    let mut changed = true;
    let mut iter = 200;
    while changed && iter > 0 {
        iter -= 1;
        changed = false;
        for step in 0..2 {
            let mut rm = vec![];
            for y in 1..h.saturating_sub(1) {
                for x in 1..w.saturating_sub(1) {
                    if !im[x][y] {
                        continue;
                    }
                    let (p2, p3, p4, p5, p6, p7, p8, p9) = (
                        im[x][y - 1],
                        im[x + 1][y - 1],
                        im[x + 1][y],
                        im[x + 1][y + 1],
                        im[x][y + 1],
                        im[x - 1][y + 1],
                        im[x - 1][y],
                        im[x - 1][y - 1],
                    );
                    let bsum = [p2, p3, p4, p5, p6, p7, p8, p9]
                        .iter()
                        .filter(|v| **v)
                        .count();
                    if !(2..=6).contains(&bsum) {
                        continue;
                    }
                    let seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
                    if seq.windows(2).filter(|w| !w[0] && w[1]).count() != 1 {
                        continue;
                    }
                    if step == 0 {
                        if (p2 && p4 && p6) || (p4 && p6 && p8) {
                            continue;
                        }
                    } else if (p2 && p4 && p8) || (p2 && p6 && p8) {
                        continue;
                    }
                    rm.push((x, y));
                }
            }
            if !rm.is_empty() {
                changed = true;
                for (x, y) in rm {
                    im[x][y] = false;
                }
            }
        }
    }
    im
}

pub(super) fn neighbors(m: &[Vec<bool>], x: i32, y: i32, w: i32, h: i32) -> usize {
    let mut n = 0;
    for dy in -1..=1 {
        for dx in -1..=1 {
            if dx == 0 && dy == 0 {
                continue;
            }
            let (nx, ny) = (x + dx, y + dy);
            if nx >= 0 && ny >= 0 && nx < w && ny < h && m[nx as usize][ny as usize] {
                n += 1;
            }
        }
    }
    n
}

/// ไล่เส้นทางของโครงกระดูก ที่ทางแยกเลือกทางที่ต่อแนวเดิม · ตาม TraceFrom
pub(super) fn trace(
    m: &[Vec<bool>],
    vis: &mut [Vec<bool>],
    sx: i32,
    sy: i32,
    w: i32,
    h: i32,
) -> Vec<(i32, i32)> {
    const DX: [i32; 8] = [1, -1, 0, 0, 1, 1, -1, -1];
    const DY: [i32; 8] = [0, 0, 1, -1, 1, -1, 1, -1];
    let (mut x, mut y) = (sx, sy);
    let mut path = vec![(x, y)];
    vis[x as usize][y as usize] = true;
    let (mut ldx, mut ldy) = (0, 0);
    loop {
        let mut best: Option<(i32, i32, i32)> = None;
        for i in 0..8 {
            let (dx, dy) = (DX[i], DY[i]);
            let (nx, ny) = (x + dx, y + dy);
            if nx < 0
                || ny < 0
                || nx >= w
                || ny >= h
                || !m[nx as usize][ny as usize]
                || vis[nx as usize][ny as usize]
            {
                continue;
            }
            let score = if ldx == 0 && ldy == 0 {
                -(i as i32)
            } else {
                (dx * ldx + dy * ldy) * 100 + if dx == 0 || dy == 0 { 10 } else { 0 } - i as i32
            };
            if best.is_none_or(|b| score > b.0) {
                best = Some((score, dx, dy));
            }
        }
        let Some((_, dx, dy)) = best else { break };
        x += dx;
        y += dy;
        vis[x as usize][y as usize] = true;
        path.push((x, y));
        ldx = dx;
        ldy = dy;
    }
    path
}

pub(super) fn dp_indices(path: &[(i32, i32)], eps: f64) -> Vec<usize> {
    if path.is_empty() {
        return vec![];
    }
    if path.len() == 1 {
        return vec![0];
    }
    let mut keep = vec![false; path.len()];
    keep[0] = true;
    let last = path.len() - 1;
    keep[last] = true;
    fn rec(p: &[(i32, i32)], i: usize, j: usize, eps: f64, keep: &mut [bool]) {
        if j < i + 2 {
            return;
        }
        let (a, b) = (p[i], p[j]);
        let (dx, dy) = ((b.0 - a.0) as f64, (b.1 - a.1) as f64);
        let len = (dx * dx + dy * dy).sqrt();
        let (mut md, mut mi) = (0.0, None);
        for (k, q) in p.iter().enumerate().take(j).skip(i + 1) {
            let d = if len < 1e-9 {
                (((q.0 - a.0) * (q.0 - a.0) + (q.1 - a.1) * (q.1 - a.1)) as f64).sqrt()
            } else {
                (dy * q.0 as f64 - dx * q.1 as f64 + (b.0 * a.1) as f64 - (b.1 * a.0) as f64).abs()
                    / len
            };
            if d > md {
                md = d;
                mi = Some(k);
            }
        }
        if let Some(k) = mi
            && md > eps
        {
            keep[k] = true;
            rec(p, i, k, eps, keep);
            rec(p, k, j, eps, keep);
        }
    }
    if path.len() >= 3 {
        rec(path, 0, last, eps, &mut keep);
    }
    (0..path.len()).filter(|i| keep[*i]).collect()
}

pub(super) fn emit_segment(
    path: &[(i32, i32)],
    lo: usize,
    hi: usize,
    c: &mut NChar,
    b: &Bmp,
    max: usize,
) {
    if lo >= hi || c.fg.len() >= max {
        return;
    }
    if let Some(l) = make_line(path[lo].0, path[lo].1, path[hi].0, path[hi].1, c, b)
        && fg_center(&l, b, c)
    {
        c.fg.push(l);
        return;
    }
    if hi - lo <= 1 {
        return;
    }
    let mid = (lo + hi) / 2;
    emit_segment(path, lo, mid, c, b, max);
    emit_segment(path, mid, hi, c, b, max);
}

pub(super) fn skeleton_distance(
    max: usize,
    very_precise: bool,
    c: &mut NChar,
    b: &Bmp,
    rng: &mut Rng,
) {
    let (w, h) = (b.width() as i32, b.height() as i32);
    if w < 4 || h < 4 {
        return random_lines(max, very_precise, c, b, rng);
    }
    let fg = mask(b);
    let skel = zhang_suen(fg.clone(), w, h);
    // เส้นตามแถวคอลัมน์ทแยงก่อน จับเส้นตรงแกนได้แน่นอน
    let mut cands = vec![];
    for y in 0..h {
        let xs: Vec<i32> = (0..w).filter(|x| fg[*x as usize][y as usize]).collect();
        if let (Some(&f), Some(&l)) = (xs.first(), xs.last())
            && l - f + 1 >= 4
        {
            cands.push(Cand {
                kind: Kind::Row,
                len: l - f + 1,
                x1: f,
                y1: y,
                x2: l,
                y2: y,
                coord: y,
            });
        }
    }
    for x in 0..w {
        let ys: Vec<i32> = (0..h).filter(|y| fg[x as usize][*y as usize]).collect();
        if let (Some(&f), Some(&l)) = (ys.first(), ys.last())
            && l - f + 1 >= 4
        {
            cands.push(Cand {
                kind: Kind::Col,
                len: l - f + 1,
                x1: x,
                y1: f,
                x2: x,
                y2: l,
                coord: x,
            });
        }
    }
    diag_cands(&fg, w, h, false, true, &mut cands);
    diag_cands(&fg, w, h, true, true, &mut cands);
    emit_greedy(cands, w, h, c, b, max, true);
    // โครงกระดูกเติมเส้นโค้งกับเส้นเอียงอื่น
    let mut vis = vec![vec![false; h as usize]; w as usize];
    let mut paths = vec![];
    for pass in 0..2 {
        for y in 0..h {
            for x in 0..w {
                if skel[x as usize][y as usize]
                    && !vis[x as usize][y as usize]
                    && (pass == 1 || neighbors(&skel, x, y, w, h) == 1)
                {
                    let p = trace(&skel, &mut vis, x, y, w, h);
                    if p.len() >= 2 {
                        paths.push(p);
                    }
                }
            }
        }
    }
    for p in paths {
        if c.fg.len() >= max {
            break;
        }
        let k = dp_indices(&p, 1.0);
        for i in 0..k.len().saturating_sub(1) {
            if c.fg.len() >= max {
                break;
            }
            emit_segment(&p, k[i], k[i + 1], c, b, max);
        }
    }
    // เส้นหลังจากช่องว่างที่ลึกและยาว
    let dt = chamfer(&fg, w, h);
    let mut bc = vec![];
    for y in 0..h {
        let (mut best, mut bs, mut be, mut x) = (0, -1, -1, 0);
        while x < w {
            if fg[x as usize][y as usize] {
                x += 1;
                continue;
            }
            let s = x;
            while x < w && !fg[x as usize][y as usize] {
                x += 1;
            }
            if x - s > best {
                best = x - s;
                bs = s;
                be = x - 1;
            }
        }
        if best >= 4 {
            let d = dt[((bs + be) / 2) as usize][y as usize];
            bc.push(Cand {
                kind: Kind::Row,
                len: best.max(d * best),
                x1: bs,
                y1: y,
                x2: be,
                y2: y,
                coord: y,
            });
        }
    }
    for x in 0..w {
        let (mut best, mut bs, mut be, mut y) = (0, -1, -1, 0);
        while y < h {
            if fg[x as usize][y as usize] {
                y += 1;
                continue;
            }
            let s = y;
            while y < h && !fg[x as usize][y as usize] {
                y += 1;
            }
            if y - s > best {
                best = y - s;
                bs = s;
                be = y - 1;
            }
        }
        if best >= 4 {
            let d = dt[x as usize][((bs + be) / 2) as usize];
            bc.push(Cand {
                kind: Kind::Col,
                len: best.max(d * best),
                x1: x,
                y1: bs,
                x2: x,
                y2: be,
                coord: x,
            });
        }
    }
    diag_cands(&fg, w, h, false, false, &mut bc);
    diag_cands(&fg, w, h, true, false, &mut bc);
    emit_greedy(bc, w, h, c, b, max, false);
    corner_cuts(c, b, max);
    finish(c);
}

/// ระยะถึงหมึกที่ใกล้ที่สุด ตั้งฉาก 3 ทแยง 4 สองรอบ · ตาม ChamferDistanceTransform
pub(super) fn chamfer(fg: &[Vec<bool>], w: i32, h: i32) -> Vec<Vec<i32>> {
    let (w, h) = (w as usize, h as usize);
    let mut d: Vec<Vec<i32>> = (0..w)
        .map(|x| {
            (0..h)
                .map(|y| if fg[x][y] { 0 } else { 1_000_000 })
                .collect()
        })
        .collect();
    for y in 0..h {
        for x in 0..w {
            if d[x][y] == 0 {
                continue;
            }
            let mut v = d[x][y];
            if x > 0 {
                v = v.min(d[x - 1][y] + 3);
            }
            if y > 0 {
                v = v.min(d[x][y - 1] + 3);
            }
            if x > 0 && y > 0 {
                v = v.min(d[x - 1][y - 1] + 4);
            }
            if x + 1 < w && y > 0 {
                v = v.min(d[x + 1][y - 1] + 4);
            }
            d[x][y] = v;
        }
    }
    for y in (0..h).rev() {
        for x in (0..w).rev() {
            if d[x][y] == 0 {
                continue;
            }
            let mut v = d[x][y];
            if x + 1 < w {
                v = v.min(d[x + 1][y] + 3);
            }
            if y + 1 < h {
                v = v.min(d[x][y + 1] + 3);
            }
            if x + 1 < w && y + 1 < h {
                v = v.min(d[x + 1][y + 1] + 4);
            }
            if x > 0 && y + 1 < h {
                v = v.min(d[x - 1][y + 1] + 4);
            }
            d[x][y] = v;
        }
    }
    d
}
