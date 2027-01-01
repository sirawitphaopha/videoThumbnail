//! หาช่วงเสียงที่สองตอนเหมือนกัน แล้วตัดสินว่าเป็นเพลงไหม (แผน encode ชั้น 6.1 · BUGS ข้อ 1185) คิดล้วน ไม่แตะไฟล์
//! ลายนิ้วมือหนึ่งตัวคือเสียงราวหนึ่งในแปดวินาที 32 บิต เสียงเดียวกันบีบคนละแบบต่างกันไม่กี่บิต
//! ① นับว่าเลื่อนไปเท่าไหร่แล้วตรงกันมากสุด ② ไล่ดูตามระยะนั้นว่าเหมือนกันต่อเนื่องยาวแค่ไหน
use std::collections::HashMap;

/// ลายนิ้วมือหนึ่งตัวห่างกันกี่วินาที Chromaprint คิดที่ 11,025 Hz ก้าวละ 4,096 หารสาม
pub const STEP: f64 = 4096.0 / 3.0 / 11025.0;
/// เพลงเปิดเพลงปิดของอนิเมะราว 90 วินาที สั้นกว่านี้เป็นโลโก้หรือภาพคั่นโฆษณา ยาวกว่านี้คือตอนรวมฉากเก่า
pub const SHORTEST: f64 = 60.0;
pub const LONGEST: f64 = 125.0;
/// ต่างกันไม่เกินกี่บิตถือว่าเสียงเดียวกัน เสียงคนละเรื่องต่างกันราว 16
const BITS: u32 = 6;
/// เสียงพูดหรือเสียงประกอบทับเพลงได้ไม่เกินเท่านี้ ยังถือว่าต่อเนื่อง วินาที
const HOLE: f64 = 3.0;
/// ระยะเลื่อนที่ลองไล่ดูจริง
const SHIFTS: usize = 6;
/// เริ่มไล่ดูเมื่อระยะเลื่อนนั้นตรงกันอย่างน้อยกี่ตัว
const HITS: u32 = 12;

/// ช่วงที่เหมือนกัน นับเป็นลำดับลายนิ้วมือ [เริ่ม, จบ)
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Same {
    pub a: [usize; 2],
    pub b: [usize; 2],
    /// หยุดเพราะไฟล์ของตอนใดตอนหนึ่งหมด ไม่ใช่เพราะเพลงหมด [ต้น, ท้าย]
    pub edge: [bool; 2],
}

impl Same {
    fn len(self) -> usize {
        self.a[1] - self.a[0]
    }
}

/// เสียงเงียบหรือเสียงเดียวค้างยาว ได้ลายนิ้วมือซ้ำ ๆ ไม่บอกว่าเป็นเพลงเดียวกัน
fn dull(print: &[u32]) -> Vec<bool> {
    (0..print.len())
        .map(|i| {
            let near = &print[i.saturating_sub(4)..(i + 5).min(print.len())];
            near.windows(2)
                .filter(|w| (w[0] ^ w[1]).count_ones() <= 1)
                .count()
                >= 5
        })
        .collect()
}

/// ช่วงเหมือนกันที่ยาวสุดซึ่งยาวพอจะเป็นเพลง
pub fn same_song(a: &[u32], b: &[u32]) -> Option<Same> {
    let (dull_a, dull_b) = (dull(a), dull(b));
    let mut places: HashMap<u32, Vec<usize>> = HashMap::new();
    for (i, v) in a.iter().enumerate().filter(|(i, _)| !dull_a[*i]) {
        places.entry(*v).or_default().push(i);
    }
    let mut votes: HashMap<i64, u32> = HashMap::new();
    for (j, v) in b.iter().enumerate().filter(|(j, _)| !dull_b[*j]) {
        // เสียงเดียวกันที่บีบคนละแบบมักต่างหนึ่งบิต
        let near = std::iter::once(*v).chain((0..32).map(|bit| v ^ (1 << bit)));
        for i in near.filter_map(|v| places.get(&v)).flatten() {
            *votes.entry(*i as i64 - j as i64).or_default() += 1;
        }
    }
    let mut votes: Vec<(i64, u32)> = votes.into_iter().filter(|(_, n)| *n >= HITS).collect();
    votes.sort_by_key(|(shift, n)| (std::cmp::Reverse(*n), *shift));
    let runs = votes.iter().take(SHIFTS).filter_map(|(shift, _)| {
        let from = (*shift).max(0);
        let start = [from, from - shift].map(|n| n as usize);
        longest(a, b, start, [&dull_a, &dull_b])
    });
    runs.max_by_key(|run| run.len())
        .filter(|run| (SHORTEST..=LONGEST).contains(&(run.len() as f64 * STEP)))
}

