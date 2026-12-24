//! เลื่อนสองช่วงให้ทับกันแล้วดูว่าเลื่อนเท่าไหร่เหมือนที่สุด (แผน encode ชั้น 4.1) · ฟังก์ชันล้วน ไม่เรียกเครื่องมือ
//! 🔴 ฉากนิ่งเลื่อนเท่าไหร่ก็เหมือน เลื่อนไปหนึ่งเฟรมต้องมีแต่แย่ลง ไม่งั้นตอบว่าดูไม่ออก ห้ามเดา
//! ดูว่าแต่ละเฟรมแย่ลงหรือดีขึ้นเท่าไหร่ ไม่ดูแค่ค่าเฉลี่ย · ภาพที่ถูกบีบหรือตัดขอบมีความต่างคงที่ก้อนใหญ่กลบฉากที่ขยับช้า
//! และอนิเมะค้างภาพละสองสามเฟรม เลื่อนไปหนึ่งเฟรมแล้วส่วนใหญ่ยังเป็นภาพเดิม
//! ไฟล์เฟรมเรตคนละค่าเลื่อนได้หลายค่าที่ให้ภาพถูกทุกเฟรม คืนทั้งช่วงแล้วเลือกค่ากลมที่สุดในช่วงนั้น
use super::alike::Seen;

/// เหมือนกันเฉลี่ยน้อยกว่านี้คือคนละภาพ
pub const ALIKE: f64 = 0.85;
/// ที่แย่ลงต้องเป็นอย่างน้อยเท่านี้ของที่เปลี่ยนทั้งหมด ฉากนิ่งมีแต่ร่องรอยการบีบ แย่ลงกับดีขึ้นพอ ๆ กัน
const MOSTLY: f64 = 0.8;
/// แย่ลงเฉลี่ยน้อยกว่านี้มาจากการปัดเศษของภาพเล็ก
const NOISE: f64 = 0.000_02;
/// เทียบได้น้อยกว่านี้เฟรมบอกอะไรไม่ได้
const LEAST: usize = 10;
/// ความต่างที่ยังนับว่าเท่ากับค่าดีสุด เป็นส่วนของที่แย่ลงเมื่อเลื่อนหนึ่งเฟรม · ไม่กี่เฟรมจากเจ็ดสิบกว่าเฟรม
const SAME: f64 = 0.05;
/// เวลาใน MKV ปัดเป็นมิลลิวินาที
const ROUNDING: f64 = 0.001;
/// เฟรมเรตต่างกันน้อยกว่านี้จับคู่ทีละเฟรมได้ทั้งช่วง 23.976 กับ 24 ต่างกันแค่หนึ่งในพัน
const SAME_RATE: f64 = 0.002;

/// ช่วงหนึ่งของไฟล์หนึ่ง เรียงตามเวลา
pub struct Run<'a> {
    pub seen: &'a [Seen],
    /// หนึ่งเฟรมนานกี่วินาที
    pub beat: f64,
}

