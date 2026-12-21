//! เทสตัวย่อภาพ fast_image_resize เทียบกับ imageops เดิม (BUGS ข้อ 309 · ROADMAP 64.5.1 วัดเวลาก่อนกับหลังเปลี่ยน)

use super::*;
use std::time::Instant;

/// ภาพทดสอบไล่สีกับลายตาราง ขนาดแบบปกจากกล้องมือถือ
fn sample(w: u32, h: u32) -> RgbImage {
    RgbImage::from_fn(w, h, |x, y| {
        image::Rgb([
            (x * 255 / w) as u8,
            (y * 255 / h) as u8,
            if (x / 40 + y / 40) % 2 == 0 { 230 } else { 30 },
        ])
    })
}

/// ต่างกันเฉลี่ยต่อช่องสี 0 ถึง 255
fn mean_diff(a: &[u8], b: &[u8]) -> f64 {
    a.iter()
        .zip(b)
        .map(|(x, y)| (*x as i32 - *y as i32).unsigned_abs() as f64)
        .sum::<f64>()
        / a.len() as f64
}

#[test]
fn rgb_matches_imageops_and_reports_speed() {
    let src = sample(3000, 4500);
    for q in [Q::Sharp, Q::Smooth] {
        let t0 = Instant::now();
        let new = rgb(&src, 1000, 1500, q);
        let t_new = t0.elapsed();
        let t1 = Instant::now();
        let ref_ = imageops::resize(&src, 1000, 1500, old(q));
        let t_old = t1.elapsed();
        assert_eq!(new.dimensions(), (1000, 1500));
        let d = mean_diff(new.as_raw(), ref_.as_raw());
        // ผลต้องใกล้ของเดิม คลาดกันได้แค่ปัดเศษกับวิธีคิดขอบภาพ
        assert!(d < 2.0, "{q:?} ต่างจาก imageops เฉลี่ย {d:.2}");
        println!(
            "ย่อ 3000x4500 เป็น 1000x1500 {q:?} fast_image_resize {t_new:?} imageops {t_old:?} ต่างเฉลี่ย {d:.3}"
        );
    }
}

#[test]
fn rgba_keeps_transparent_edges_clean() {
    // ตัวหนังสือขาวบนพื้นโปร่งใส ตรงที่โปร่งใสเป็นสีดำ (แบบภาพซับ PGS) ย่อแล้วขอบต้องไม่มืดลง
    let src = RgbaImage::from_fn(400, 100, |x, _| {
        if (150..250).contains(&x) {
            image::Rgba([255, 255, 255, 255])
        } else {
            image::Rgba([0, 0, 0, 0])
        }
    });
    let out = rgba(&src, 200, 50, Q::Smooth);
    assert_eq!(out.dimensions(), (200, 50));
    // จุดขอบที่โปร่งแสงบางส่วน สีต้องยังขาว ไม่เทาเพราะปนสีดำของพื้นโปร่งใส
    let edge = out
        .pixels()
        .filter(|p| p[3] > 10 && p[3] < 245)
        .map(|p| p[0])
        .min();
    assert!(edge.is_none_or(|v| v > 240), "ขอบโปร่งแสงสีมืดลงเป็น {edge:?}");
}

#[test]
fn zero_size_never_panics() {
    let src = sample(10, 10);
    assert_eq!(rgb(&src, 0, 0, Q::Smooth).dimensions(), (1, 1));
}
