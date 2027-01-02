//! ใส่ข้อมูลรายเฟรมกลับในภาพที่เพิ่งเข้ารหัส (BUGS ข้อ 1169) · เฟรมเท่ากันจับคู่ตามลำดับที่ขึ้นจอ
//! เฟรมไม่เท่ากันเพราะเปลี่ยนเฟรมเรตหรือต้นฉบับมีจุดเสีย จับคู่ด้วยกติกาเดียวกับตัวกรองเฟรมเรต เฟรมที่ซ้ำได้ข้อมูลชุดเดียวกัน
use crate::app::finish::Trouble;
use std::path::PathBuf;

use super::boxes::{Badge, Film};
use super::plan::Dovi;
use super::pull::base_name;
use super::{Pulled, av1, hevc};
use crate::app::finish::{ApplyProblem, fail};
use crate::vencode::args::VideoJob;
use crate::vencode::run::Work;
use crate::vencode::timing::{Rational, Timing};
use crate::vencode::video_stage::Picture;

/// เฟรมที่เลยท้ายต้นฉบับไม่เกินกี่เฟรมของต้นฉบับ ยังใช้ของเฟรมสุดท้าย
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

/// จังหวะของสองไฟล์ เฟรมต่อวินาที · ไม่มีคือเวลาไม่เท่ากันจริง
struct Beats {
    source: Option<f64>,
    made: Option<f64>,
    /// ทุกเฟรมของต้นฉบับไปถึงไฟล์ใหม่ ไม่มีเฟรมถูกทิ้งหรือเติม
    every: bool,
}

impl Beats {
    fn of(v: &VideoJob) -> Self {
        let source = &v.src.video;
        Self {
            source: (!source.vfr).then(|| source.rate.fps()),
            made: match v.timing {
                Timing::Constant(rate) => Some(rate.fps()),
                Timing::Exact => None,
                Timing::Grid => v.pace().grid.map(Rational::fps),
            },
            every: !matches!(v.timing, Timing::Constant(_)) && !v.pace().changes(),
        }
    }

    /// เฟรมของต้นฉบับที่เวลานี้ลงช่องไหนของไฟล์ใหม่ · อยู่กึ่งกลางพอดีลงช่องหลัง
    /// MKV ปัดเวลาเป็นมิลลิวินาที จัดกลับลงช่องของต้นฉบับก่อนแบบเดียวกับที่ตัวกรองทำ (filters/pace.rs)
    fn slot(&self, at: f64, made: f64) -> f64 {
        let at = self.source.map_or(at, |fps| (at * fps).round() / fps);
        (at * made + 0.5 + 1e-6).floor()
    }
}

/// คู่ของแต่ละเฟรมในไฟล์ใหม่ · source กับ times คือเวลานับจากเฟรมแรก · เฟรมที่อยู่เลยท้ายต้นฉบับหาคู่ไม่ได้ คืนจำนวน
/// จำนวนเท่ากันใช้ลำดับได้เฉพาะงานที่ไม่ทิ้งและไม่เติมเฟรม คลิปมือถือที่ทิ้งกับเติมเท่ากันพอดีต้องดูเวลา (AUDIT encode ข้อ 90)
/// 🔴 ตัวกรอง fps ค้างเฟรมล่าสุดที่เวลาปัดลงช่องแล้ว ไม่ใช่เฟรมที่เวลาใกล้สุด ลองจริง 24 เป็น 60 แบบใกล้สุดผิด 79 จาก 240 เฟรม
/// เห็นตรงรอยตัดฉาก หนึ่งเฟรมได้ความสว่างของฉากถัดไป (AUDIT encode ข้อ 42) · เฟรมที่เติมในช่วงภาพค้างก็ใช้ของเฟรมก่อนหน้า (ข้อ 43)
fn pairs(times: &[f64], source: &[f64], beats: &Beats) -> Result<Vec<usize>, usize> {
    if beats.every && times.len() == source.len() {
        return Ok((0..times.len()).collect());
    }
    let last = source.last().copied().unwrap_or(0.0);
    let reach = last + NEAR / beats.source.unwrap_or(24.0).clamp(1.0, 1000.0);
    let lost = times.iter().filter(|at| **at > reach).count();
    if lost > 0 || source.is_empty() {
        return Err(lost.max(1));
    }
    let ahead = |now: f64, next: f64, at: f64| match beats.made {
        Some(made) => beats.slot(next, made) <= (at * made).round(),
        None => (next - at).abs() < (at - now).abs() - TIE,
    };
    let mut from = 0;
    let mut all = Vec::with_capacity(times.len());
    for at in times {
        while let Some(next) = source.get(from + 1)
            && ahead(source[from], *next, *at)
        {
            from += 1;
        }
        all.push(from);
    }
    Ok(all)
}

/// ใส่ข้อมูลกลับทุกเฟรม · จับคู่เฟรมไม่ได้ บอกแล้วคืนภาพเดิม
pub fn put(
    w: &Work,
    picture: Picture,
    pulled: &Pulled,
) -> Result<(Picture, Option<Vec<usize>>), ApplyProblem> {
    let bad = |e: String| {
        let title = "ใส่ข้อมูล Dolby Vision กับ HDR10+ ไม่สำเร็จ";
        fail(Trouble::Tool, title, vec![e, w.untouched.into()])
    };
    let film = Film::open(&picture.path).map_err(bad)?;
    let source: Vec<f64> = (0..pulled.len())
        .filter_map(|i| pulled.since_first(i))
        .collect();
    let from = match pairs(&film.times, &source, &Beats::of(w.video)) {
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
                "{why} จึงใส่ข้อมูลความสว่างรายฉากให้ไม่ได้ ไฟล์ใหม่เหลือ {}",
                base_name(w.src)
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
