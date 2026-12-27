//! ภาพเต็มของเฟรมที่ใกล้เวลาหนึ่งที่สุด เป็น PNG (แผน encode ชั้น 4.1 · รายงานข้อ 17.2 17.6.3)
//! หน้าจอส่งเวลาที่คลาดจากเฟรมจริงได้ครึ่งเฟรม เฟรมเรตคงที่จึงเปิดก่อนเวลานั้นครึ่งเฟรมแล้วเอาเฟรมแรก
//! เฟรมเรตแปรผัน เฟรมที่ขาดกลางเรื่อง และปลายไฟล์ ถามเวลาจริงของเฟรมรอบนั้นก่อนแล้วเลือกตัวที่ใกล้สุด
//! เลขเฟรมกับชนิดเฟรมอ่านจากเฟรมที่ถอดได้จริง ไม่คิดจากเวลาที่ขอ
use super::film::Film;
use super::small::field;
use super::tool::{self, Miss, Tool};
use crate::app::tools::words;
use crate::vencode::timing::shown_between;

/// เฟรมที่ห่างจากเวลาที่ขอไม่เกินเท่านี้ของหนึ่งเฟรมยังนับว่าใช่ เกินนี้ที่ปลายไฟล์คืออยู่นอกไฟล์
const REACH: f64 = 0.75;
/// ดูเวลาของเฟรมรอบเวลาที่ขอข้างละกี่วินาที
const AROUND: f64 = 2.0;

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
    let zero = film.info.start;
    let around = shown_between(tool.dir, &film.path, zero + at - AROUND, zero + at + AROUND)?;
    let around: Vec<f64> = around.iter().map(|t| t - zero).collect();
    let from =
        opening(&around, at, beat).ok_or_else(|| format!("เวลานี้อยู่นอกช่วงของไฟล์ {}", film.name()))?;
    shoot(tool, film, from, filter)?.ok_or_else(|| "ถอดภาพเฟรมนี้ไม่ได้".into())
}

/// เปิดที่เวลาไหนแล้วเฟรมแรกที่ได้คือเฟรมที่ใกล้ at ที่สุด · None คือ at อยู่ก่อนเฟรมแรกหรือหลังเฟรมสุดท้าย
fn opening(times: &[f64], at: f64, beat: f64) -> Option<f64> {
    let after = times.partition_point(|t| *t < at);
    let (before, next) = (
        after.checked_sub(1),
        Some(after).filter(|n| *n < times.len()),
    );
    let far = |n: usize| (times[n] - at).abs();
    let nearest = match (before, next) {
        (Some(a), Some(b)) => {
            if far(a) <= far(b) {
                a
            } else {
                b
            }
        }
        (one, other) => one.or(other).filter(|n| far(*n) <= beat * REACH)?,
    };
    let time = times[nearest];
    // ครึ่งทางระหว่างเฟรมก่อนหน้ากับเฟรมนี้ เวลาที่ปัดเศษไม่ทำให้หลุดไปเฟรมอื่น
    let gap = nearest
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