/// เลื่อนเท่าไหร่ถึงตรง เวลาใน needle = เวลาใน hay + shift
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fit {
    pub shift: f64,
    /// ทุกค่าในช่วงนี้ให้ภาพเดียวกัน
    pub from: f64,
    pub to: f64,
    /// ความเหมือนเฉลี่ย
    pub score: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Found {
    One(Fit),
    /// เหมือน แต่เลื่อนไปหนึ่งเฟรมก็ยังเหมือนเท่าเดิม
    Still,
    /// ไม่มีช่วงที่เหมือน ค่าคือความเหมือนที่ดีสุด
    Nothing(f64),
}

/// ความต่างของทุกเฟรมเมื่อเลื่อนเท่านี้ เฟรมที่ไม่มีคู่เป็น None
struct Laid(Vec<Option<f64>>);

impl Laid {
    /// None คือทับกันไม่พอ
    fn new(needle: &Run, hay: &Run, shift: f64) -> Option<Self> {
        let one = |(at, grid): &Seen| {
            let grid = grid.as_ref()?;
            let (_, other) = nearest(hay, at - shift)?;
            // ภาพหนึ่งสีเดียวอีกภาพไม่ใช่ คือคนละภาพ
            Some(other.as_ref().map_or(1.0, |other| 1.0 - grid.alike(other)))
        };
        let all: Vec<Option<f64>> = needle.seen.iter().map(one).collect();
        let asked = needle
            .seen
            .iter()
            .filter(|(_, grid)| grid.is_some())
            .count();
        let count = all.iter().flatten().count();
        (count >= LEAST && count * 10 >= asked * 6).then_some(Self(all))
    }

    fn mean(&self) -> f64 {
        let count = self.0.iter().flatten().count();
        self.0.iter().flatten().sum::<f64>() / count.max(1) as f64
    }

    /// อีกแบบมีแต่แย่กว่า
    fn beats(&self, other: &Self) -> bool {
        let (mut worse, mut better, mut count) = (0.0, 0.0, 0usize);
        for (own, other) in self.0.iter().zip(&other.0) {
            let (Some(own), Some(other)) = (own, other) else {
                continue;
            };
            count += 1;
            worse += (other - own).max(0.0);
            better += (own - other).max(0.0);
        }
        worse >= (worse + better) * MOSTLY && worse > NOISE * count as f64
    }
}

fn gap(needle: &Run, hay: &Run, shift: f64) -> Option<f64> {
    Some(Laid::new(needle, hay, shift)?.mean())
}

/// เฟรมที่ใกล้เวลานี้ที่สุด ห่างเกินหนึ่งเฟรมคือไม่มี
fn nearest<'a>(run: &Run<'a>, at: f64) -> Option<&'a Seen> {
    let after = run.seen.partition_point(|(t, _)| *t < at);
    let near = [after.checked_sub(1), Some(after)];
    let near = near.into_iter().flatten().filter_map(|i| run.seen.get(i));
    near.min_by(|a, b| (a.0 - at).abs().total_cmp(&(b.0 - at).abs()))
        .filter(|(t, _)| (t - at).abs() <= run.beat)
}

/// ลองทุกค่าในช่วง (ต่ำสุด สูงสุด)
pub fn align(needle: &Run, hay: &Run, (low, high): (f64, f64)) -> Found {
    let step = needle.beat.min(hay.beat) / 4.0;
    let long = needle.beat.max(hay.beat);
    let count = ((high - low) / step).ceil().max(0.0) as usize;
    let tried: Vec<(f64, f64)> = (0..=count)
        .map(|n| low + step * n as f64)
        .filter_map(|shift| Some((shift, gap(needle, hay, shift)?)))
        .collect();
    let Some(best) = tried.iter().copied().min_by(|a, b| a.1.total_cmp(&b.1)) else {
        return Found::Nothing(0.0);
    };
    if 1.0 - best.1 < ALIKE {
        return Found::Nothing((1.0 - best.1).max(0.0));
    }
    // คู่แข่งคือเลื่อนไปอีกหนึ่งเฟรมทั้งสองทาง กับค่าที่ดีสุดของที่ห่างออกไปซึ่งจับฉากที่วนซ้ำ
    let far = tried.iter().filter(|t| (t.0 - best.0).abs() >= long * 0.95);
    let far = far.min_by(|a, b| a.1.total_cmp(&b.1)).map(|t| t.0);
    let rivals = [Some(best.0 - long), Some(best.0 + long), far];
    let rivals: Vec<Laid> = rivals
        .into_iter()
        .flatten()
        .filter_map(|shift| Laid::new(needle, hay, shift))
        .collect();
    let own = Laid::new(needle, hay, best.0);
    if rivals.is_empty() || !own.is_some_and(|own| rivals.iter().all(|r| own.beats(r))) {
        return Found::Still;
    }
    let next = rivals.iter().map(Laid::mean).fold(f64::INFINITY, f64::min);
    Found::One(settle(needle, hay, best, next))
}

