//! ความเหมือนของสองภาพ ไม่ขึ้นกับขนาด ความสว่าง หรือคอนทราสต์ (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.4)
//! ภาพถูกย่อเป็นตาราง ลบความสว่างเฉลี่ย แล้วหารด้วยความต่าง คูณกันได้ 1 คือเหมือนกันทุกช่อง 0 คือไม่เกี่ยวกัน
//! ไฟล์คนละเจ้าสีต่างกันได้ทั้งเรื่อง เทียบค่าดิบแล้วภาพเดียวกันจะดูเป็นคนละภาพ
use super::small::{Small, WIDE};

const COLS: usize = 32;
const ROWS: usize = 18;
/// ความสว่างต่างกันทั้งภาพน้อยกว่านี้คือภาพสีเดียว ไม่มีอะไรให้เทียบ
const FLAT: f32 = 1.5;
/// แถวที่สว่างไม่เกินนี้ตลอดช่วงคือขอบดำ
const BAR: f64 = 6.0;

/// เวลากับภาพที่เทียบได้ · None คือภาพสีเดียว
pub type Seen = (f64, Option<Grid>);

#[derive(Clone, Debug, PartialEq)]
pub struct Grid(Vec<f32>);

impl Grid {
    /// 1 คือเหมือนกัน
    pub fn alike(&self, other: &Self) -> f64 {
        let sum: f32 = self.0.iter().zip(&other.0).map(|(a, b)| a * b).sum();
        f64::from(sum)
    }
}

/// ส่วนของภาพที่มีเนื้อหา แถวกับหลักแรกถึงก่อนตัวท้าย
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Area {
    top: usize,
    bottom: usize,
    left: usize,
    right: usize,
}

impl Area {
    pub fn whole(high: usize) -> Self {
        Self {
            top: 0,
            bottom: high,
            left: 0,
            right: WIDE,
        }
    }

    /// ตัดขอบดำที่ดำตลอดช่วง · ไฟล์หนึ่งตัดขอบดำอีกไฟล์ไม่ตัด ภาพเดียวกันจะได้ตรงกัน
    pub fn without_bars(frames: &[Small], high: usize) -> Self {
        let whole = Self::whole(high);
        // แถวละค่า เอาเฟรมที่แถวนั้นสว่างสุด ฉากมืดฉากเดียวจะได้ไม่ถูกมองเป็นขอบ
        let brightest =
            |line: &dyn Fn(&Small) -> f64| frames.iter().map(line).fold(0.0_f64, f64::max) > BAR;
        let row = |y: usize| brightest(&|f| mean(f.light.iter().skip(y * WIDE).take(WIDE)));
        let column = |x: usize| brightest(&|f| mean(f.light.iter().skip(x).step_by(WIDE)));
        let (Some(top), Some(last)) = ((0..high).find(|y| row(*y)), (0..high).rfind(|y| row(*y)))
        else {
            return whole;
        };
        let (Some(left), Some(end)) = (
            (0..WIDE).find(|x| column(*x)),
            (0..WIDE).rfind(|x| column(*x)),
        ) else {
            return whole;
        };
        let area = Self {
            top,
            bottom: last + 1,
            left,
            right: end + 1,
        };
        // เหลือไม่ถึงครึ่งคือฉากมืดที่มีไฟดวงเดียว ไม่ใช่ขอบดำ
        if (area.bottom - area.top) * 2 < high || (area.right - area.left) * 2 < WIDE {
            return whole;
        }
        area
    }
}

fn mean<'a>(values: impl Iterator<Item = &'a u8>) -> f64 {
    let (mut sum, mut count) = (0u64, 0u64);
    for v in values {
        sum += u64::from(*v);
        count += 1;
    }
    sum as f64 / count.max(1) as f64
}

/// ย่อส่วนที่มีเนื้อหาเป็นตาราง · ช่องหนึ่งคือค่าเฉลี่ยของจุดที่อยู่ในช่องนั้น จุดที่คร่อมสองช่องแบ่งตามส่วน
pub fn grid(light: &[u8], area: Area) -> Option<Grid> {
    let across = shares(area.left, area.right, COLS);
    let down = shares(area.top, area.bottom, ROWS);
    let mut cells = Vec::with_capacity(COLS * ROWS);
    for rows in &down {
        for cols in &across {
            let mut sum = 0.0;
            for (y, tall) in rows {
                for (x, wide) in cols {
                    sum += f32::from(*light.get(y * WIDE + x)?) * tall * wide;
                }
            }
            cells.push(sum);
        }
    }
    let count = cells.len() as f32;
    let middle = cells.iter().sum::<f32>() / count;
    for cell in &mut cells {
        *cell -= middle;
    }
    let spread = cells.iter().map(|c| c * c).sum::<f32>().sqrt();
    if spread / count.sqrt() < FLAT {
        return None;
    }
    for cell in &mut cells {
        *cell /= spread;
    }
    Some(Grid(cells))
}

/// แต่ละช่องกินจุดไหนบ้าง จุดละกี่ส่วน รวมได้หนึ่ง
fn shares(from: usize, to: usize, parts: usize) -> Vec<Vec<(usize, f32)>> {
    let each = (to - from) as f32 / parts as f32;
    let part = |n: usize| {
        let (start, end) = (each * n as f32, each * (n + 1) as f32);
        let dots = start as usize..(end.ceil() as usize).min(to - from);
        dots.map(|dot| {
            let covered = (end.min(dot as f32 + 1.0) - start.max(dot as f32)).max(0.0);
            (from + dot, covered / each)
        })
        .collect()
    };
    (0..parts).map(part).collect()
}

pub fn seen(frames: &[Small], area: Area) -> Vec<Seen> {
    let look = |f: &Small| (f.at, grid(&f.light, area));
    frames.iter().map(look).collect()
}

#[cfg(test)]
#[path = "alike_tests.rs"]
mod tests;
