//! เลือกสามฉากที่เห็นข้อเสียของการเข้ารหัสง่ายสุด มืด เคลื่อนไหวเร็ว ไล่สีเรียบ ฉากละสี่วินาที (แผน encode ชั้น 4.2 · รายงานข้อ 7.7.2)
//! มืดเสียรายละเอียดก่อน เร็วแตกเป็นบล็อก ไล่สีขึ้นเป็นขั้น · ดูภาพเล็กหลายสิบจุดทั่วเรื่อง ไม่ถอดทั้งเรื่อง แล้วดูจุดที่เข้าตาครบสี่วินาทีก่อนตัดสิน
//! 🔴 ขอบฉากตรงขอบเฟรมทั้งหัวและท้าย ไม่งั้นไฟล์ลองได้เฟรมไม่เท่ากับที่เทียบ
use super::{LabScene, SceneWhy};
use crate::compare::score::{Film, Miss, Part, Small, Tool, many, moved, small_frames};

/// ฉากละกี่วินาที
const LONG: f64 = 4.0;
/// สั้นไม่เกินนี้ถอดทั้งเรื่องแล้วแบ่งเป็นท่อนละสี่วินาที
const SHORT: f64 = 120.0;
const SPOTS: usize = 36;
/// จุดห่างกันอย่างน้อยเท่านี้ ฉากที่ได้จะไม่ซ้อนกัน
const APART: f64 = LONG * 2.0;
/// ดูต่อเนื่องกี่เฟรมต่อจุด
const FRAMES: usize = 7;
/// ดูครบสี่วินาทีกี่จุดต่อหนึ่งแบบ
const FINALISTS: usize = 3;
/// หัวเรื่องเป็นโลโก้ ท้ายเรื่องเป็นรายชื่อ
const HEAD: f64 = 0.03;
const TAIL: f64 = 0.93;
/// จุดที่สว่างสุดไม่เกินนี้คือจอดำ
const BLACK: u8 = 30;

/// มืดกว่านี้ถึงเรียกว่าฉากมืดได้ ความสว่างเฉลี่ย 0 ถึง 255
const DARK: f64 = 64.0;
/// ภาพเปลี่ยนต่อเฟรมเฉลี่ยต่อจุด
const FAST: f64 = 2.0;
/// ส่วนของภาพที่เป็นสีไล่เรียบ
const FLAT: f64 = 0.08;

const ORDER: [SceneWhy; 3] = [SceneWhy::Dark, SceneWhy::Fast, SceneWhy::Flat];

/// หน้าตาของช่วงหนึ่ง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Mood {
    /// เริ่มตรงไหน
    pub at: f64,
    pub light: f64,
    /// ค่ากลาง จุดตัดฉากจุดเดียวไม่ทำให้ฉากนิ่งดูเร็ว
    pub motion: f64,
    pub ramp: f64,
}

/// cut คือช่วงที่ตัดไว้ ฉากนอกช่วงไม่อยู่ในไฟล์ใหม่ ลองไปก็ไม่ได้ใช้ (AUDIT encode ข้อ 50)
pub fn pick(tool: &Tool, film: &Film, cut: Option<[f64; 2]>) -> Result<Vec<LabScene>, Miss> {
    let reach = film.reach(cut);
    let moods = if reach[1] - reach[0] <= SHORT {
        tiles(tool, film, reach)?
    } else {
        // คนที่ตัดช่วงเองเอาหัวกับท้ายเรื่องออกไปแล้ว
        let middle = if cut.is_some() {
            reach
        } else {
            [HEAD, TAIL].map(|part| film.duration() * part)
        };
        finalists(tool, film, &glance(tool, film, middle)?)?
    };
    let scenes = choose(&moods, film, reach);
    if scenes.is_empty() {
        return Err("หาฉากที่จะลองไม่ได้ ถอดภาพไม่ได้หรือเป็นจอดำทั้งเรื่อง เลือกฉากที่จำไว้แทน".into());
    }
    Ok(scenes)
}

