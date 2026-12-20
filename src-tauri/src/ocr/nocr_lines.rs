//! สร้างเส้นของตัวอักษรตอนสอน nOCR (แผน OCR ขั้น 5 · BUGS ข้อ 143) วิธีวาดเส้นสามแบบให้เลือกแบบ Subtitle Edit
//!   Random (ค่าตั้งต้น) สุ่มเส้น เส้นตั้ง เส้นนอน เส้นยาว กลาง สั้น ตรวจทีละเส้นว่าทับหมึกหรือพื้นจริง
//!   SkeletonDistance ทำโครงกระดูกของตัวด้วย Zhang-Suen แล้วไล่เส้นทางย่อด้วย Douglas-Peucker บวกเส้นตามแถวคอลัมน์ทแยงที่ยาวที่สุด
//!     เส้นหลังจากช่องว่างที่ลึกที่สุด (Chamfer distance transform) บวกเส้นตัดมุม
//!   EdgeHough หาเส้นตรงด้วย Hough transform บนหมึกและบนพื้น เก็บช่วงที่ยาวที่สุดตามเส้น บวกเส้นตัดมุม
//! ทุกแบบตัดเส้นซ้ำและเส้นที่ใกล้กันมาก (มุมต่างไม่ถึง 5 องศา จุดกลางใกล้กัน) เก็บเส้นที่ยาวกว่า
//!
//! แปลจาก src/libuilogic/Ocr/NOcrLineGenerator.cs กับ GenerateLineSegmentsRandom IsMatchPointForeGround IsMatchPointBackGround RemoveDuplicates
//! ใน NOcrChar.cs ของ Subtitle Edit สัญญา MIT · Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs
//! ตัวสุ่มเป็น xorshift ใส่เมล็ดได้ ผลซ้ำได้ในเทส (Subtitle Edit ใช้ Random.Shared)

#![allow(
    dead_code,
    reason = "ระบบ OCR ตามแผน OCR (BUGS ข้อ 143) บางฟังก์ชันเรียกจากตัวคุมงานกับเทส ยังไม่ได้ต่อเข้าหน้าจอครบทุกตัว (BUGS ข้อ 571.7)"
)]

use crate::ocr::nocr::{Bmp, NChar, NLine, Pt};

const FG: u8 = 150;

/// วิธีวาดเส้น
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, Default)]
pub enum Algo {
    #[default]
    Random,
    SkeletonDistance,
    EdgeHough,
}

/// ตัวสุ่มแบบ xorshift64* · next(n) ให้ค่า 0 ถึง n − 1 แบบ Random.Next(n)
pub struct Rng(u64);
impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed.max(1).wrapping_mul(0x9E3779B97F4A7C15) | 1)
    }
    pub fn from_time() -> Self {
        Rng::new(
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos() as u64)
                .unwrap_or(7),
        )
    }
    pub fn next(&mut self, n: i32) -> i32 {
        if n <= 0 {
            return 0;
        }
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        ((self.0.wrapping_mul(0x2545F4914F6CDD1D) >> 33) % n as u64) as i32
    }
}

#[inline]
fn alpha(b: &Bmp, x: i32, y: i32) -> u8 {
    b.get_pixel(x as u32, y as u32)[3]
}

/// สร้างเส้นให้ตัวอักษรตามวิธีที่เลือก · max เส้นหน้าและเส้นหลังอย่างละไม่เกินค่านี้โดยประมาณ · ตาม GenerateLineSegments
pub fn generate(max: usize, very_precise: bool, c: &mut NChar, b: &Bmp, algo: Algo, rng: &mut Rng) {
    match algo {
        Algo::SkeletonDistance => skeleton_distance(max, very_precise, c, b, rng),
        Algo::EdgeHough => edge_hough(max, very_precise, c, b, rng),
        Algo::Random => random_lines(max, very_precise, c, b, rng),
    }
}

/// เส้นหน้าต้องทับหมึกทุกจุด · หลวม (loose) ตรวจจุดข้างเคียงสี่ทิศด้วยเมื่อภาพกว้างหรือสูงเกิน 10 · ตาม IsMatchPointForeGround
pub fn fg_ok(op: &NLine, loose: bool, b: &Bmp, c: &NChar) -> bool {
    if (op.start.x - op.end.x).abs() < 2 && (op.end.y - op.start.y).abs() < 2 {
        return false;
    }
    let (w, h) = (b.width() as i32, b.height() as i32);
    for p in op.scaled_points(c, w, h) {
        if p.x < 0 || p.y < 0 || p.x >= w || p.y >= h {
            continue;
        }
        if alpha(b, p.x, p.y) <= FG {
            return false;
        }
        if !loose {
            continue;
        }
        if w > 10 && p.x + 1 < w && alpha(b, p.x + 1, p.y) <= FG {
            return false;
        }
        if w > 10 && p.x >= 1 && alpha(b, p.x - 1, p.y) <= FG {
            return false;
        }
        if h > 10 && p.y + 1 < h && alpha(b, p.x, p.y + 1) <= FG {
            return false;
        }
        if h > 10 && p.y >= 1 && alpha(b, p.x, p.y - 1) <= FG {
            return false;
        }
    }
    true
}

