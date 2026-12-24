//! เลือกเฟรมที่เห็นความต่างของการเข้ารหัสชัด มืด สว่าง เคลื่อนไหวเร็ว (แผน encode ชั้น 4.1 · รายงานข้อ 17.6.2 18.7.1)
//! ไม่ถอดทั้งเรื่อง ดูทีละไม่กี่เฟรมหลังเฟรมหลักหลายสิบจุดพร้อมกัน · เรื่องสั้นถอดทั้งเรื่อง เฟรมหลักมีไม่พอให้เลือก
//! 🔴 เฟรมที่อยู่ติดจุดตัดฉากไม่เอา ไฟล์สองไฟล์ตัดคนละเฟรมได้ เทียบแล้วเป็นคนละฉาก · เฟรมที่มองไม่เห็นข้างเคียงถือว่าอาจติดจุดตัด
use serde::{Deserialize, Serialize};

use super::film::Film;
use super::link::moved;
use super::small::{Part, Small, read};
use super::tool::{Miss, Tool, many};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Why {
    Dark,
    Bright,
    Fast,
    Like,
    Even,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Pick {
    pub at: f64,
    pub why: Why,
}

/// อยากได้อย่างละกี่เฟรม
#[derive(Clone, Copy, Debug)]
pub struct Want<'a> {
    pub dark: usize,
    pub bright: usize,
    pub fast: usize,
    /// เฟรมที่กดหัวใจ ได้ครบทุกเฟรม
    pub likes: &'a [f64],
}

/// สั้นไม่เกินนี้ถอดทั้งเรื่อง
const SHORT: f64 = 120.0;
/// ถี่กว่าระยะห่างขั้นต่ำของเฟรมที่เลือกนิดเดียว มากกว่านี้หนัง 4K ใช้เวลาเกินสิบวินาที
const SPOTS: usize = 42;
/// ดูต่อเนื่องกี่เฟรมต่อจุด เหลือสามเฟรมที่เห็นข้างเคียงครบ
const FRAMES: usize = 7;
/// ห่างจากจุดตัดฉากอย่างน้อยเท่านี้เฟรม
const CLEAR: usize = 2;
/// เฟรมที่เลือกห่างกันอย่างน้อยเท่านี้ของเรื่อง
const APART: f64 = 0.02;
/// จุดที่สว่างสุดไม่เกินนี้คือจอดำ ไม่นับจุดสว่างที่กินพื้นที่ไม่ถึงสองในร้อย
const BLACK: u8 = 24;
/// ภาพเปลี่ยนเฉลี่ยเกินนี้ต่อจุด และมากกว่าเฟรมข้างเคียงฝั่งที่นิ่งกว่าหลายเท่า คือตัดฉาก
const CUT: f64 = 6.0;
const CUT_TIMES: f64 = 4.0;

/// เฟรมหนึ่งที่เลือกได้
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Candidate {
    pub at: f64,
    /// ความสว่างเฉลี่ย 0 ถึง 255
    pub light: f64,
    pub motion: f64,
}

pub fn pick(tool: &Tool, film: &Film, want: &Want) -> Result<Vec<Pick>, Miss> {
    let found = look(tool, film)?;
    Ok(choose(&found, want, film.first(), film.duration()))
}

fn look(tool: &Tool, film: &Film) -> Result<Vec<Candidate>, Miss> {
    let whole = film.duration();
    if whole <= SHORT {
        let frames = read(tool, film, Part::Every(0.0, SHORT * 2.0), 0)?;
        return Ok(candidates(&frames));
    }
    let mut runs = many(SPOTS, |n| {
        let at = whole * (n as f64 + 0.5) / SPOTS as f64;
        read(tool, film, Part::Near(at, FRAMES), 2)
    })?;
    // เฟรมหลักห่างกันมาก หลายจุดได้ช่วงเดียวกัน
    let start = |run: &Vec<Small>| run.first().map_or(f64::INFINITY, |f| f.at);
    runs.sort_by(|a, b| start(a).total_cmp(&start(b)));
    runs.dedup_by(|a, b| (start(a) - start(b)).abs() < 0.001);
    // จุดละเฟรมเดียว เฟรมติดกันไม่ได้ให้ตัวเลือกเพิ่ม
    let liveliest = |run: &Vec<Small>| {
        let safe = candidates(run).into_iter();
        safe.max_by(|a, b| a.motion.total_cmp(&b.motion))
    };
    Ok(runs.iter().filter_map(liveliest).collect())
}

