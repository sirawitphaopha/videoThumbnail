//! ช่วงที่เอามาลอง ฉากละสองวินาที กระจายเท่ากันทั้งเรื่อง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
//! ไม่เลือกฉากยากแบบห้องลองค่า ที่นี่ต้องเป็นตัวแทนของทั้งเรื่อง คะแนนที่วัดได้จึงใกล้กับที่วัดทั้งไฟล์
//! 🔴 ขอบฉากตรงขอบเฟรมและไม่หลุดออกนอกช่วงที่ตัด เริ่มช่วงที่ 8.4 วินาทีแล้วปัดเป็นวินาทีเต็ม ฉากแรกจะไปอยู่ก่อนช่วง
use super::Span;
use crate::compare::score::Film;

/// ฉากละกี่วินาที
const LONG: f64 = 2.0;
const FEWEST: usize = 6;
const MOST: usize = 20;
/// หนึ่งฉากต่อกี่วินาทีของเรื่อง หนังสองชั่วโมงได้ครบยี่สิบฉาก
const EACH: f64 = 360.0;

/// สั้นเกินกว่าจะกระจายฉาก ลองทั้งช่วง
pub fn tries_all(film: &Film, cut: Option<[f64; 2]>) -> bool {
    let [from, to] = reach(film, cut);
    to - from < LONG * FEWEST as f64
}

/// ช่วงที่มีภาพของงานนี้
fn reach(film: &Film, cut: Option<[f64; 2]>) -> [f64; 2] {
    let [from, to] = cut.unwrap_or([0.0, f64::INFINITY]);
    [from.max(film.first()), to.min(film.duration())]
}

pub fn spread(film: &Film, cut: Option<[f64; 2]>) -> Vec<Span> {
    let [from, to] = reach(film, cut);
    let (first, beat) = (film.first(), film.beat());
    // เฟรมแรกกับเฟรมหลังสุดของช่วง · เวลาที่ปัดเศษมาแล้วต้องไม่เลื่อนไปอีกเฟรม
    let frame = |at: f64| (at - first) / beat;
    let start = (frame(from) - 0.01).ceil().max(0.0) as usize;
    let end = ((frame(to) + 0.01).floor() as usize).max(start + 1);
    let count = if tries_all(film, cut) {
        1
    } else {
        (((to - from) / EACH).round() as usize).clamp(FEWEST, MOST)
    };
    let all = end - start;
    let long = if count == 1 {
        all
    } else {
        ((LONG / beat).round() as usize).clamp(1, (all / count).max(1))
    };
    let time = |frame: usize| ((first + frame as f64 * beat) * 1e6).round() / 1e6;
    // กลางของแต่ละส่วนที่แบ่งเท่ากัน นับเป็นเฟรมจึงไม่ซ้อนกัน
    let scene = |n: usize| {
        let (part, next) = (start + all * n / count, start + all * (n + 1) / count);
        let at = part + (next - part).saturating_sub(long) / 2;
        Span {
            from: time(at),
            to: time(at + long),
        }
    };
    (0..count).map(scene).collect()
}

#[cfg(test)]
#[path = "scenes_tests.rs"]
mod tests;