/// เส้นหลังต้องอยู่บนพื้นทุกจุด · หลวมตรวจจุดข้างเคียงสี่ทิศด้วย · ตาม IsMatchPointBackGround
pub fn bg_ok(op: &NLine, loose: bool, b: &Bmp, c: &NChar) -> bool {
    let (w, h) = (b.width() as i32, b.height() as i32);
    for p in op.scaled_points(c, w, h) {
        if p.x < 0 || p.y < 0 || p.x >= w || p.y >= h {
            continue;
        }
        if alpha(b, p.x, p.y) > FG {
            return false;
        }
        if !loose {
            continue;
        }
        if w > 10 && p.x + 1 < w && alpha(b, p.x + 1, p.y) > FG {
            return false;
        }
        if w > 10 && p.x >= 1 && alpha(b, p.x - 1, p.y) > FG {
            return false;
        }
        if h > 10 && p.y + 1 < h && alpha(b, p.x, p.y + 1) > FG {
            return false;
        }
        if h > 10 && p.y >= 1 && alpha(b, p.x, p.y - 1) > FG {
            return false;
        }
    }
    true
}

/// เส้นตั้งที่ x เดียวกันหรือเส้นนอนที่ y เดียวกันที่อยู่ในช่วงของอีกเส้น ตัดทิ้ง · ตาม RemoveDuplicates
pub fn remove_duplicates(lines: &mut Vec<NLine>) {
    let mut del = vec![false; lines.len()];
    for i in 0..lines.len() {
        let o = lines[i];
        for j in 0..lines.len() {
            if j == i || del[j] {
                continue;
            }
            let n = lines[j];
            if n.start.x == n.end.x && o.start.x == o.end.x && n.start.x == o.start.x {
                if n.start.y.max(n.end.y) <= o.start.y.max(o.end.y)
                    && n.start.y.min(n.end.y) >= o.start.y.min(o.end.y)
                {
                    del[j] = true;
                }
            } else if n.start.y == n.end.y
                && o.start.y == o.end.y
                && n.start.y == o.start.y
                && n.start.x.max(n.end.x) <= o.start.x.max(o.end.x)
                && n.start.x.min(n.end.x) >= o.start.x.min(o.end.x)
            {
                del[j] = true;
            }
        }
    }
    let mut k = 0;
    lines.retain(|_| {
        k += 1;
        !del[k - 1]
    });
}

fn angle(l: &NLine) -> f64 {
    let mut a = ((l.end.y - l.start.y) as f64).atan2((l.end.x - l.start.x) as f64);
    if a < 0.0 {
        a += std::f64::consts::PI;
    }
    if a >= std::f64::consts::PI {
        a -= std::f64::consts::PI;
    }
    a
}
fn len2(l: &NLine) -> i32 {
    let (dx, dy) = (l.end.x - l.start.x, l.end.y - l.start.y);
    dx * dx + dy * dy
}
fn axis_dist(a: f64) -> f64 {
    let pi = std::f64::consts::PI;
    a.min(pi - a).min((a - pi / 2.0).abs())
}

/// เส้นคู่ที่มุมต่างไม่ถึง 5 องศาและจุดกลางใกล้กัน เก็บเส้นที่ยาวกว่า ยาวพอกันเก็บเส้นที่ตรงแกนกว่า · ตาม RemoveSimilarLines
pub fn remove_similar(lines: &mut Vec<NLine>, w: i32, h: i32) {
    if lines.len() < 2 {
        return;
    }
    let thr = std::f64::consts::PI * 5.0 / 180.0;
    let md = 2.0f64.max(w.min(h) as f64 / 8.0);
    let ang: Vec<f64> = lines.iter().map(angle).collect();
    let mid: Vec<(f64, f64)> = lines
        .iter()
        .map(|l| {
            (
                (l.start.x + l.end.x) as f64 / 2.0,
                (l.start.y + l.end.y) as f64 / 2.0,
            )
        })
        .collect();
    let ln: Vec<i32> = lines.iter().map(len2).collect();
    let mut rm = vec![false; lines.len()];
    for i in 0..lines.len() {
        if rm[i] {
            continue;
        }
        for j in i + 1..lines.len() {
            if rm[j] {
                continue;
            }
            let mut d = (ang[i] - ang[j]).abs();
            if d > std::f64::consts::PI / 2.0 {
                d = std::f64::consts::PI - d;
            }
            if d > thr {
                continue;
            }
            let (dx, dy) = (mid[i].0 - mid[j].0, mid[i].1 - mid[j].1);
            if dx * dx + dy * dy > md * md {
                continue;
            }
            let maxl = ln[i].max(ln[j]);
            let drop_j = if ((ln[i] - ln[j]).abs() as f64) <= maxl as f64 * 0.25 {
                let (ai, aj) = (axis_dist(ang[i]), axis_dist(ang[j]));
                if ai != aj { ai <= aj } else { ln[j] <= ln[i] }
            } else {
                ln[j] <= ln[i]
            };
            if drop_j {
                rm[j] = true;
            } else {
                rm[i] = true;
                break;
            }
        }
    }
    let mut k = 0;
    lines.retain(|_| {
        k += 1;
        !rm[k - 1]
    });
}