/// ขยายเป็นทั้งช่วงที่ให้ภาพเดียวกัน แล้วเลือกหนึ่งค่า
fn settle(needle: &Run, hay: &Run, best: (f64, f64), next: f64) -> Fit {
    let long = needle.beat.max(hay.beat);
    let limit = best.1 + (next - best.1) * SAME;
    let good = |shift: f64| gap(needle, hay, shift).is_some_and(|g| g <= limit);
    let edge = |way: f64| {
        let steps = (long / ROUNDING) as usize;
        let shift = |n: usize| best.0 + way * ROUNDING * n as f64;
        let reached = (1..=steps).take_while(|n| good(shift(*n))).last();
        shift(reached.unwrap_or(0))
    };
    let (from, to) = (edge(-1.0), edge(1.0));
    let same_rate = (needle.beat / hay.beat - 1.0).abs() < SAME_RATE;
    let shift = if same_rate {
        mean_shift(needle, hay, f64::midpoint(from, to))
    } else {
        roundest((from, to), needle.beat)
    };
    Fit {
        shift,
        from,
        to,
        score: 1.0 - best.1,
    }
}

/// เฟรมเรตเท่ากันทุกเฟรมมีคู่ เฉลี่ยทุกคู่แล้วการปัดเศษเวลาหักล้างกัน
fn mean_shift(needle: &Run, hay: &Run, shift: f64) -> f64 {
    let pairs = needle.seen.iter().filter_map(|(at, _)| {
        let (other, _) = nearest(hay, at - shift)?;
        Some(at - other)
    });
    let pairs: Vec<f64> = pairs.collect();
    let mean = pairs.iter().sum::<f64>() / pairs.len().max(1) as f64;
    if mean.abs() < ROUNDING { 0.0 } else { mean }
}

/// ค่ากลมที่สุดในช่วง ศูนย์ก่อน แล้วจำนวนเฟรมเต็ม แล้วกึ่งกลาง · หัวเรื่องที่ตัดออกเป็นจำนวนเฟรมเต็มเสมอ
pub fn roundest((from, to): (f64, f64), beat: f64) -> f64 {
    let inside = |v: f64| (from - ROUNDING..=to + ROUNDING).contains(&v);
    let middle = f64::midpoint(from, to);
    let whole = (middle / beat).round() * beat;
    [0.0, whole]
        .into_iter()
        .find(|v| inside(*v))
        .unwrap_or(middle)
}

/// เฟรมหลักของไฟล์หนึ่งตรงกับเฟรมไหนของอีกไฟล์ เดาคร่าว ๆ จากหน้าตาทีละภาพ · คืนระยะที่น่าลองเรียงจากน่าเชื่อสุด
pub fn leads(needle: &[Seen], keys: &[Seen], most: usize) -> Vec<f64> {
    /// ภาพเดียวไม่มีเฟรมข้าง ๆ ช่วยยืนยัน ต้องเหมือนกว่าตอนเทียบทั้งช่วง
    const SURE: f64 = 0.9;
    let best_of = |(at, key): &Seen| {
        let key = key.as_ref()?;
        let scored = needle.iter().filter_map(|(t, grid)| {
            let score = grid.as_ref()?.alike(key);
            (score >= SURE).then_some((score, t - at))
        });
        scored.max_by(|a, b| a.0.total_cmp(&b.0))
    };
    let mut found: Vec<(f64, f64)> = keys.iter().filter_map(best_of).collect();
    found.sort_by(|a, b| b.0.total_cmp(&a.0));
    let mut shifts: Vec<f64> = vec![];
    for (_, shift) in found {
        if shifts.iter().all(|s| (s - shift).abs() > 0.5) {
            shifts.push(shift);
        }
    }
    shifts.truncate(most);
    shifts
}

#[cfg(test)]
#[path = "align_tests.rs"]
mod tests;