/// ท่อนละสี่วินาทีของเรื่องสั้น · สั้นกว่าหนึ่งท่อนได้ท่อนเดียว
fn tiles(tool: &Tool, film: &Film, [from, to]: [f64; 2]) -> Result<Vec<Mood>, Miss> {
    let frames = small_frames(tool, film, Part::Every(from, to - from), 0)?;
    let each = (LONG * film.fps()).round().max(1.0) as usize;
    let mut moods: Vec<Mood> = vec![];
    for part in frames.chunks(each) {
        // ท่อนท้ายที่ไม่ครบไม่เอา นอกจากทั้งเรื่องมีแค่นั้น
        if part.len() == each || moods.is_empty() {
            moods.extend(mood(part));
        }
    }
    Ok(moods)
}

/// ดูไม่กี่เฟรมหลายสิบจุดทั่วช่วง
fn glance(tool: &Tool, film: &Film, [from, to]: [f64; 2]) -> Result<Vec<Mood>, Miss> {
    let long = to - from;
    let spots = SPOTS.min((long / APART) as usize).max(1);
    let looks = many(spots, |n| {
        let at = from + long * (n as f64 + 0.5) / spots as f64;
        let frames = small_frames(tool, film, Part::Near(at, FRAMES), 2)?;
        // เฟรมหลักห่างกันมาก หลายจุดได้ช่วงเดียวกัน เอาเวลาที่ตั้งใจดูเป็นหลัก
        Ok(mood(&frames).map(|m| Mood { at, ..m }))
    })?;
    Ok(looks.into_iter().flatten().collect())
}

/// ดูตัวเต็งของแต่ละแบบครบสี่วินาที · ไม่กี่เฟรมบอกไม่ได้ว่าหลังจากนั้นตัดไปฉากอื่นไหม
fn finalists(tool: &Tool, film: &Film, moods: &[Mood]) -> Result<Vec<Mood>, Miss> {
    let mut picked: Vec<f64> = vec![];
    for why in ORDER {
        for mood in ranked(moods, why).into_iter().take(FINALISTS) {
            if !picked.contains(&mood.at) {
                picked.push(mood.at);
            }
        }
    }
    let looks = many(picked.len(), |n| {
        let at = picked[n];
        let frames = small_frames(tool, film, Part::Every(at, LONG), 2)?;
        Ok(mood(&frames).map(|m| Mood { at, ..m }))
    })?;
    Ok(looks.into_iter().flatten().collect())
}

/// เรียงจากที่เป็นแบบนั้นที่สุด
fn ranked(moods: &[Mood], why: SceneWhy) -> Vec<Mood> {
    let mut all = moods.to_vec();
    all.sort_by(|a, b| match why {
        SceneWhy::Dark => a.light.total_cmp(&b.light),
        SceneWhy::Fast => b.motion.total_cmp(&a.motion),
        _ => b.ramp.total_cmp(&a.ramp),
    });
    all
}

/// ช่วงหนึ่งเป็นได้แบบเดียว · เรื่องสั้นได้ไม่ครบสามฉาก
fn choose(moods: &[Mood], film: &Film, reach: [f64; 2]) -> Vec<LabScene> {
    let mut left = moods.to_vec();
    let mut scenes = vec![];
    for why in ORDER {
        let Some(best) = ranked(&left, why).into_iter().next() else {
            break;
        };
        left.retain(|m| m.at != best.at);
        let [from, to] = edges(best.at, film, reach);
        scenes.push(LabScene {
            why,
            from,
            to,
            name: String::new(),
            note: note(why, &best).into(),
        });
    }
    scenes
}

