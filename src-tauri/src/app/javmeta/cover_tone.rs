//! สีประจำเรื่องจากปกหน้า ใช้ทำสันปลอมกับด้านที่รูปไม่มี (BUGS ข้อ 1382 · วิธีจาก ROADMAP ข้อ 76.3)
//! ปกแนวนี้สีที่เยอะที่สุดคือสีผิว ดึงสีเด่นตรง ๆ ได้สีผิวเกือบสามในสี่ของคลัง จึงตัดสีผิวกับสีหม่นออกก่อน แล้วค่อยจับกลุ่มสี
use image::RgbImage;

use crate::app::imgresize::{Q, rgb};

const SMALL: (u32, u32) = (72, 100);
const GROUPS: usize = 4;
const ROUNDS: usize = 10;

/// ความอิ่มสีกับความสว่าง 0 ถึง 1
fn sat_val([r, g, b]: [f32; 3]) -> (f32, f32) {
    let (hi, lo) = (r.max(g).max(b), r.min(g).min(b));
    (if hi > 0.0 { (hi - lo) / hi } else { 0.0 }, hi / 255.0)
}

/// สีผิวในปริภูมิ YCrCb
fn skin([r, g, b]: [f32; 3]) -> bool {
    let y = 0.299 * r + 0.587 * g + 0.114 * b;
    let (cr, cb) = ((r - y) * 0.713 + 128.0, (b - y) * 0.564 + 128.0);
    (133.0..=173.0).contains(&cr) && (77.0..=127.0).contains(&cb)
}

fn gap(a: [f32; 3], b: [f32; 3]) -> f32 {
    (a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)
}

/// กลุ่มที่ใกล้ที่สุดกับระยะห่าง
fn nearest(p: [f32; 3], seeds: &[[f32; 3]]) -> (usize, f32) {
    seeds
        .iter()
        .enumerate()
        .map(|(i, s)| (i, gap(p, *s)))
        .fold((0, f32::MAX), |a, b| if b.1 < a.1 { b } else { a })
}

/// จับกลุ่มสี คืนสีกลางกับจำนวนจุดของแต่ละกลุ่ม · เริ่มจากจุดที่ห่างกันที่สุด ผลจึงเท่าเดิมทุกครั้ง
fn groups(points: &[[f32; 3]]) -> Vec<([f32; 3], usize)> {
    let mut seeds: Vec<[f32; 3]> = points.first().copied().into_iter().collect();
    while !seeds.is_empty() && seeds.len() < GROUPS {
        let far = points
            .iter()
            .max_by(|a, b| nearest(**a, &seeds).1.total_cmp(&nearest(**b, &seeds).1));
        seeds.extend(far);
    }
    let mut out = Vec::new();
    for _ in 0..ROUNDS {
        let mut sum = vec![([0.0f32; 3], 0usize); seeds.len()];
        for p in points {
            if let Some((s, n)) = sum.get_mut(nearest(*p, &seeds).0) {
                s.iter_mut().zip(p).for_each(|(a, b)| *a += b);
                *n += 1;
            }
        }
        out = sum
            .iter()
            .zip(&seeds)
            .map(|((s, n), old)| match n {
                0 => (*old, 0),
                n => (s.map(|v| v / *n as f32), *n),
            })
            .collect();
        seeds = out.iter().map(|(c, _)| *c).collect();
    }
    out
}

/// สีเด่นของรูปเป็น #rrggbb · เหลือสีที่ใช้ได้ไม่ถึงสองในร้อย คืนว่าง ให้หน้าจอใช้สีของธีม
pub fn tone_of(img: &RgbImage) -> Option<String> {
    let small = rgb(img, SMALL.0, SMALL.1, Q::Smooth);
    let points: Vec<[f32; 3]> = small
        .pixels()
        .map(|p| p.0.map(f32::from))
        .filter(|p| {
            let (s, v) = sat_val(*p);
            s >= 0.18 && (0.15..=0.97).contains(&v) && !skin(*p)
        })
        .collect();
    if points.len() * 50 < small.pixels().len() {
        return None;
    }
    let score = |(c, n): &([f32; 3], usize)| *n as f32 * (sat_val(*c).0 + 0.2);
    let ([r, g, b], _) = groups(&points)
        .into_iter()
        .max_by(|a, b| score(a).total_cmp(&score(b)))?;
    Some(format!("#{:02x}{:02x}{:02x}", r as u8, g as u8, b as u8))
}

#[cfg(test)]
#[path = "cover_tone_tests.rs"]
mod tests;
