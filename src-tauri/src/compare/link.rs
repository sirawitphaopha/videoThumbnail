//! หาว่าไฟล์นี้ห่างจากต้นฉบับกี่วินาที ดูจากหน้าตาภาพ (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.4 17.2)
//! ลองรอบเวลาเดิมก่อน ไม่เจอจึงขยายด้วยเฟรมหลักซึ่งถอดเร็วกว่าถอดทุกเฟรมหลายสิบเท่า แล้วยืนยันด้วยทุกเฟรมรอบจุดที่น่าใช่
//! 🔴 ต้องได้ระยะเดียวกันสามจุดในเรื่อง ฉากซ้ำหรือคนละฉบับตัดต่อจับผิดได้จากจุดเดียว ไม่ครบตอบว่าหาไม่เจอพร้อมเหตุผล
use serde::Serialize;

use super::Sure;
use super::align::{ALIKE, Fit, Found, Run, align, leads, roundest};
use super::alike::{Area, Seen, seen};
use super::film::Film;
use super::small::{Part, Small, high, read};
use super::tool::{Miss, Tool};

/// ดูทีละช่วงยาวเท่านี้
const LOOK: f64 = 3.0;
/// รอบแรกหาห่างจากเวลาเดิมไม่เกินเท่านี้ โลโก้กับหัวเรื่องที่ต่างกันส่วนใหญ่อยู่ในนี้
const NEAR: f64 = 4.0;
/// ช่วงที่ใช้หาด้วยเฟรมหลัก ต้องยาวกว่าระยะระหว่างเฟรมหลักของไฟล์ทั่วไป (x264 x265 ไม่เกิน 250 เฟรม)
const LONG: f64 = 12.0;
/// ขยายออกไปทีละขั้น
const RINGS: [f64; 2] = [90.0, 600.0];
/// อ่านเฟรมหลักทีละช่วงยาวเท่านี้ · ข้ามการถอดเฟรมอื่นได้แต่ยังต้องอ่านไฟล์ทั้งช่วง หนัง 60 GB บนฮาร์ดดิสก์ทั้งเรื่องในคำสั่งเดียวเกินเวลาที่ให้ทุกครั้ง (AUDIT encode ข้อ 48)
const PIECE: f64 = 300.0;
/// ลองระยะที่น่าใช่ต่อหนึ่งขั้น
const TRIES: usize = 4;
/// ยืนยันระยะที่รู้แล้ว เผื่อเท่านี้
const SPARE: f64 = 1.5;
const POINTS: usize = 3;
/// สั้นกว่าอีกไฟล์เกินเท่านี้คือตัดมาแค่ช่วงเดียว อยู่ตรงไหนของเรื่องก็ได้
const CLIP: f64 = 0.8;
/// จุดในเรื่องที่ลอง ต่อจากจุดที่ผู้ใช้ดูอยู่
const SPOTS: [f64; 7] = [0.3, 0.55, 0.8, 0.42, 0.67, 0.15, 0.92];

const APART: &str = "ลองหลายจุดในเรื่องแล้วห่างกันไม่เท่ากัน อาจเป็นคนละฉบับตัดต่อ";

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Match {
    pub offset: f64,
    /// ความเหมือน 0 ถึง 1
    pub score: f64,
    pub sure: Sure,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
}

impl Match {
    fn none(score: f64, why: String) -> Self {
        Self {
            offset: 0.0,
            score: rounded(score, 3),
            sure: Sure::None,
            why: Some(why),
        }
    }
}

fn rounded(value: f64, digits: i32) -> f64 {
    let ten = 10_f64.powi(digits);
    (value * ten).round() / ten
}

/// หา needle ใน hay · เวลาใน needle = เวลาใน hay + shift
struct Hunt<'a> {
    tool: &'a Tool<'a>,
    needle: &'a Film,
    hay: &'a Film,
}

