//! ภาพเต็มของเฟรมที่อยู่บนจอ ณ เวลาหนึ่ง เป็น PNG (แผน encode ชั้น 4.1 · รายงานข้อ 17.2 17.6.3)
//! หน้าจอส่งเวลาที่คลาดจากเฟรมจริงได้ครึ่งเฟรม เฟรมเรตคงที่จึงเปิดก่อนเวลานั้นครึ่งเฟรมแล้วเอาเฟรมแรก
//! เฟรมเรตแปรผัน เฟรมที่ขาดกลางเรื่อง และปลายไฟล์ ถามเวลาจริงของเฟรมรอบนั้นก่อน
//! แล้วเลือกภาพที่ค้างอยู่แบบเครื่องเล่น ไม่ใช่ภาพถัดไปที่เวลาใกล้กว่า (พี่กันเคาะ BUGS ข้อ 1530)
//! เลขเฟรมกับชนิดเฟรมอ่านจากเฟรมที่ถอดได้จริง ไม่คิดจากเวลาที่ขอ
use super::film::Film;
use super::small::field;
use super::tool::{self, Miss, Tool};
use crate::app::tools::words;
use crate::vencode::timing::shown_between;

/// เฟรมที่ห่างจากเวลาที่ขอไม่เกินเท่านี้ของหนึ่งเฟรมยังนับว่าใช่ เกินนี้ที่ปลายไฟล์คืออยู่นอกไฟล์
const REACH: f64 = 0.75;
/// ดูเวลาของเฟรมรอบเวลาที่ขอข้างละกี่วินาที · ภาพค้างนานไม่มีเฟรมอื่นในช่วงแคบ ค่อยขยายทีละขั้น
const AROUND: [f64; 3] = [2.0, 15.0, 120.0];
/// หน้าจอส่งเวลาก่อนเฟรมจริงได้ไม่ถึงครึ่งเฟรมของหนังทั่วไป ใกล้ภาพถัดไปเท่านี้ถือว่าขอภาพถัดไป
const EARLY: f64 = 0.5 / 24.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Still {
    pub png: Vec<u8>,
    /// เวลาในไฟล์ของเฟรมนี้
    pub at: f64,
    /// I P B ว่างคือไม่รู้
    pub kind: String,
}

/// filter คือตัวกรองจาก look.rs
pub fn take(tool: &Tool, film: &Film, at: f64, filter: &str) -> Result<Still, Miss> {
    let beat = film.beat();
    if !film.info.video.vfr
        && let Some(still) = shoot(tool, film, at - beat / 2.0, filter)?
        && (still.at - at).abs() <= beat * REACH
    {
        return Ok(still);
    }
    // เฟรมเรตแปรผัน ภาพสุดท้ายค้างได้ถึงจบไฟล์
    let end = if film.info.video.vfr {
        film.duration()
    } else {
        0.0
    };
    let from = opening(&around(tool, film, at)?, at, beat, end)
        .ok_or_else(|| format!("เวลานี้อยู่นอกช่วงของไฟล์ {}", film.name()))?;
    shoot(tool, film, from, filter)?.ok_or_else(|| "ถอดภาพเฟรมนี้ไม่ได้".into())
}

/// เวลาของเฟรมรอบ at เรียงจากน้อยไปมาก · ขยายเฉพาะข้างที่ยังไม่เจอ อีกข้างไม่ต้องอ่านซ้ำเป็นนาที
fn around(tool: &Tool, film: &Film, at: f64) -> Result<Vec<f64>, Miss> {
    let zero = film.info.start;
    let read = |from: f64, to: f64| shown_between(tool.dir, &film.path, zero + from, zero + to);
    let near = AROUND[0];
    let mut times = read(at - near, at + near)?;
    for far in &AROUND[1..] {
        if !times.iter().any(|t| *t <= zero + at) && at > near {
            times.splice(0..0, read(at - far, at - near)?);
        }
        if !times.iter().any(|t| *t > zero + at) {
            times.extend(read(at + near, at + far)?);
        }
    }
    Ok(times.iter().map(|t| t - zero).collect())
}

/// เปิดที่เวลาไหนแล้วเฟรมแรกที่ได้คือภาพที่อยู่บนจอ ณ at · None คือ at อยู่ก่อนเฟรมแรกหรือหลังเฟรมสุดท้าย
/// end คือเวลาที่เฟรมสุดท้ายยังค้างอยู่ได้ถึง
fn opening(times: &[f64], at: f64, beat: f64, end: f64) -> Option<f64> {
    let after = times.partition_point(|t| *t < at);
    let (before, next) = (
        after.checked_sub(1),
        Some(after).filter(|n| *n < times.len()),
    );
    let far = |n: usize| (times[n] - at).abs();
    let shown = match (before, next) {
        (Some(a), Some(b)) => {
            let early = ((times[b] - times[a]) / 2.0).min(EARLY);
            if far(b) < early { b } else { a }
        }
        (Some(last), None) => Some(last).filter(|n| far(*n) <= beat * REACH || at <= end)?,
        (None, first) => first.filter(|n| far(*n) <= beat * REACH)?,
    };
    let time = times[shown];
    // ครึ่งทางระหว่างเฟรมก่อนหน้ากับเฟรมนี้ เวลาที่ปัดเศษไม่ทำให้หลุดไปเฟรมอื่น
    let gap = shown
        .checked_sub(1)
        .map_or(beat, |n| (time - times[n]).min(beat));
    Some(time - gap / 2.0)
}

/// เฟรมแรกตั้งแต่เวลานี้ · None คือเลยท้ายไฟล์
fn shoot(tool: &Tool, film: &Film, from: f64, filter: &str) -> Result<Option<Still>, Miss> {
    let from = from.max(0.0);
    let mut args = words("-nostdin -hide_banner -nostats -v info");
    args.extend(tool::from(tool.dir, &film.path, from));
    args.extend(words("-frames:v 1 -vf"));
    args.push(format!("showinfo=checksum=0,{filter}").into());
    // ระดับบีบไม่เปลี่ยนภาพ ระดับหนึ่งเร็วกว่าค่าตั้งต้นหลายเท่า
    args.extend(words(
        "-fps_mode passthrough -f image2pipe -c:v png -compression_level 1 -",
    ));
    let out = tool.ffmpeg(&args)?;
    let first = out.log.lines().find_map(|line| {
        let at: f64 = field(line, "pts_time:")?.parse().ok()?;
        Some((at + from, field(line, "type:").unwrap_or_default()))
    });
    Ok(first
        .filter(|_| !out.data.is_empty())
        .map(|(at, kind)| Still {
            at,
            kind: Some(kind)
                .filter(|k| matches!(*k, "I" | "P" | "B"))
                .unwrap_or_default()
                .into(),
            png: out.data,
        }))
}

/// เลขเฟรมนับจากศูนย์ เฟรมเรตคงที่คิดจากเวลาได้ตรง
pub fn number(film: &Film, at: f64) -> u64 {
    ((at - film.first()) / film.beat()).round().max(0.0) as u64
}

#[cfg(test)]
#[path = "still_tests.rs"]
mod tests;
