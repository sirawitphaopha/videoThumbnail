//! เสียงของไฟล์รวมที่เข้ารหัสใหม่ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.16.4)
//! แต่ละเรื่องชนิดเสียง ช่อง และอัตราสุ่มไม่เท่ากัน จึงถอดเป็น PCM แบบเดียวกันทุกฉาก ยาวเท่าภาพของฉากนั้นพอดี แล้วค่อยต่อ
//! เสียงเบาแล้วดังทำตรงนี้ · จำนวนแทร็กกับภาษาตามฉากแรก ฉากที่ไม่มีเสียงเงียบ ไม่ใช่ข้ามไป
use std::path::PathBuf;

use super::super::cut::copy::{Grumbles, ffmpeg, text};
use super::super::shots::Miss;
use super::Seam;
use super::even::Take;
use crate::vencode::Ctx;
use crate::vencode::args::head;
use crate::vencode::args::words;
use crate::vencode::scratch::Scratch;
use crate::vencode::source::{AudioTrack, TrackTag};
use crate::vencode::spec::TrackPick;
use crate::video::seek::opening;

/// แทร็กหนึ่งของไฟล์รวม
#[derive(Clone, Debug, PartialEq)]
pub struct Voice {
    pub tag: TrackTag,
    rate: u32,
    layout: String,
    pub bits: u32,
    channels: u32,
    /// เลขสตรีมในหนังของแต่ละฉาก ไม่มีคือเงียบ
    from: Vec<Option<u64>>,
}

impl Voice {
    /// เสียงไม่บีบอัดของแทร็กนี้ใช้กี่ไบต์ต่อวินาที
    pub fn weight(&self) -> u64 {
        u64::from(self.rate) * u64::from(self.channels) * u64::from(self.bits) / 8
    }
}

/// แทร็กของไฟล์รวม · picks คือแทร็กของหนังฉากแรกที่ผู้ใช้เลือกไว้
pub fn voices(takes: &[Take], picks: &[TrackPick]) -> Vec<Voice> {
    let wanted = |a: &&AudioTrack| {
        let pick = picks.iter().find(|p| p.stream == a.stream);
        pick.is_none_or(|p| p.keep)
    };
    // ฉากแรกไม่มีเสียงเลย ใช้ฉากแรกที่มี
    let model = takes.iter().find(|t| !t.film.audio.is_empty());
    let models = model.into_iter().flat_map(|t| &t.film.audio);
    models
        .filter(wanted)
        .enumerate()
        .map(|(n, track)| Voice {
            tag: track.tag.clone(),
            rate: if track.rate > 0 { track.rate } else { 48_000 },
            layout: layout(track),
            bits: if track.bits.is_some_and(|b| b <= 16) {
                16
            } else {
                24
            },
            channels: track.channels.max(1),
            from: takes
                .iter()
                .map(|t| alike(&t.film.audio, track, n))
                .collect(),
        })
        .collect()
}

/// แทร็กของหนังเรื่องนี้ที่คู่กับแทร็กของฉากแรก ภาษาเดียวกันก่อน แล้วลำดับเดียวกัน แล้วแทร็กแรก
fn alike(own: &[AudioTrack], track: &AudioTrack, nth: usize) -> Option<u64> {
    let same = |a: &&AudioTrack| a.stream == track.stream && a.codec == track.codec;
    let lang = |a: &&AudioTrack| !a.tag.lang.is_empty() && a.tag.lang == track.tag.lang;
    let speaks = own.iter().find(|a| same(a) && lang(a));
    let speaks = speaks.or_else(|| own.iter().find(lang));
    let found = speaks.or_else(|| own.get(nth)).or_else(|| own.first());
    found.map(|a| a.stream)
}

fn layout(track: &AudioTrack) -> String {
    if !track.layout.is_empty() {
        return track.layout.clone();
    }
    match track.channels {
        1 => "mono",
        6 => "5.1",
        8 => "7.1",
        _ => "stereo",
    }
    .into()
}

/// เสียงของฉากที่ nth ทุกแทร็ก กับจุดเสียที่เจอตอนถอด ยาว seconds พอดี · รอยต่อข้างหน้ากับข้างหลังของฉากนี้อยู่ใน seams
pub fn cut(
    voices: &[Voice],
    (nth, take, seconds): (usize, &Take, f64),
    seams: &[Seam],
    (cx, scratch): (&Ctx, &Scratch),
) -> Result<(PathBuf, Grumbles), Miss> {
    let out = scratch
        .file(&format!("partial-sound{nth}.mkv"))
        .map_err(Miss::Broken)?;
    let before = nth.checked_sub(1).and_then(|n| seams.get(n));
    let fades = fades(before, seams.get(nth), seconds);
    let mut a = head();
    // เสียงไม่มีคีย์เฟรม ไม่ต้องถอยแม้ไฟล์ไม่มีดัชนี
    a.extend(opening(take.from, 0.0));
    // เผื่อหนึ่งวินาที ก้อนเสียงที่คร่อมท้ายฉากต้องได้ครบ
    a.extend(["-t".into(), format!("{:.6}", seconds + 1.0)]);
    a.extend(["-i".into(), take.film.path.clone()]);
    a.push("-filter_complex".into());
    let graphs = voices.iter().enumerate();
    let graphs = graphs.map(|(n, voice)| graph(voice, (nth, n), seconds, &fades));
    a.push(graphs.collect::<Vec<_>>().join(";"));
    for (n, voice) in voices.iter().enumerate() {
        a.extend(["-map".into(), format!("[v{n}]")]);
        a.extend([format!("-c:a:{n}"), format!("pcm_s{}le", voice.bits)]);
    }
    a.extend(words("-map_metadata -1 -map_chapters -1 -f matroska"));
    a.push(text(&out));
    let flaws = ffmpeg(&a, seconds, (cx, scratch), &|_| {})?;
    Ok((out, flaws))
}

/// ตัดหรือเติมเงียบให้ยาวเท่าภาพ · ปล่อยสั้นกว่าแล้วทุกฉากหลังจากนั้นเสียงมาก่อนภาพ
fn graph(voice: &Voice, (nth, n): (usize, usize), seconds: f64, fades: &str) -> String {
    let (rate, layout) = (voice.rate, &voice.layout);
    let long = format!("atrim=0:{seconds:.6},asetpts=N/SR/TB");
    let Some(stream) = voice.from.get(nth).copied().flatten() else {
        return format!("anullsrc=r={rate}:cl={layout},{long}[v{n}]");
    };
    format!(
        "[0:{stream}]aresample={rate}:async=1:first_pts=0,\
         aformat=sample_fmts=s32:channel_layouts={layout},apad,{long}{fades}[v{n}]"
    )
}

/// ดังขึ้นหลังรอยก่อน เบาลงก่อนรอยถัดไป แต่ละข้างไม่เกินครึ่งฉาก
fn fades(before: Option<&Seam>, after: Option<&Seam>, seconds: f64) -> String {
    let long = |seam: Option<&Seam>| {
        let seam = seam.filter(|seam| seam.fade > 0.0)?;
        Some((seam.fade.min(seconds / 2.0), seam.curve.clone()))
    };
    let rise = long(before).map(|(d, curve)| format!(",afade=t=in:st=0:d={d:.6}:curve={curve}"));
    let fall = long(after).map(|(d, curve)| {
        let st = seconds - d;
        format!(",afade=t=out:st={st:.6}:d={d:.6}:curve={curve}")
    });
    [rise, fall].into_iter().flatten().collect()
}

#[cfg(test)]
#[path = "sound_tests.rs"]
mod tests;
