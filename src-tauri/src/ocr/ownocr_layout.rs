//! ก้อนหมึกกับการจัดตำแหน่งของตัวสอนเอง แยกก้อนหมึกในภาพบรรทัด จัดว่าก้อนไหนเป็นตัวหลัก ก้อนไหนอยู่บนหรือล่างแถบตัวอักษร
//! แยกจาก ownocr.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R2 (BUGS ข้อ 977.2) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ก้อนหมึกหนึ่งก้อน พิกัดในภาพของบรรทัด ภาพมีแต่หมึกของก้อนนี้
#[derive(Clone, Debug)]
pub struct Blob {
    pub x0: i32,
    pub y0: i32,
    pub x1: i32,
    pub y1: i32,
    pub bmp: Bmp,
}

impl Blob {
    pub(super) fn w(&self) -> i32 {
        self.x1 - self.x0
    }
    pub(super) fn h(&self) -> i32 {
        self.y1 - self.y0
    }
    fn cx(&self) -> i32 {
        (self.x0 + self.x1) / 2
    }
}

/// ก้อนหมึกแปดทิศของภาพสองสี (จุดที่มีความทึบ) เรียงซ้ายไปขวา
pub fn blobs(img: &Bmp) -> Vec<Blob> {
    let (w, h) = img.dimensions();
    let mut seen = vec![false; (w * h) as usize];
    let mut out = vec![];
    for sy in 0..h {
        for sx in 0..w {
            let i = (sy * w + sx) as usize;
            if seen[i] || img.get_pixel(sx, sy)[3] == 0 {
                continue;
            }
            seen[i] = true;
            let mut stack = vec![(sx, sy)];
            let mut px = vec![];
            let (mut x0, mut y0, mut x1, mut y1) = (sx, sy, sx, sy);
            while let Some((x, y)) = stack.pop() {
                px.push((x, y));
                x0 = x0.min(x);
                y0 = y0.min(y);
                x1 = x1.max(x);
                y1 = y1.max(y);
                for dy in -1i32..=1 {
                    for dx in -1i32..=1 {
                        let (nx, ny) = (x as i32 + dx, y as i32 + dy);
                        if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 {
                            continue;
                        }
                        let j = (ny as u32 * w + nx as u32) as usize;
                        if !seen[j] && img.get_pixel(nx as u32, ny as u32)[3] != 0 {
                            seen[j] = true;
                            stack.push((nx as u32, ny as u32));
                        }
                    }
                }
            }
            let mut bmp = RgbaImage::new(x1 - x0 + 1, y1 - y0 + 1);
            for (x, y) in px {
                bmp.put_pixel(x - x0, y - y0, *img.get_pixel(x, y));
            }
            out.push(Blob {
                x0: x0 as i32,
                y0: y0 as i32,
                x1: x1 as i32 + 1,
                y1: y1 as i32 + 1,
                bmp,
            });
        }
    }
    out.sort_by_key(|b| (b.x0, b.y0));
    out
}

// ---------------------------------------------------------------- จัดตำแหน่ง

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Zone {
    Base,
    Above,
    Below,
}

/// ก้อนหลักหนึ่งกลุ่ม (ตัวหลักที่ซ้อนกันในแนวตั้ง เช่น ทวิภาค อัศเจรีย์ นับเป็นกลุ่มเดียว) กับก้อนเหนือใต้ที่ผูกอยู่
#[derive(Clone, Debug, Default)]
pub struct Group {
    pub bases: Vec<usize>,
    pub above: Vec<usize>,
    pub below: Vec<usize>,
}

/// ผังของหนึ่งบรรทัด · แถบตัวอักษรคือขอบบนกับเส้นฐานที่ตัวหลักส่วนใหญ่อยู่
pub struct Layout {
    pub blobs: Vec<Blob>,
    pub zones: Vec<Zone>,
    pub groups: Vec<Group>,
    pub body_top: i32,
    pub baseline: i32,
}

impl Layout {
    pub fn body(&self) -> i32 {
        (self.baseline - self.body_top).max(1)
    }
    /// ตำแหน่งบนที่เก็บในฐาน นับจากขอบบนของแถบ บวกความสูงแถบหนึ่งช่วงให้ก้อนที่อยู่เหนือแถบไม่ติดลบ
    pub fn margin(&self, b: &Blob) -> i32 {
        (b.y0 - self.body_top + self.body()).max(0)
    }
    pub(super) fn span(&self, g: &Group) -> (i32, i32) {
        let all = g.bases.iter().chain(&g.above).chain(&g.below);
        (
            all.clone().map(|&i| self.blobs[i].x0).min().unwrap_or(0),
            all.map(|&i| self.blobs[i].x1).max().unwrap_or(0),
        )
    }
}

fn median(mut v: Vec<i32>) -> i32 {
    if v.is_empty() {
        return 0;
    }
    v.sort();
    v[v.len() / 2]
}