/// at คือเวลาในต้นฉบับที่ผู้ใช้ดูอยู่
pub fn find(tool: &Tool, base: &Film, other: &Film, at: f64) -> Result<Match, Miss> {
    let (long, short) = (base.duration(), other.duration());
    // ตัวที่สั้นกว่าอยู่ในตัวที่ยาวกว่าทั้งตัว กลับกันไม่จริง
    let turned = short < long * CLIP;
    let hunt = Hunt {
        tool,
        needle: if turned { other } else { base },
        hay: if turned { base } else { other },
    };
    let mut agreed: Vec<Fit> = vec![];
    let (mut best, mut lost) = (0.0_f64, 0);
    for from in spots(hunt.needle, (!turned).then_some(at)) {
        let found = match agreed.first() {
            None => hunt.search(from)?,
            Some(first) => hunt.check(from, first.shift)?,
        };
        match found {
            Found::One(fit) => {
                if !agreed.iter().all(|f| hunt.same(f.shift, fit.shift)) {
                    return Ok(Match::none(fit.score, hunt.why(APART.into())));
                }
                agreed.push(fit);
                if agreed.len() == POINTS {
                    return Ok(hunt.settle(&agreed, turned));
                }
            }
            Found::Still => {}
            Found::Nothing(score) => {
                best = best.max(score);
                lost += 1;
                if lost == 2 {
                    break;
                }
            }
        }
    }
    let why = match (agreed.len(), lost) {
        (0, 0) => "ภาพในช่วงที่ลองนิ่งเกินไป บอกไม่ได้ว่าเฟรมไหนตรงกัน ไปที่ฉากที่มีการเคลื่อนไหวแล้วหาอีกครั้ง".into(),
        (0, _) => "หาภาพที่เหมือนกันไม่เจอ อาจเป็นคนละเรื่อง หรือเริ่มห่างกันเกินสิบนาที".into(),
        (_, 2..) => APART.into(),
        (n, _) => format!("เจอจุดที่ตรงกันแค่ {n} จาก {POINTS} จุดในเรื่อง ยังยืนยันไม่ได้ว่าตรงกันทั้งเรื่อง"),
    };
    let best = agreed.iter().map(|f| f.score).fold(best, f64::max);
    Ok(Match::none(best, hunt.why(why)))
}

/// ช่วงที่ลอง ยาวเท่าไหร่ขึ้นกับความยาวไฟล์ คลิปสั้นแบ่งเป็นช่วงสั้น
fn span(film: &Film) -> f64 {
    let whole = film.duration();
    if whole > 0.0 {
        LOOK.min(whole / 4.0)
    } else {
        LOOK
    }
}

fn spots(film: &Film, at: Option<f64>) -> Vec<f64> {
    let (first, span) = (film.first(), span(film));
    let end = (film.duration() - span).max(first);
    let across = SPOTS.iter().map(|part| film.duration() * part);
    let asked: Vec<f64> = at
        .into_iter()
        .chain(across)
        .map(|from| from.clamp(first, end))
        .collect();
    let mut spots: Vec<f64> = vec![];
    // คลิปสั้นมีจุดที่ไม่ซ้อนกันเลยพอดีสามจุด จุดหนึ่งนิ่งก็ไม่ครบแล้ว จึงต่อท้ายด้วยจุดที่ซ้อนกันครึ่งหนึ่ง
    for least in [span * 0.95, span * 0.45] {
        for from in &asked {
            if spots.iter().all(|s| (s - from).abs() >= least) {
                spots.push(*from);
            }
        }
    }
    spots
}