/// เฟรมในช่วงต่อเนื่องที่ไม่ดำ ไม่ใช่สีเดียว และไม่ติดจุดตัดฉาก
pub fn candidates(run: &[Small]) -> Vec<Candidate> {
    let steps: Vec<f64> = run.windows(2).map(|w| moved(&w[0], &w[1])).collect();
    // cuts[n] ตัดฉากระหว่างเฟรม n กับ n + 1 · ดูแค่ฝั่งที่นิ่งกว่า ฉากเร็วตัดไปฉากนิ่งมีฝั่งที่นิ่งฝั่งเดียว
    // เอาค่ามากสุดของสามเฟรมที่ติดกัน เฟรมก่อนจุดตัดมีจุดตัดอยู่ข้าง ๆ จึงไม่ถูกนับเป็นจุดตัดด้วย และอนิเมะที่ขยับทุกสามเฟรมไม่ถูกมองเป็นตัดฉากรัว
    let cut = |n: usize| {
        let sides = [n.saturating_sub(3)..n, n + 1..(n + 4).min(steps.len())];
        let known = sides.into_iter().filter(|side| !side.is_empty());
        let calm = known
            .map(|side| steps[side].iter().copied().fold(0.0, f64::max))
            .min_by(f64::total_cmp)
            .unwrap_or(0.0);
        steps[n] > CUT && steps[n] > calm * CUT_TIMES
    };
    let cuts: Vec<bool> = (0..steps.len()).map(cut).collect();
    let safe = |n: &usize| {
        let (from, to) = (n.checked_sub(CLEAR), n + CLEAR);
        from.is_some_and(|from| to <= cuts.len() && !cuts[from..to].contains(&true))
    };
    let frames = (0..run.len()).filter(safe);
    frames
        .filter_map(|n| {
            let frame = &run[n];
            let mut sorted = frame.light.clone();
            sorted.sort_unstable();
            let part = |of: usize| sorted.get(sorted.len() * of / 100).copied().unwrap_or(0);
            let (low, high) = (part(2), part(98));
            if high <= BLACK || high - low < 2 {
                return None;
            }
            let light = sorted.iter().map(|v| f64::from(*v)).sum::<f64>() / sorted.len() as f64;
            Some(Candidate {
                at: frame.at,
                light,
                motion: f64::midpoint(steps[n - 1], steps[n]),
            })
        })
        .collect()
}

/// first เวลาของเฟรมแรก whole ความยาวเรื่อง
pub fn choose(found: &[Candidate], want: &Want, first: f64, whole: f64) -> Vec<Pick> {
    let apart = whole * APART;
    let mut picks: Vec<Pick> = vec![];
    let likes = want.likes.iter().filter(|at| at.is_finite());
    picks.extend(likes.map(|at| Pick {
        at: *at,
        why: Why::Like,
    }));
    let free = |picks: &[Pick], at: f64| picks.iter().all(|p| (p.at - at).abs() >= apart);
    let take = |picks: &mut Vec<Pick>, why: Why, count: usize, by: &dyn Fn(&Candidate) -> f64| {
        // เฟรมที่มืดกว่าครึ่งหนึ่งของเรื่องเท่านั้นที่เรียกว่ามืดได้ เรื่องที่สว่างเท่ากันทั้งเรื่องไม่มีเฟรมมืด
        let middle = median(found.iter().map(by));
        let mut best: Vec<&Candidate> = found.iter().filter(|c| by(c) > middle).collect();
        best.sort_by(|a, b| by(b).total_cmp(&by(a)));
        let mut taken = 0;
        for c in best {
            if taken == count {
                break;
            }
            if free(picks, c.at) {
                picks.push(Pick { at: c.at, why });
                taken += 1;
            }
        }
        count - taken
    };
    let mut short = take(&mut picks, Why::Dark, want.dark, &|c| -c.light);
    short += take(&mut picks, Why::Bright, want.bright, &|c| c.light);
    short += take(&mut picks, Why::Fast, want.fast, &|c| c.motion);
    // หาแบบที่อยากได้ไม่ครบ เติมด้วยเฟรมที่กระจายทั่วเรื่อง
    let parts = (short * 4).max(1);
    let even = (0..parts).map(|n| {
        let at = first + (whole - first).max(0.0) * (n as f64 + 0.5) / parts as f64;
        let near = |c: &&Candidate| (c.at - at).abs();
        let known = found.iter().min_by(|a, b| near(a).total_cmp(&near(b)));
        known.map_or(at, |c| if near(&c) < apart { c.at } else { at })
    });
    for at in spread(&even.collect::<Vec<f64>>()) {
        if short == 0 {
            break;
        }
        if free(&picks, at) {
            picks.push(Pick { at, why: Why::Even });
            short -= 1;
        }
    }
    picks.sort_by(|a, b| a.at.total_cmp(&b.at));
    picks
}

/// เอาตัวที่ห่างกันก่อน เติมไม่ครบแล้วยังกระจายทั่วเรื่อง
fn spread(all: &[f64]) -> Vec<f64> {
    let of = |phase: usize| all.iter().skip(phase).step_by(4).copied();
    [2, 0, 3, 1].into_iter().flat_map(of).collect()
}

fn median(values: impl Iterator<Item = f64>) -> f64 {
    let mut all: Vec<f64> = values.collect();
    all.sort_by(f64::total_cmp);
    all.get(all.len() / 2).copied().unwrap_or(0.0)
}

#[cfg(test)]
#[path = "pick_tests.rs"]
mod tests;
