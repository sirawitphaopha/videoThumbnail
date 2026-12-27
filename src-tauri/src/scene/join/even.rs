//! ปรับทุกฉากให้ได้ไฟล์แบบเดียวกันก่อนเข้ารหัส ตามฉากแรกหรือที่ผู้ใช้เลือก (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
//! ขนาดเท่ากันแล้วไม่แตะภาพ ฉากที่ต่างค่อยเติมขอบหรือตัดข้างให้พอดี · ค่าทุกค่าที่นี่เป็นของระบบ encode เดิม ไม่มีตัวกรองของตัวเอง
use crate::vencode::choice::{Fit, Hdr, PaceMode, SoundMode};
use std::collections::BTreeSet;

use crate::vencode::args::VideoJob;
use crate::vencode::picture::PictureSpec;
use crate::vencode::source::{SourceInfo, VideoTrack};
use crate::vencode::spec::{ColorTag, EncodeJob, EncodeSpec};
use crate::vencode::timing::Rational;

/// หนึ่งฉากที่จะเข้ารหัส
#[derive(Clone, Copy)]
pub struct Take<'a> {
    pub film: &'a SourceInfo,
    pub from: f64,
    pub to: f64,
}

impl Take<'_> {
    pub fn seconds(&self) -> f64 {
        self.to - self.from
    }
}

/// ขนาดภาพของไฟล์รวม
type Frame = (u32, u32);

/// งานเข้ารหัสภาพของแต่ละฉาก มีแต่ภาพ กับเรื่องที่ควรบอกผู้ใช้
pub fn jobs(job: &EncodeJob, takes: &[Take]) -> Result<(Vec<EncodeJob>, Vec<String>), String> {
    let mut notes = vec![];
    let spec = same_kind(&job.spec, takes, &mut notes);
    let mut made: Vec<EncodeJob> = takes
        .iter()
        .map(|take| {
            // ขอบที่ตัดกับซับที่ฝังวัดจากหนังของฉากแรก หนังเรื่องอื่นขอบไม่เท่ากัน
            let own = take.film.path == job.src;
            EncodeJob {
                src: take.film.path.clone(),
                spec: spec.clone(),
                cut: Some([take.from, take.to]),
                crop: job.crop.filter(|_| own),
                burn: job.burn.clone().filter(|_| own),
                ..EncodeJob::default()
            }
        })
        .collect();
    same_size(&mut made, takes)?;
    let last = made.len().saturating_sub(1);
    let whole: f64 = takes.iter().map(Take::seconds).sum();
    for (n, (one, take)) in made.iter_mut().zip(takes).enumerate() {
        // เข้าออกจอดำเป็นของต้นกับท้ายไฟล์รวม ไม่ใช่ของทุกฉาก
        let filters = &mut one.spec.picture.filters;
        if n > 0 {
            filters.fade_in = 0.0;
        }
        if n < last {
            filters.fade_out = 0.0;
        }
        one.spec.video.rate.size_mb *= take.seconds() / whole.max(0.001);
    }
    Ok((made, notes))
}

