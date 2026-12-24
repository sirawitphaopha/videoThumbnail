//! ใส่ข้อมูลรายเฟรมกลับในภาพที่เพิ่งเข้ารหัส (BUGS ข้อ 1169) · เฟรมเท่ากันจับคู่ตามลำดับที่ขึ้นจอ
//! เฟรมไม่เท่ากันเพราะเปลี่ยนเฟรมเรตหรือต้นฉบับมีจุดเสีย จับคู่กับเฟรมที่เวลาใกล้สุด เฟรมที่ซ้ำได้ข้อมูลชุดเดียวกัน
use std::path::PathBuf;

use super::boxes::{Badge, Film};
use super::plan::Dovi;
use super::{Pulled, av1, hevc};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::run::Work;
use crate::vencode::video_stage::Picture;

/// เวลาของสองไฟล์ต่างกันได้ไม่เกินกี่เฟรมของต้นฉบับ มากกว่านี้คือไม่ใช่เฟรมเดียวกัน
const NEAR: f64 = 1.5;
/// อยู่กึ่งกลางพอดี ใช้ของเฟรมก่อนหน้า · MKV ปัดเวลาเป็นมิลลิวินาที จึงไม่เคยเท่ากันเป๊ะ
const TIE: f64 = 0.0015;
/// กล่องบอกชนิด Dolby Vision ของต้นฉบับ เอาออกก่อนใส่ของใหม่
const OLD_BADGES: [[u8; 4]; 2] = [*b"dvcC", *b"dvvC"];

/// ระดับของ Dolby Vision จุดต่อวินาทีกับความกว้างที่รับได้ ตารางเดียวกับที่ ffmpeg ใช้
const LEVELS: [(u64, u32); 13] = [
    (1280 * 720 * 24, 1280),
    (1280 * 720 * 30, 1280),
    (1920 * 1080 * 24, 1920),
    (1920 * 1080 * 30, 2560),
    (1920 * 1080 * 60, 3840),
    (3840 * 2160 * 24, 3840),
    (3840 * 2160 * 30, 3840),
    (3840 * 2160 * 48, 3840),
    (3840 * 2160 * 60, 3840),
    (3840 * 2160 * 120, 3840),
    (3840 * 2160 * 120, 7680),
    (7680 * 4320 * 60, 7680),
    (7680 * 4320 * 120, 7680),
];

pub(super) fn level(w: u32, h: u32, fps: f64) -> u8 {
    // 23.976 กับ 24 เป็นระดับเดียวกัน
    let speed = u64::from(w) * u64::from(h) * fps.ceil().max(1.0) as u64;
    let fits = LEVELS
        .iter()
        .position(|(most, wide)| speed <= *most && w <= *wide);
    fits.map_or(13, |i| i as u8 + 1)
}

/// กล่องที่บอกเครื่องเล่นว่าในภาพมี Dolby Vision โปรไฟล์ไหน
pub(super) fn badge(dv: Dovi, level: u8) -> Vec<u8> {
    let mut out = 32u32.to_be_bytes().to_vec();
    out.extend(if dv.profile > 7 { b"dvvC" } else { b"dvcC" });
    // รุ่น 1.0 · โปรไฟล์ ระดับ มีข้อมูลรายเฟรม ไม่มีชั้นเสริม มีภาพ
    let set = (u16::from(dv.profile) << 9) | (u16::from(level) << 3) | 0b101;
    out.extend([1, 0]);
    out.extend(set.to_be_bytes());
    out.push(dv.compat << 4);
    out.resize(32, 0);
    out
}

/// คู่ของแต่ละเฟรมในไฟล์ใหม่ · หาเฟรมที่เวลาใกล้พอไม่ได้คืนจำนวนที่หาไม่ได้
fn pairs(times: &[f64], pulled: &Pulled, frame: f64) -> Result<Vec<usize>, usize> {
    if times.len() == pulled.len() {
        return Ok((0..times.len()).collect());
    }
    let (mut near, mut lost, mut all) = (0, 0, vec![]);
    for at in times {
        let gap = |i: usize| pulled.since_first(i).map(|t| (t - at).abs());
        while gap(near + 1).is_some_and(|next| gap(near).is_some_and(|now| next < now - TIE)) {
            near += 1;
        }
        if gap(near).is_none_or(|g| g > frame * NEAR) {
            lost += 1;
        }
        all.push(near);
    }
    if lost == 0 { Ok(all) } else { Err(lost) }
}

/// ใส่ข้อมูลกลับทุกเฟรม · จับคู่เฟรมไม่ได้ บอกแล้วคืนภาพเดิม
pub fn put(
    w: &Work,
    picture: Picture,
    pulled: &Pulled,
) -> Result<(Picture, Option<Vec<usize>>), ApplyProblem> {
    let bad = |e: String| {
        let title = "ใส่ข้อมูล Dolby Vision กับ HDR10+ ไม่สำเร็จ";
        fail("tool", title, vec![e, w.untouched.into()])
    };
    let film = Film::open(&picture.path).map_err(bad)?;
    let frame = 1.0 / w.src.video.fps.clamp(1.0, 1000.0);
    let from = match pairs(&film.times, pulled, frame) {
        Ok(from) => from,
        Err(lost) => {
            let why = format!(
                "เฟรมของไฟล์ใหม่ {lost} จาก {} เฟรมไม่ตรงกับเฟรมไหนในต้นฉบับ",
                film.times.len()
            );
            if pulled.wanted.dv.is_some_and(|d| d.compat == 0) {
                return Err(bad(why));
            }
            w.note(format!(
                "{why} จึงใส่ข้อมูลความสว่างรายฉากให้ไม่ได้ ไฟล์ใหม่เหลือ HDR10"
            ));
            return Ok((picture, None));
        }
    };
    let to = w.scratch.file("partial-light.mp4").map_err(bad)?;
    let size = w.video.picture().size();
    let badge = pulled
        .wanted
        .dv
        .map(|dv| badge(dv, level(size.w, size.h, w.video.pace().avg)));
    let badge = badge.as_ref().map(|boxes| Badge {
        boxes,
        instead: &OLD_BADGES,
    });
    let width = film.length_bytes();
    let phase = "กำลังใส่ข้อมูลความสว่างรายฉาก";
    let change = &mut |shown: usize, old: &[u8]| {
        let meta = pulled.meta(*from.get(shown).ok_or("เฟรมเกินที่จับคู่ไว้")?)?;
        let new = match width {
            Some(width) => {
                hevc::split_sized(old, width).map(|nals| hevc::rebuilt(&nals, &meta, width))
            }
            None => av1::rebuilt(old, &meta),
        };
        new.ok_or_else(|| format!("อ่านเฟรมที่ {shown} ของไฟล์พักไม่ออก"))
    };
    let mut shown = 0u64;
    let tick = &mut |part: f64| {
        shown += 1;
        // บอกทุกพันเฟรมพอ เขียนได้หลายหมื่นเฟรมต่อวินาที
        if shown.is_multiple_of(1000) {
            w.meter.show(phase, w.meter.light, part, None, 0);
        }
        !(w.cx.stop)()
    };
    if !film
        .rewrite(&to, badge.as_ref(), change, tick)
        .map_err(bad)?
    {
        return Err(w.stopped());
    }
    w.meter.finish(w.meter.light);
    let _ = std::fs::remove_file(&picture.path);
    let path: PathBuf = to;
    Ok((Picture { path, ..picture }, Some(from)))
}

#[cfg(test)]
#[path = "put_tests.rs"]
mod tests;