impl Hunt<'_> {
    /// สองจุดนี้ห่างเท่ากันไหม
    fn same(&self, a: f64, b: f64) -> bool {
        (a - b).abs() <= self.needle.beat().min(self.hay.beat()) / 2.0
    }

    /// อ่านสองไฟล์พร้อมกัน
    fn both(&self, needle: Part, hay: Part) -> Result<(Vec<Small>, Vec<Small>), Miss> {
        std::thread::scope(|s| {
            let needle = s.spawn(|| read(self.tool, self.needle, needle, 0));
            let hay = read(self.tool, self.hay, hay, 0);
            let needle = needle.join().map_err(|_| "ถอดภาพไม่ได้")?;
            Ok((needle?, hay?))
        })
    }

    /// ยังไม่รู้ระยะเลย
    fn search(&self, from: f64) -> Result<Found, Miss> {
        let span = span(self.needle);
        let near = Part::Every((from - NEAR).max(0.0), span + NEAR * 2.0);
        let (needle, hay) = self.both(Part::Every(from, span), near)?;
        let found = self.fit(&needle, &hay, (-NEAR, NEAR));
        let Found::Nothing(mut best) = found else {
            return Ok(found);
        };
        let needle = read(self.tool, self.needle, Part::Every(from, LONG), 0)?;
        let lively = lively(&needle, span);
        let mut still = false;
        let whole = self.hay.duration();
        let clip = self.needle.duration() < whole * CLIP;
        let rings = if clip { vec![whole] } else { RINGS.to_vec() };
        for ring in rings {
            let start = (from - ring).max(0.0);
            let end = (from + LONG + ring).min(whole.max(from + LONG));
            let keys = self.keys([start, end], PIECE)?;
            for shift in self.leads(&needle, &keys) {
                match self.confirm(&needle, lively, shift)? {
                    Found::One(fit) => return Ok(Found::One(fit)),
                    Found::Still => still = true,
                    Found::Nothing(score) => best = best.max(score),
                }
            }
            if start <= 0.0 && end >= whole {
                break;
            }
        }
        Ok(if still {
            Found::Still
        } else {
            Found::Nothing(best)
        })
    }

    /// เฟรมหลักทั้งช่วงของไฟล์ที่ค้น · สั่งหยุดแล้วเลิกระหว่างช่วงย่อยได้ เพดานเวลาเป็นของแต่ละช่วงย่อย
    fn keys(&self, [from, to]: [f64; 2], piece: f64) -> Result<Vec<Small>, Miss> {
        let mut all: Vec<Small> = vec![];
        let mut at = from;
        while at < to {
            let long = piece.min(to - at);
            let part = read(self.tool, self.hay, Part::Keys(at, long), 0)?;
            // เฟรมที่ตกรอยต่อพอดีได้มาจากทั้งสองช่วง
            let last = all.last().map_or(f64::NEG_INFINITY, |f| f.at);
            all.extend(part.into_iter().filter(|f| f.at > last + 1e-4));
            at += long;
        }
        Ok(all)
    }

    /// เฟรมหลักเฟรมเดียวบอกได้แค่คร่าว ๆ ดูทุกเฟรมรอบนั้นอีกครั้ง
    fn confirm(&self, needle: &[Small], lively: f64, shift: f64) -> Result<Found, Miss> {
        let span = span(self.needle);
        let part: Vec<Small> = needle
            .iter()
            .filter(|f| (lively..lively + span).contains(&f.at))
            .cloned()
            .collect();
        let hay = Part::Every((lively - shift - 1.0).max(0.0), span + 2.0);
        let hay = read(self.tool, self.hay, hay, 0)?;
        Ok(self.fit(&part, &hay, (shift - 1.0, shift + 1.0)))
    }

    /// รู้ระยะจากจุดก่อนแล้ว ดูว่าจุดนี้ตรงกันที่ระยะเดียวกันไหม
    fn check(&self, from: f64, shift: f64) -> Result<Found, Miss> {
        let span = span(self.needle);
        let start = from - shift - SPARE;
        // จุดนี้ไม่มีในอีกไฟล์ เช่นหัวเรื่องที่ถูกตัดออก
        if start + SPARE + span / 2.0 < 0.0 || start + SPARE > self.hay.duration() - span / 2.0 {
            return Ok(Found::Still);
        }
        let hay = Part::Every(start.max(0.0), span + SPARE * 2.0);
        let (needle, hay) = self.both(Part::Every(from, span), hay)?;
        Ok(self.fit(&needle, &hay, (shift - SPARE, shift + SPARE)))
    }

    /// ลองทั้งภาพเต็มกับภาพที่ตัดขอบดำแล้ว เอาแบบที่เหมือนกว่า
    fn fit(&self, needle: &[Small], hay: &[Small], range: (f64, f64)) -> Found {
        let mut best = Found::Nothing(0.0);
        for (needle, hay) in self.views(needle, hay) {
            let run = |seen, film: &Film| Run {
                seen,
                beat: film.beat(),
            };
            let found = align(&run(&needle, self.needle), &run(&hay, self.hay), range);
            if worth(found) > worth(best) {
                best = found;
            }
        }
        best
    }

    fn leads(&self, needle: &[Small], keys: &[Small]) -> Vec<f64> {
        let views = self.views(needle, keys).into_iter();
        let mut all: Vec<f64> = vec![];
        for shift in views.flat_map(|(needle, keys)| leads(&needle, &keys, TRIES)) {
            if all.iter().all(|s| (s - shift).abs() > 0.5) {
                all.push(shift);
            }
        }
        all
    }

    fn views(&self, needle: &[Small], hay: &[Small]) -> Vec<(Vec<Seen>, Vec<Seen>)> {
        let high = [self.needle, self.hay].map(high);
        let whole = high.map(Area::whole);
        let inner = [
            Area::without_bars(needle, high[0]),
            Area::without_bars(hay, high[1]),
        ];
        let mut areas = vec![whole];
        if inner != whole {
            areas.push(inner);
        }
        let view = |[a, b]: [Area; 2]| (seen(needle, a), seen(hay, b));
        areas.into_iter().map(view).collect()
    }

    fn settle(&self, agreed: &[Fit], turned: bool) -> Match {
        let mut shifts: Vec<f64> = agreed.iter().map(|f| f.shift).collect();
        shifts.sort_by(f64::total_cmp);
        let middle = shifts[shifts.len() / 2];
        // เฟรมเรตคนละค่า แต่ละจุดรู้แค่ช่วง ช่วงที่ถูกทุกจุดแคบกว่า
        let from = agreed
            .iter()
            .map(|f| f.from)
            .fold(f64::NEG_INFINITY, f64::max);
        let to = agreed.iter().map(|f| f.to).fold(f64::INFINITY, f64::min);
        let same_rate = (self.needle.beat() / self.hay.beat() - 1.0).abs() < 0.002;
        let shift = if same_rate || from > to {
            middle
        } else {
            roundest((from, to), self.needle.beat())
        };
        let score = agreed.iter().map(|f| f.score).sum::<f64>() / agreed.len() as f64;
        Match {
            offset: rounded(if turned { -shift } else { shift }, 6) + 0.0,
            score: rounded(score, 3),
            sure: Sure::Matched,
            why: None,
        }
    }

    /// หาไม่เจอเพราะอะไร · เล่นคนละความเร็วเป็นเหตุที่แน่กว่าสิ่งที่เห็นจากภาพ เพราะดูจากเฟรมเรตกับความยาว
    /// PAL เร่งจาก 23.976 เป็น 25 ไฟล์สั้นลงตามสัดส่วนเฟรมเรตพอดี
    fn why(&self, seen: String) -> String {
        let (a, b) = (self.needle, self.hay);
        let (rate, long) = (a.fps() / b.fps(), b.duration() / a.duration().max(1.0));
        let faster = (rate - 1.0).abs();
        if !(0.0005..0.07).contains(&faster) || (rate - long).abs() > faster / 4.0 {
            return seen;
        }
        let fps = |film: &Film| {
            let text = format!("{:.3}", film.fps());
            text.trim_end_matches(".000").to_string()
        };
        format!(
            "สองไฟล์เล่นคนละความเร็ว {} กับ {} เฟรมต่อวินาที ภาพค่อย ๆ ห่างกันทั้งเรื่อง ใช้ระยะเดียวไม่ได้",
            fps(a),
            fps(b)
        )
    }
}