/// ไม่มีฉากแบบนั้นจริงต้องบอก คะแนนที่ได้ไม่ได้มาจากฉากยาก
fn note(why: SceneWhy, mood: &Mood) -> &'static str {
    match why {
        SceneWhy::Dark if mood.light > DARK => "เรื่องนี้ไม่มีฉากมืด ใช้ช่วงที่มืดสุดแทน",
        SceneWhy::Fast if mood.motion < FAST => "เรื่องนี้ไม่มีฉากเคลื่อนไหวเร็ว ใช้ช่วงที่ขยับมากสุดแทน",
        SceneWhy::Flat if mood.ramp < FLAT => "เรื่องนี้ไม่มีฉากไล่สีเรียบ ใช้ช่วงที่เรียบสุดแทน",
        _ => "",
    }
}

/// ขอบเฟรมที่ใกล้สุด ยาวสี่วินาทีเป็นจำนวนเฟรมเต็ม ไม่ออกนอกช่วง
fn edges(at: f64, film: &Film, [from, to]: [f64; 2]) -> [f64; 2] {
    let (first, beat) = (film.first(), film.beat());
    let frame = |at: f64| (at - first) / beat;
    // เวลาที่ปัดเศษมาแล้วต้องไม่เลื่อนไปอีกเฟรม
    let least = (frame(from) - 0.01).ceil().max(0.0);
    let most = (frame(to) + 0.01).floor().max(least + 1.0);
    let count = (LONG / beat).round().clamp(1.0, most - least);
    let start = frame(at).round().clamp(least, most - count);
    let round = |v: f64| (v * 1e6).round() / 1e6;
    [
        round(first + start * beat),
        round(first + (start + count) * beat),
    ]
}

/// None คือจอดำหรือไม่มีภาพ
fn mood(frames: &[Small]) -> Option<Mood> {
    let first = frames.first()?;
    let seen: Vec<&Small> = frames.iter().filter(|f| !black(f)).collect();
    if seen.len() * 4 < frames.len() * 3 {
        return None;
    }
    let mean =
        |of: &dyn Fn(&Small) -> f64| seen.iter().map(|f| of(f)).sum::<f64>() / seen.len() as f64;
    let mut steps: Vec<f64> = frames.windows(2).map(|w| moved(&w[0], &w[1])).collect();
    steps.sort_by(f64::total_cmp);
    let brightness = |f: &Small| {
        f.light.iter().map(|v| f64::from(*v)).sum::<f64>() / f.light.len().max(1) as f64
    };
    Some(Mood {
        at: first.at,
        light: mean(&brightness),
        motion: steps.get(steps.len() / 2).copied().unwrap_or(0.0),
        ramp: mean(&ramp),
    })
}

fn black(frame: &Small) -> bool {
    let bright = frame.light.iter().filter(|v| **v > BLACK).count();
    bright * 50 < frame.light.len()
}

/// ส่วนของภาพที่ค่อย ๆ เปลี่ยนสีโดยไม่มีลาย เช่นท้องฟ้า · ข้างเคียงต่างกันนิดเดียว แต่ห่างออกไปแปดจุดต่างกันพอให้เห็นเป็นขั้น
fn ramp(frame: &Small) -> f64 {
    const REACH: usize = 8;
    let wide = crate::compare::score::WIDE;
    let rows: Vec<&[u8]> = frame.light.chunks_exact(wide).collect();
    let smooth = |line: &[u8]| {
        let steps = line.windows(2).all(|w| w[0].abs_diff(w[1]) <= 3);
        let far = line[0].abs_diff(line[line.len() - 1]);
        steps && (3..=24).contains(&far)
    };
    let mut found = 0usize;
    for (y, row) in rows.iter().enumerate() {
        for x in 0..wide {
            let across = row.get(x..=x + REACH).is_some_and(smooth);
            let down = || {
                let line: Vec<u8> = rows.iter().skip(y).take(REACH + 1).map(|r| r[x]).collect();
                line.len() > REACH && smooth(&line)
            };
            found += usize::from(across || down());
        }
    }
    found as f64 / frame.light.len().max(1) as f64
}

#[cfg(test)]
#[path = "scenes_tests.rs"]
mod tests;
