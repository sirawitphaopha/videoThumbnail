//! ขอบดำที่ถูกตัดไปอยู่ตรงไหนของภาพเดิม (แผน encode ชั้น 4.2) · โปรแกรมอื่นตัดบนกับล่างไม่เท่ากันบ่อย ถือว่าอยู่กลางแล้วภาพเหลื่อมหนึ่งจุด คะแนนตกทั้งเรื่อง
//! บีบภาพเหลือ 16 ช่องในแนวที่ไม่ถูกตัด แล้วเลื่อนข้างที่เล็กกว่าไปทีละจุดหาที่ที่ต่างกันน้อยสุด ดูหลายจุดทั่วเรื่องรวมกัน
use super::super::Size;
use super::super::tool::{self};
use super::level::Trim;
use super::{Film, Miss, Tool, many};
use crate::app::tools::words;
use crate::grab::hdr::sdr_pre;

/// ดูกี่จุดทั่วเรื่อง ฉากมืดบอกตำแหน่งไม่ได้
const SPOTS: usize = 8;
/// แบ่งอีกแนวเป็นกี่ช่อง
const LANES: usize = 16;

/// ตำแหน่งของส่วนที่เหลือ จุดภาพของข้างที่ตัด · offset เวลาในไฟล์ที่เทียบบวกเท่านี้คือเวลาในต้นฉบับ span ช่วงที่มีภาพทั้งคู่ เวลาของต้นฉบับ
pub fn find(
    tool: &Tool,
    (base, film): (&Film, &Film),
    offset: f64,
    span: [f64; 2],
    trim: Trim,
) -> Result<Trim, Miss> {
    let ((big, late), (small, soon)) = if trim.of_base {
        ((base, 0.0), (film, offset))
    } else {
        ((film, offset), (base, 0.0))
    };
    let long = |size: Size| if trim.tall { size.height } else { size.width };
    let (own, kept) = (long(big.size()), long(trim.kept));
    let goal = long(small.size());
    // ภาพที่ย่อด้วยหลังตัด ค้นหาที่ขนาดของข้างที่เล็กกว่า
    let scale = f64::from(goal) / f64::from(kept.max(1));
    let whole = (f64::from(own) * scale).round() as u32;
    let looks = many(SPOTS, |n| {
        let at = span[0] + (span[1] - span[0]) * (n as f64 + 0.5) / SPOTS as f64;
        let one = |film: &Film, at: f64, long: u32| lanes(tool, film, at, trim.tall, long);
        Ok((one(big, at - late, whole)?, one(small, at - soon, goal)?))
    })?;
    let slack = whole.saturating_sub(goal) as usize;
    let middle = slack / 2;
    let cost = |skip: usize| -> u64 {
        let each = looks.iter().map(|(big, small)| {
            let part = big.get(skip * LANES..).unwrap_or_default();
            let pairs = part.iter().zip(small);
            pairs.map(|(a, b)| u64::from(a.abs_diff(*b))).sum::<u64>()
        });
        each.sum()
    };
    // จอดำทุกจุดได้ผลเท่ากันหมด เอาที่ใกล้กลางสุด
    let best = (0..=slack).min_by_key(|skip| (cost(*skip), skip.abs_diff(middle)));
    let skip = (best.unwrap_or(middle) as f64 / scale).round() as u32;
    Ok(Trim {
        skip: skip.min(own.saturating_sub(kept)),
        ..trim
    })
}

/// ความสว่างของเฟรมหนึ่ง แถวละ LANES ช่อง เรียงไปตามแนวที่ถูกตัด
fn lanes(tool: &Tool, film: &Film, at: f64, tall: bool, long: u32) -> Result<Vec<u8>, Miss> {
    let mut args = words("-nostdin -hide_banner -v error");
    args.extend(tool::from(tool.dir, &film.path, at - film.beat() / 2.0));
    let light = if film.color().hdr {
        sdr_pre(&film.color())
    } else {
        String::new()
    };
    // พลิกแนวนอนเป็นแนวตั้งหลังย่อ ที่เหลือจึงคิดแบบเดียว
    let shape = if tall {
        format!("scale={LANES}:{long}:flags=area,{light}format=gray")
    } else {
        format!("scale={long}:{LANES}:flags=area,{light}format=gray,transpose=dir=clock")
    };
    args.extend(words("-frames:v 1 -vf"));
    args.push(shape.into());
    args.extend(words("-fps_mode passthrough -f rawvideo -"));
    let seen = tool.ffmpeg(&args)?.data;
    if seen.len() == LANES * long as usize {
        Ok(seen)
    } else {
        Err("ถอดภาพมาหาตำแหน่งของขอบไม่ได้".into())
    }
}

#[cfg(test)]
#[path = "place_tests.rs"]
mod tests;