// ---------------------------------------------------------------- แบบสุ่ม

/// ตาม GenerateLineSegmentsRandom กับ GenerateLines
pub fn random_lines(max: usize, very_precise: bool, c: &mut NChar, b: &Bmp, r: &mut Rng) {
    const GIVE_UP: i32 = 15_000;
    for fg in [true, false] {
        let (mut count, mut hits) = (0, 0usize);
        let mut tvp = very_precise;
        let (mut vx, mut hy) = (2, 2);
        let (w, h) = (c.width, c.height);
        while hits < max && count < GIVE_UP {
            let mut s = Pt {
                x: r.next(w),
                y: r.next(h),
            };
            let mut e = Pt {
                x: r.next(w),
                y: r.next(h),
            };
            let big = w > 4 && h > 4;
            let ok_fn = |op: &NLine, loose: bool, c: &NChar| {
                if fg {
                    fg_ok(op, loose, b, c)
                } else {
                    bg_ok(op, loose, b, c)
                }
            };
            if count == 1 && !fg && big {
                s = Pt { x: 0, y: 4 };
                e = Pt { x: 4, y: 0 };
            } else if count == 2 && !fg && big {
                s = Pt { x: 0, y: 2 };
                e = Pt { x: 2, y: 0 };
            } else if count == 3 && !fg && big {
                s = Pt { x: w, y: 4 };
                e = Pt { x: w - 4, y: 0 };
            } else if count == 4 && !fg && big {
                s = Pt { x: w, y: 2 };
                e = Pt { x: w - 2, y: 0 };
            } else if fg && hits < 5 && count < 200 && big {
                s = Pt::default();
                e = Pt::default();
                while vx < w - 3 {
                    s = Pt { x: vx, y: 2 };
                    e = Pt { x: vx, y: h - 3 };
                    if ok_fn(&NLine { start: s, end: e }, true, c) {
                        vx += 1;
                        break;
                    }
                    vx += 1;
                }
            } else if hits < 10 && count < (if fg { 400 } else { 1000 }) && big {
                s = Pt::default();
                e = Pt::default();
                while hy < h - 3 {
                    s = Pt { x: 2, y: hy };
                    e = Pt {
                        x: w - if fg { 3 } else { 2 },
                        y: hy,
                    };
                    if ok_fn(&NLine { start: s, end: e }, true, c) {
                        hy += 1;
                        break;
                    }
                    hy += 1;
                }
            } else if hits < (if fg { 20 } else { 10 }) && count < (if fg { 2000 } else { 1000 }) {
                for _ in 0..500 {
                    if (s.x - e.x).abs() + (s.y - e.y).abs() > h / 2 {
                        break;
                    }
                    e = Pt {
                        x: r.next(w),
                        y: r.next(h),
                    };
                }
            } else if hits < 30 && count < (if fg { 3000 } else { 2000 }) {
                for _ in 0..500 {
                    if (s.x - e.x).abs() + (s.y - e.y).abs() < 15 {
                        break;
                    }
                    e = Pt {
                        x: r.next(w),
                        y: r.next(h),
                    };
                }
            } else {
                let min_len = if fg { 15 } else { 5 };
                for _ in 0..500 {
                    if (s.x - e.x).abs() + (s.y - e.y).abs() < min_len {
                        break;
                    }
                    e = Pt {
                        x: r.next(w),
                        y: r.next(h),
                    };
                }
            }
            let op = NLine { start: s, end: e };
            let list = if fg { &c.fg } else { &c.bg };
            let ok = !list.contains(&op) && s != e;
            if ok && ok_fn(&op, !tvp, c) {
                if fg {
                    c.fg.push(op);
                } else {
                    c.bg.push(op);
                }
                hits += 1;
            }
            count += 1;
            if count > GIVE_UP - 100 && !tvp {
                tvp = true;
            }
        }
    }
    remove_duplicates(&mut c.fg);
    remove_duplicates(&mut c.bg);
    let (w, h) = (c.width, c.height);
    remove_similar(&mut c.fg, w, h);
    remove_similar(&mut c.bg, w, h);
}

mod segments;
use segments::*;

mod skeleton;
use skeleton::*;

mod hough;
use hough::*;

#[cfg(test)]
#[path = "nocr_lines_tests.rs"]
mod tests;