/// ปลายห่างจากสุดไฟล์ไม่เกินกี่ตัว ถือว่าไฟล์หมดก่อน
const EDGE: usize = 3;

/// ช่วงต่อเนื่องยาวสุดเมื่อวางสองตอนตามระยะเลื่อนนี้
fn longest(a: &[u32], b: &[u32], [i, j]: [usize; 2], dull: [&[bool]; 2]) -> Option<Same> {
    let hole = (HOLE / STEP) as usize;
    let (a, b) = (a.get(i..)?, b.get(j..)?);
    let mut best: Option<[usize; 2]> = None;
    // ช่วงที่กำลังไล่ เริ่ม จบที่ตรงกันตัวสุดท้าย และตรงกันกี่ตัว
    let mut now: Option<(usize, usize, usize)> = None;
    let close = |now: &mut Option<(usize, usize, usize)>, best: &mut Option<[usize; 2]>| {
        if let Some((from, to, hits)) = now.take() {
            // ตรงกันประปรายไม่ใช่เพลงเดียวกัน
            let solid = hits * 2 >= to - from;
            if solid && best.is_none_or(|[f, t]| to - from > t - f) {
                *best = Some([from, to]);
            }
        }
    };
    for (n, (x, y)) in a.iter().zip(b).enumerate() {
        let tells = !(dull[0][i + n] && dull[1][j + n]);
        if tells && (x ^ y).count_ones() <= BITS {
            now = Some(match now {
                Some((from, _, hits)) => (from, n + 1, hits + 1),
                None => (n, n + 1, 1),
            });
        } else if now.is_some_and(|(_, to, _)| n - to > hole) {
            close(&mut now, &mut best);
        }
    }
    close(&mut now, &mut best);
    best.map(|[from, to]| Same {
        a: [i + from, i + to],
        b: [j + from, j + to],
        edge: [from <= EDGE, to + EDGE >= a.len().min(b.len())],
    })
}

/// ช่วงเพลงของตอนหนึ่งจากที่เทียบกับตอนข้างเคียง วินาที
/// มีให้เทียบตั้งแต่สามตอน ต้องตรงกันอย่างน้อยสองตอน ฉากเก่าที่เอามาฉายซ้ำตอนเดียวจะไม่หลุดเข้ามา
/// asked ตั้งใจเทียบกี่ตอน รวมที่อ่านไม่ได้ · เดิมนับจากที่อ่านได้ เหลือตอนเดียวแล้วฉากเก่ากลายเป็นเพลง (BUGS ข้อ 1526)
pub fn agreed(found: &[Option<[f64; 2]>], asked: usize) -> Option<[f64; 2]> {
    const NEAR: f64 = 4.0;
    let need = if asked >= 3 { 2 } else { 1 };
    let spans: Vec<[f64; 2]> = found.iter().flatten().copied().collect();
    let friends = |s: &[f64; 2]| -> Vec<[f64; 2]> {
        let near = |o: &&[f64; 2]| (o[0] - s[0]).abs() <= NEAR && (o[1] - s[1]).abs() <= NEAR;
        spans.iter().filter(near).copied().collect()
    };
    let best = spans.iter().map(friends).max_by_key(Vec::len)?;
    if best.len() < need {
        return None;
    }
    let middle = |side: usize| {
        let mut all: Vec<f64> = best.iter().map(|s| s[side]).collect();
        all.sort_by(f64::total_cmp);
        all[all.len() / 2]
    };
    Some([middle(0), middle(1)])
}

#[cfg(test)]
#[path = "find_tests.rs"]
mod tests;