/// เรียงผลจากใช้ได้สุด · ดูไม่ออกดีกว่าไม่เหมือน เพราะแปลว่าภาพตรงกันแล้วแต่นิ่ง
fn worth(found: Found) -> f64 {
    match found {
        Found::One(fit) => 2.0 + fit.score,
        Found::Still => 1.0 + ALIKE,
        Found::Nothing(score) => score,
    }
}

/// ช่วงย่อยที่ภาพเปลี่ยนมากสุด บอกระยะได้แม่นกว่าช่วงนิ่ง
fn lively(frames: &[Small], span: f64) -> f64 {
    let steps: Vec<(f64, f64)> = frames
        .windows(2)
        .map(|w| (w[1].at, moved(&w[0], &w[1])))
        .collect();
    let end = frames.last().map_or(0.0, |f| f.at);
    let sum = |from: f64| {
        let inside = steps.iter().filter(|s| (from..from + span).contains(&s.0));
        // ตัดฉากครั้งเดียวต้องไม่กลบช่วงที่เคลื่อนไหวต่อเนื่อง
        inside.map(|s| s.1.min(20.0)).sum::<f64>()
    };
    let starts = frames.iter().map(|f| f.at).filter(|at| at + span <= end);
    let scored = starts.map(|at| (sum(at), at));
    scored
        .max_by(|a, b| a.0.total_cmp(&b.0))
        .map_or_else(|| frames.first().map_or(0.0, |f| f.at), |s| s.1)
}

/// ความสว่างที่เปลี่ยนเฉลี่ยต่อจุด 0 ถึง 255
pub fn moved(a: &Small, b: &Small) -> f64 {
    let sum: u64 = a
        .light
        .iter()
        .zip(&b.light)
        .map(|(a, b)| u64::from(a.abs_diff(*b)))
        .sum();
    sum as f64 / a.light.len().max(1) as f64
}

#[cfg(test)]
#[path = "link_tests.rs"]
mod tests;