/// จัดก้อนของหนึ่งบรรทัด · ก้อนที่สูงอย่างน้อย 45% ของก้อนสูงสุดเป็นตัวหลัก ขอบบนแถบกับเส้นฐานคือค่ากลางของตัวหลัก
/// ก้อนเล็กที่อยู่เหนือขอบบนแถบเป็นก้อนบน ใต้เส้นฐานเป็นก้อนล่าง ที่เหลือเป็นตัวหลัก (จุด จุลภาค)
/// ก้อนบนล่างผูกกับตัวหลักที่ซ้อนในแนวนอนมากที่สุด ไม่ซ้อนเลยเป็นตัวหลักของตัวเอง (เครื่องหมายคำพูดก่อนคำ)
pub fn layout(blobs: Vec<Blob>) -> Layout {
    layout_skew(blobs, 0.0)
}

/// แบบเดียวกับ layout แต่ชดเชยตัวเอียงตอนผูกก้อนบนกับตัวหลัก · skew คือความเยื้องต่อความสูง ก้อนบนเยื้องไปขวาตามระยะจากเส้นฐาน
/// ตัวเอียงทำให้วรรณยุกต์ไปผูกกับพยัญชนะตัวถัดไป ก่อน อ่านเป็น กอ่น (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.9)
pub fn layout_skew(blobs: Vec<Blob>, skew: f32) -> Layout {
    let hmax = blobs.iter().map(Blob::h).max().unwrap_or(0);
    let main: Vec<bool> = blobs.iter().map(|b| b.h() * 100 >= hmax * 45).collect();
    let body_top = median(
        blobs
            .iter()
            .zip(&main)
            .filter(|x| *x.1)
            .map(|x| x.0.y0)
            .collect(),
    );
    let baseline = median(
        blobs
            .iter()
            .zip(&main)
            .filter(|x| *x.1)
            .map(|x| x.0.y1)
            .collect(),
    );
    let tol = 1.max((baseline - body_top) / 8);
    // ก้อนที่อยู่เหนือแถบหรือใต้แถบทั้งก้อนเป็นก้อนบนก้อนล่างไม่ว่าจะสูงเท่าไร · สระบนกับวรรณยุกต์ที่ติดกันสูงเกินเกณฑ์ตัวหลักได้
    // (เจอตอนเทส 16 พ.ย. 2569 ึ้ ิ้ ็ ถูกนับเป็นตัวหลัก อ่านไม่ออกและไปอยู่ผิดที่)
    let mut zones: Vec<Zone> = blobs
        .iter()
        .map(|b| {
            if b.y1 <= body_top + tol {
                Zone::Above
            } else if b.y0 >= baseline - tol {
                Zone::Below
            } else {
                Zone::Base
            }
        })
        .collect();
    // ตัวหลักที่ซ้อนในแนวตั้งและทับกันในแนวนอนเกินครึ่งของตัวที่แคบกว่า รวมเป็นกลุ่มเดียว (: ; ! ?)
    let base_idx: Vec<usize> = (0..blobs.len())
        .filter(|&i| zones[i] == Zone::Base)
        .collect();
    let xov = |a: &Blob, b: &Blob| (a.x1.min(b.x1) - a.x0.max(b.x0)).max(0);
    let mut groups: Vec<Group> = vec![];
    for &i in &base_idx {
        let b = &blobs[i];
        let into = groups.iter_mut().find(|g| {
            g.bases.iter().any(|&j| {
                let o = &blobs[j];
                let vgap = b.y0 >= o.y1 || o.y0 >= b.y1;
                vgap && xov(b, o) * 2 > b.w().min(o.w())
            })
        });
        match into {
            Some(g) => g.bases.push(i),
            None => groups.push(Group {
                bases: vec![i],
                ..Default::default()
            }),
        }
    }
    for i in 0..blobs.len() {
        if zones[i] == Zone::Base {
            continue;
        }
        let b = &blobs[i];
        let s = if zones[i] == Zone::Above {
            ((baseline - b.y1).max(0) as f32 * skew) as i32
        } else {
            0
        };
        let moved = Blob {
            x0: b.x0 - s,
            x1: b.x1 - s,
            y0: b.y0,
            y1: b.y1,
            bmp: Bmp::new(0, 0),
        };
        let best = groups
            .iter()
            .enumerate()
            .map(|(k, g)| {
                (
                    k,
                    g.bases
                        .iter()
                        .map(|&j| xov(&moved, &blobs[j]))
                        .max()
                        .unwrap_or(0),
                )
            })
            .max_by_key(|x| (x.1, std::cmp::Reverse(x.0)));
        match best {
            Some((k, ov)) if ov > 0 => {
                if zones[i] == Zone::Above {
                    groups[k].above.push(i)
                } else {
                    groups[k].below.push(i)
                }
            }
            _ => {
                zones[i] = Zone::Base;
                groups.push(Group {
                    bases: vec![i],
                    ..Default::default()
                });
            }
        }
    }
    for g in &mut groups {
        g.bases.sort_by_key(|&i| blobs[i].y0);
        g.below.sort_by_key(|&i| blobs[i].x0);
        // ก้อนบนเรียงจากล่างขึ้นบน สระบนก่อนวรรณยุกต์
        g.above.sort_by_key(|&i| std::cmp::Reverse(blobs[i].y1));
    }
    groups.sort_by_key(|g| g.bases.iter().map(|&i| blobs[i].cx()).min().unwrap_or(0));
    Layout {
        blobs,
        zones,
        groups,
        body_top,
        baseline,
    }
}