/// ชนิดภาพ บิต สี เฟรมเรตเดียวกันทุกฉาก
fn same_kind(asked: &EncodeSpec, takes: &[Take], notes: &mut Vec<String>) -> EncodeSpec {
    let mut spec = asked.clone();
    spec.container = "mkv".into();
    spec.audio.mode = SoundMode::Mute;
    (spec.subs, spec.chapters, spec.fonts, spec.cover) = (false, false, false, false);
    let videos = || takes.iter().map(|t| &t.film.video);
    let Some(first) = videos().next() else {
        return spec;
    };
    let lights: BTreeSet<&str> = videos()
        .map(|v| if v.is_hdr() { v.transfer.as_str() } else { "" })
        .collect();
    let video = &mut spec.video;
    if lights.len() > 1 && video.hdr != Hdr::Sdr {
        video.hdr = Hdr::Sdr;
        notes.push("ฉากเก็บแสงคนละแบบ เช่น HDR กับภาพธรรมดา ไฟล์รวมจึงเป็นภาพธรรมดาทั้งไฟล์".into());
    }
    if video.bits == 0 && videos().any(|v| v.bits != first.bits) {
        video.bits = videos().map(|v| v.bits).max().unwrap_or(8);
    }
    if video.chroma.is_empty() && videos().any(|v| v.chroma != first.chroma) {
        video.chroma = "420".into();
    }
    let sdr = video.hdr == Hdr::Sdr || lights.contains("");
    let colors = || videos().map(|v| [&v.primaries, &v.transfer, &v.matrix]);
    if sdr && video.color == ColorTag::default() && colors().any(|c| Some(c) != colors().next()) {
        // ค่าหัวของไฟล์มีป้ายสีอยู่ด้วย ป้ายไม่ตรงแล้วต่อกันไม่ได้ · HDR ที่แปลงแล้วกับไฟล์ที่ไม่บอกป้ายคือ BT.709
        let tag = |own: &String| {
            let plain = first.is_hdr() || own.is_empty();
            if plain { "bt709".into() } else { own.clone() }
        };
        video.color = ColorTag {
            primaries: tag(&first.primaries),
            transfer: tag(&first.transfer),
            matrix: tag(&first.matrix),
            range: String::new(),
        };
        let matrices: BTreeSet<&str> = videos()
            .filter(|v| !v.is_hdr())
            .map(|v| v.matrix.as_str())
            .filter(|m| !m.is_empty())
            .collect();
        if matrices.len() > 1 {
            notes.push("ฉากใช้ตารางสีคนละแบบ สีของฉากที่ไม่ตรงกับฉากแรกอาจต่างจากเดิมเล็กน้อย".into());
        }
    }
    let rate = |v: &VideoTrack| (v.rate.num, v.rate.den);
    let uneven = videos().any(|v| v.vfr || rate(v) != rate(first));
    let fps = &mut spec.picture.filters.fps;
    if uneven && fps.mode != PaceMode::Cfr && fps.mode != PaceMode::Smooth {
        // ไม่เกินเพดานที่ตั้งไว้
        let own = format!("{}/{}", first.rate.num, first.rate.den);
        let capped = fps.mode == PaceMode::Cap && first.fps > number(&fps.value);
        if !capped {
            fps.value = own;
        }
        fps.mode = PaceMode::Cfr;
    }
    spec
}

fn number(rate: &str) -> f64 {
    Rational::parse(rate).fps()
}

fn square(film: &SourceInfo) -> bool {
    matches!(film.video.sar.as_str(), "" | "0:1" | "1:1")
}

/// ขนาดของไฟล์ที่งานนี้จะได้
fn frame(job: &EncodeJob, film: &SourceInfo) -> Result<Frame, String> {
    let size = VideoJob::new(job, film)?.picture().size();
    Ok((size.w, size.h))
}

fn same_size(jobs: &mut [EncodeJob], takes: &[Take]) -> Result<(), String> {
    let (Some(first), Some(take)) = (jobs.first(), takes.first()) else {
        return Ok(());
    };
    let all_square = takes.iter().all(|t| square(t.film));
    let goal = if all_square {
        frame(first, take.film)?
    } else {
        // จุดภาพไม่ใช่สี่เหลี่ยมจัตุรัส ใช้ขนาดที่เห็นบนจอแทน ทุกฉากจึงมีจุดภาพแบบเดียวกัน
        let shown = VideoJob::new(first, take.film)?.picture().canvas();
        let pad = first.spec.picture.filters.pad;
        let even = |n: u32| n.next_multiple_of(2);
        (even(shown.w) + pad.across(), even(shown.h) + pad.down())
    };
    for (job, take) in jobs.iter_mut().zip(takes) {
        if all_square && frame(job, take.film)? == goal {
            continue;
        }
        job.spec.picture = fitted(&job.spec.picture, goal);
        let got = frame(job, take.film)?;
        if got != goal {
            return Err(format!(
                "ปรับภาพของ {} ให้เป็น {} × {} ไม่ได้ ได้ {} × {}",
                take.film.name, goal.0, goal.1, got.0, got.1
            ));
        }
    }
    Ok(())
}

/// วางภาพลงผืนขนาดนี้ เติมขอบดำถ้าผู้ใช้ไม่ได้เลือกอย่างอื่น
fn fitted(asked: &PictureSpec, goal: Frame) -> PictureSpec {
    let mut p = asked.clone();
    let (w, h) = (
        goal.0 - p.filters.pad.across().min(goal.0),
        goal.1 - p.filters.pad.down().min(goal.1),
    );
    p.aspect = format!("{w}:{h}");
    p.short = w.min(h);
    p.filters.enlarge = true;
    if p.aspect_fit == Fit::Unset {
        p.aspect_fit = Fit::Pad;
    }
    p
}

#[cfg(test)]
#[path = "even_tests.rs"]
mod tests;
