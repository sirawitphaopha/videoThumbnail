//! ตัวช่วยของสองแบบที่มีโครงสร้าง หาเส้นตรงที่ยาวที่สุดในแต่ละทิศ (แบ่งจาก nocr_lines.rs BUGS ข้อ 850)

use super::*;

pub(super) fn mask(b: &Bmp) -> Vec<Vec<bool>> {
    (0..b.width() as i32)
        .map(|x| {
            (0..b.height() as i32)
                .map(|y| alpha(b, x, y) > FG)
                .collect()
        })
        .collect()
}

/// เส้นหน้าตามแกนกลาง ยอมจุดพื้นได้ไม่เกิน min(2, จำนวนจุด/15) จากขอบเรียบของตัวอักษร · ตาม IsFgCenterline
pub(super) fn fg_center(op: &NLine, b: &Bmp, c: &NChar) -> bool {
    if (op.start.x - op.end.x).abs() < 2 && (op.end.y - op.start.y).abs() < 2 {
        return false;
    }
    let (w, h) = (b.width() as i32, b.height() as i32);
    let (mut total, mut bg) = (0, 0);
    for p in op.scaled_points(c, w, h) {
        if p.x < 0 || p.y < 0 || p.x >= w || p.y >= h {
            continue;
        }
        total += 1;
        if alpha(b, p.x, p.y) <= FG {
            bg += 1;
        }
    }
    total > 0 && bg <= 2.min(total / 15)
}

/// เส้นหลังตามแกนกลาง ต้องอยู่บนพื้นทุกจุด · ตาม IsBgCenterline
pub(super) fn bg_center(op: &NLine, b: &Bmp, c: &NChar) -> bool {
    if (op.start.x - op.end.x).abs() < 2 && (op.end.y - op.start.y).abs() < 2 {
        return false;
    }
    let (w, h) = (b.width() as i32, b.height() as i32);
    op.scaled_points(c, w, h)
        .into_iter()
        .all(|p| p.x < 0 || p.y < 0 || p.x >= w || p.y >= h || alpha(b, p.x, p.y) <= FG)
}

pub(super) fn to_nocr(x: i32, y: i32, c: &NChar, b: &Bmp) -> Pt {
    if b.width() as i32 == c.width && b.height() as i32 == c.height {
        return Pt { x, y };
    }
    Pt {
        x: (x as f64 * c.width as f64 / b.width() as f64).round_ties_even() as i32,
        y: (y as f64 * c.height as f64 / b.height() as f64).round_ties_even() as i32,
    }
}

pub(super) fn make_line(x1: i32, y1: i32, x2: i32, y2: i32, c: &NChar, b: &Bmp) -> Option<NLine> {
    if x1 == x2 && y1 == y2 {
        return None;
    }
    let (s, e) = (to_nocr(x1, y1, c, b), to_nocr(x2, y2, c, b));
    (s != e).then_some(NLine { start: s, end: e })
}

/// เส้นตัดมุมหกเส้นแบบที่แบบสุ่มใช้ในรอบแรกของเส้นหลัง · ตาม AddCornerCuts
pub(super) fn corner_cuts(c: &mut NChar, b: &Bmp, max: usize) {
    let (w, h) = (c.width, c.height);
    if w <= 4 || h <= 4 {
        return;
    }
    for (x1, y1, x2, y2) in [
        (0, 4, 4, 0),
        (0, 2, 2, 0),
        (w, 4, w - 4, 0),
        (w, 2, w - 2, 0),
        (0, h - 4, 4, h),
        (w, h - 4, w - 4, h),
    ] {
        if c.bg.len() >= max {
            return;
        }
        let l = NLine::new(x1, y1, x2, y2);
        if bg_center(&l, b, c) {
            c.bg.push(l);
        }
    }
}

pub(super) fn finish(c: &mut NChar) {
    remove_duplicates(&mut c.fg);
    remove_duplicates(&mut c.bg);
    let (w, h) = (c.width, c.height);
    remove_similar(&mut c.fg, w, h);
    remove_similar(&mut c.bg, w, h);
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Kind {
    Row,
    Col,
    Diag,
    Anti,
}

#[derive(Clone, Copy)]
pub(super) struct Cand {
    pub(super) kind: Kind,
    pub(super) len: i32,
    pub(super) x1: i32,
    pub(super) y1: i32,
    pub(super) x2: i32,
    pub(super) y2: i32,
    pub(super) coord: i32,
}

/// เลือกเส้นจากยาวไปสั้น เว้นระยะต่อชนิด · ตาม EmitGreedyByLength
pub(super) fn emit_greedy(
    mut cands: Vec<Cand>,
    w: i32,
    h: i32,
    c: &mut NChar,
    b: &Bmp,
    cap: usize,
    fg: bool,
) {
    cands.sort_by_key(|x| std::cmp::Reverse(x.len));
    let (sx, sy, sd) = (2.max(w / 10), 2.max(h / 10), 2.max(w.min(h) / 6));
    let mut picked: [Vec<i32>; 4] = Default::default();
    for cd in cands {
        if (if fg { c.fg.len() } else { c.bg.len() }) >= cap {
            break;
        }
        let (k, sp) = match cd.kind {
            Kind::Row => (0, sy),
            Kind::Col => (1, sx),
            Kind::Diag => (2, sd),
            Kind::Anti => (3, sd),
        };
        if picked[k].iter().any(|p| (p - cd.coord).abs() < sp) {
            continue;
        }
        let Some(l) = make_line(cd.x1, cd.y1, cd.x2, cd.y2, c, b) else {
            continue;
        };
        if if fg {
            fg_center(&l, b, c)
        } else {
            bg_center(&l, b, c)
        } {
            if fg {
                c.fg.push(l);
            } else {
                c.bg.push(l);
            }
            picked[k].push(cd.coord);
        }
    }
}

/// เส้นทแยงที่ยาวที่สุดของจุดชนิดที่ต้องการในแต่ละเส้นทแยง (ยาวอย่างน้อย 5) · ตาม CollectFgDiagonalCandidates กับ CollectBgDiagonalCandidates
pub(super) fn diag_cands(
    m: &[Vec<bool>],
    w: i32,
    h: i32,
    anti: bool,
    want: bool,
    out: &mut Vec<Cand>,
) {
    let (lo, hi) = if anti {
        (0, w + h - 2)
    } else {
        (-(h - 1), w - 1)
    };
    for cc in lo..=hi {
        let (mut x, mut y) = if anti {
            let x = 0.max(cc - (h - 1));
            (x, cc - x)
        } else {
            let x = 0.max(-cc);
            (x, x + cc)
        };
        let (mut best, mut bs, mut be) = (0, (0, 0), (0, 0));
        let (mut run, mut rs) = (0, (0, 0));
        while x >= 0 && y >= 0 && x < w && y < h {
            if m[x as usize][y as usize] == want {
                if run == 0 {
                    rs = (x, y);
                }
                run += 1;
                if run > best {
                    best = run;
                    bs = rs;
                    be = (x, y);
                }
            } else {
                run = 0;
            }
            if anti {
                x += 1;
                y -= 1;
            } else {
                x += 1;
                y += 1;
            }
        }
        if best >= 5 {
            out.push(Cand {
                kind: if anti { Kind::Anti } else { Kind::Diag },
                len: best,
                x1: bs.0,
                y1: bs.1,
                x2: be.0,
                y2: be.1,
                coord: cc,
            });
        }
    }
}
