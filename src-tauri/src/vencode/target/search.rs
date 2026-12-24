//! เลือกว่าจะลองเลขคุณภาพไหนต่อ จนได้ไฟล์เล็กสุดที่คะแนนยังถึง (BUGS ข้อ 1160 · แผน encode ชั้น 4.3) · ตัวคิดล้วน ไม่รู้จัก ffmpeg
//! แบ่งครึ่งช่วงที่เหลือ แล้วเดาจากเส้นตรงระหว่างรอบที่ถึงกับรอบที่ไม่ถึง วิธีเดียวกับ ab-av1 (ที่มาอยู่ mod.rs)
//! 🔴 คิดเป็นขั้น ขั้น 0 คือชัดสุด ไม่คิดจากเลขตรง ๆ · Theora เลขมากคือชัดกว่า rav1e เริ่มที่ 1 ถึง 255
//! 🔴 คำตอบเป็นเลขที่ลองแล้วเสมอ ฉากสั้นทำให้คะแนนไม่เรียงตามเลขได้ เส้นตรงจึงใช้เลือกว่าจะลองอะไรต่อ ไม่ใช้ตอบ
use super::super::codecs::CrfRange;

/// ลองมากสุดกี่รอบ
pub const MOST: usize = 6;
/// เกินที่ตั้งไม่เกินเท่านี้พอแล้ว
const NEAR: f64 = 0.5;
/// ทุกรอบยังอยู่ข้างเดียวกัน ก้าวเผื่อให้ข้ามไปอีกข้าง · คะแนนใกล้ร้อยขึ้นช้าลงเรื่อย ๆ ต่อเส้นตรงออกไปเฉย ๆ จึงสั้นไปทุกครั้ง
const EAGER: f64 = 1.25;

/// เลขทุกค่าที่ตัวเข้ารหัสรับ เรียงจากชัดสุด
#[derive(Clone, Copy, Debug)]
struct Ladder {
    range: CrfRange,
    last: usize,
}

impl Ladder {
    fn new(range: CrfRange) -> Self {
        let last = ((range.max - range.min) / range.step).round() as usize;
        Self { range, last }
    }

    fn value(&self, rung: usize) -> f64 {
        let away = rung as f64 * self.range.step;
        let value = if self.range.higher_is_better {
            self.range.max - away
        } else {
            self.range.min + away
        };
        // คูณทศนิยมแล้วได้ 19.599999999999998
        (value * 1e4).round() / 1e4
    }

    fn rung(&self, value: f64) -> usize {
        let away = if self.range.higher_is_better {
            self.range.max - value
        } else {
            value - self.range.min
        };
        ((away / self.range.step).round().max(0.0) as usize).min(self.last)
    }
}

/// รอบที่ลองแล้ว
#[derive(Clone, Copy, Debug)]
struct Tried {
    rung: usize,
    got: f64,
}

pub struct Search {
    ladder: Ladder,
    target: f64,
    tried: Vec<Tried>,
}

impl Search {
    pub fn new(range: CrfRange, target: f64) -> Self {
        Self {
            ladder: Ladder::new(range),
            target,
            tried: vec![],
        }
    }

    pub fn learn(&mut self, value: f64, got: f64) {
        let rung = self.ladder.rung(value);
        self.tried.push(Tried { rung, got });
    }

    /// เลขที่ควรลองต่อ · None คือพอแล้ว
    pub fn ask(&self) -> Option<f64> {
        let Some(last) = self.tried.last() else {
            return Some(self.ladder.range.default);
        };
        // ที่ยังน่าลองอยู่ระหว่างขั้นไกลสุดที่ถึง กับขั้นใกล้สุดที่ไม่ถึง
        let reached = self.reached().map(|t| t.rung).max();
        let missed = self.missed().map(|t| t.rung).min();
        let low = reached.map_or(0, |rung| rung + 1);
        let end = missed.unwrap_or(self.ladder.last + 1);
        let close = (self.target..=self.target + NEAR).contains(&last.got);
        if close || low >= end || self.tried.len() >= MOST {
            return None;
        }
        // จะตอบว่าทำไม่ได้ต้องลองค่าที่ชัดสุดแล้วจริง เก็บรอบสุดท้ายไว้ให้
        let hopeless = reached.is_none() && self.tried.len() == MOST - 1;
        let rung = if hopeless {
            0
        } else {
            self.guess(low, end - 1)
        };
        Some(self.ladder.value(rung))
    }

    /// ขั้นใน low ถึง high ที่น่าจะได้คะแนนพอดีที่ตั้ง
    fn guess(&self, low: usize, high: usize) -> usize {
        let middle = low.midpoint(high);
        let near = self.reached().max_by_key(|t| t.rung);
        let far = self.missed().min_by_key(|t| t.rung);
        let (a, b, stride) = match (near, far, self.tried.as_slice()) {
            (Some(near), Some(far), _) => (near, far, 1.0),
            (_, _, [.., a, b]) => (a, b, EAGER),
            _ => return middle,
        };
        // คะแนนลดลงเท่าไหร่ต่อหนึ่งขั้น · ไม่ลดคือคะแนนไม่เรียงตามขั้น เส้นตรงบอกอะไรไม่ได้
        let fall = (a.got - b.got) / (b.rung as f64 - a.rung as f64);
        if fall.is_nan() || fall <= 0.0 {
            return middle;
        }
        let step = (b.got - self.target - NEAR / 2.0) / fall * stride;
        let line = (b.rung as f64 + step).round().max(0.0);
        (line as usize).clamp(low, high)
    }

    fn reached(&self) -> impl Iterator<Item = &Tried> {
        self.tried.iter().filter(|t| t.got >= self.target)
    }

    fn missed(&self) -> impl Iterator<Item = &Tried> {
        self.tried.iter().filter(|t| t.got < self.target)
    }

    /// รอบที่ตอบ นับจาก 0 ไฟล์เล็กสุดในบรรดาที่ถึง · ไม่มีรอบไหนถึงคือ None
    pub fn chosen(&self) -> Option<usize> {
        let reached = self.tried.iter().enumerate();
        let reached = reached.filter(|(_, t)| t.got >= self.target);
        reached.max_by_key(|(_, t)| t.rung).map(|(at, _)| at)
    }

    /// รอบที่คะแนนสูงสุด นับจาก 0
    pub fn best(&self) -> Option<usize> {
        let all = self.tried.iter().enumerate();
        all.max_by(|a, b| a.1.got.total_cmp(&b.1.got))
            .map(|(at, _)| at)
    }
}

#[cfg(test)]
#[path = "search_tests.rs"]
mod tests;
