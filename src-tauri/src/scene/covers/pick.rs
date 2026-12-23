//! เลือกเฟรมหน้าปกของฉาก ดูเก้าจุดทั่วฉาก เอาภาพที่คมและไม่มืดไม่สว่างจัด (BUGS ข้อ 1112 · รายงานข้อ 14.16.5)
//! หน้าเฟรมไม่มีตัวให้คะแนนภาพ จึงวัดเองจากขอบในภาพกับความสว่าง ไม่ใช้โมเดล
use image::GrayImage;
use image::imageops::{FilterType, resize};

use crate::scene::saved::Span;
use crate::scene::shots::{Camera, HAIR, Miss, Shot, batches};

const POINTS: u32 = 9;
/// มืดหรือสว่างกว่านี้เริ่มเสียคะแนน จาก 0 ถึง 255
const DARK: f64 = 60.0;
const BRIGHT: f64 = 200.0;

/// ภาพที่เหมาะที่สุดของฉาก · คะแนนเท่ากันเอาภาพที่ใกล้กลางฉากกว่า
pub fn best(camera: &Camera, span: &Span) -> Result<Shot, Miss> {
    // ฉากสั้นมีเฟรมน้อยกว่าจำนวนจุด จุดท้ายจะได้เฟรมที่เลยฉากไปแล้ว
    let inside = |shot: &&Shot| shot.at >= span.from - HAIR && shot.at < span.to - HAIR;
    let middle = f64::midpoint(span.from, span.to);
    let mut best: Option<(f64, f64, Shot)> = None;
    let mut failed = None;
    for batch in batches(&points(span)) {
        let roll = match camera.take(&batch) {
            Ok(roll) => roll,
            // ไฟล์เสียแค่บางช่วง จุดอื่นของฉากยังใช้ได้
            Err(Miss::Broken(why)) => {
                failed = Some(why);
                continue;
            }
            Err(miss) => return Err(miss),
        };
        for shot in batch.iter().filter_map(|at| roll.at(*at)).filter(inside) {
            let Ok(picture) = image::load_from_memory(&shot.jpg) else {
                continue;
            };
            let (score, off) = (score(&picture.to_luma8()), (shot.at - middle).abs());
            let better =
                |(top, near, _): &(f64, f64, Shot)| score > *top || (score >= *top && off < *near);
            if best.as_ref().is_none_or(better) {
                best = Some((score, off, shot.clone()));
            }
        }
    }
    let why = || failed.unwrap_or_else(|| "ไม่มีเฟรมที่ถอดได้ในช่วงของฉาก".into());
    best.map(|(_, _, shot)| shot)
        .ok_or_else(|| Miss::Broken(why()))
}

/// ฉากสั้นดูทุกเฟรม ไม่ดูซ้ำเฟรมเดิม
fn points(span: &Span) -> Vec<f64> {
    let [first, last] = span.frames;
    let count = last.saturating_sub(first).saturating_add(1).min(POINTS);
    let step = (span.to - span.from) / f64::from(count);
    (0..count)
        .map(|n| span.from + step * f64::from(n))
        .collect()
}

/// ยิ่งมากยิ่งเหมาะ · ภาพสีเดียวทั้งภาพได้ 0
fn score(picture: &GrayImage) -> f64 {
    // ย่อครึ่งหนึ่งก่อน เกรนของหนังเก่าไม่นับเป็นความคม
    let (width, height) = (picture.width() / 2, picture.height() / 2);
    if width < 3 || height < 3 {
        return 0.0;
    }
    let small = resize(picture, width, height, FilterType::Triangle);
    let all = f64::from(width) * f64::from(height);
    let light = small.pixels().map(|p| f64::from(p.0[0])).sum::<f64>() / all;
    // จุดที่ยังเห็นรายละเอียด ไม่จมดำไม่ขาวโพลน
    let clear = small.pixels().filter(|p| (20..=240).contains(&p.0[0]));
    let clear = clear.count() as f64 / all;
    let exposure = (light / DARK)
        .min((255.0 - light) / (255.0 - BRIGHT))
        .clamp(0.0, 1.0);
    sharpness(&small) * exposure * clear
}

/// ความต่างของจุดที่ติดกันทั้งสองแนว
fn sharpness(picture: &GrayImage) -> f64 {
    let (width, height) = picture.dimensions();
    let at = |x: u32, y: u32| f64::from(picture.get_pixel(x, y).0[0]);
    let mut sum = 0.0;
    for y in 1..height {
        for x in 1..width {
            let (across, down) = (at(x, y) - at(x - 1, y), at(x, y) - at(x, y - 1));
            sum += across * across + down * down;
        }
    }
    (sum / (f64::from(width) * f64::from(height))).sqrt()
}

#[cfg(test)]
#[path = "pick_tests.rs"]
mod tests;
