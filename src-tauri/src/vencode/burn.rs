//! ซับกับข้อความที่จะวาดลงภาพ ดึงออกมาเป็นไฟล์ .ass ในโฟลเดอร์ชั่วคราวของงาน (BUGS ข้อ 1074 · รายงานข้อ 18.6.6)
//! ไม่ให้ตัวกรอง subtitles เปิดหนังเอง มันอ่านทั้งเรื่องก่อนเริ่มโดยไม่บอกความคืบหน้า และชื่อไฟล์หนังแปลก ๆ ต้องผ่านการถอดสองชั้น
//! ซับ ASS ขึ้นตามสไตล์เดิมทุกอย่าง สีใช้วิธีเดียวกับ mpv และ VSFilter ซึ่งตัวกรองทำให้เองจากบรรทัด YCbCr Matrix · ซับ SRT ใช้หน้าตาเดียวกับที่หน้าแก้ซับแปลงเป็น ASS
use std::ffi::OsString;
use std::path::Path;

use super::args::{VideoJob, head, words};
use super::filters::{Art, DrawnSubs, ImageSubs, ink, letter};
use super::picture::{Burn, TextMark};
use super::proc::{self, End};
use super::scratch::Scratch;
use super::source::{SubTrack, canvas_of_file};
use super::spec::EncodeJob;
use super::{Ctx, Step, script};
use crate::app::finish::{ApplyProblem, cancelled, fail};

/// อ่านซับย้อนก่อนต้นช่วงกี่วินาที ซับที่ขึ้นค้างอยู่ตอนเริ่มจะได้ไม่หาย
/// ซับตัวหนังสือของแฟนซับมีป้ายชื่อกลุ่มที่ค้างทั้งเพลงเปิด 90 วินาที เผื่อสองเท่า (AUDIT encode ข้อ 64)
/// ไม่อ่านจากต้นเรื่อง ตัวอ่านต้องผ่านทั้งไฟล์ ตัดฉากท้ายหนัง 40 GB จะรอหลายนาที
pub(super) fn lead(text: bool) -> f64 {
    if text { 180.0 } else { 30.0 }
}

const LINES: &str = "partial-lines.ass";
const BURN: &str = "partial-burn.ass";
const TEXT: &str = "partial-text.ass";

fn bad(why: impl Into<String>) -> ApplyProblem {
    fail("tool", "เตรียมซับที่จะฝังไม่สำเร็จ", vec![why.into()])
}

pub fn prepare(
    v: &VideoJob,
    job: &EncodeJob,
    cx: &Ctx,
    scratch: &Scratch,
    window: Option<[f64; 2]>,
) -> Result<Art, ApplyProblem> {
    let mut art = Art::default();
    if let Some(mark) = written(v) {
        let canvas = v.picture().canvas();
        let page = script::caption(
            mark,
            canvas,
            letter(mark, f64::from(canvas.h)),
            ink(v.picture().light()),
        );
        put(scratch, TEXT, &page)?;
        art.text = Some(TEXT.into());
    }
    match &job.burn {
        None => {}
        Some(Burn::File { path }) if is_image(path) => {
            let mut subs = from_file(path);
            subs.canvas = canvas_of_file(cx.tools, Path::new(&with_index(path)));
            art.images = Some(subs);
        }
        Some(Burn::File { path }) => {
            let (bytes, hint) =
                crate::subtitle::subs::bytes_of(cx.tools, cx.work, Path::new(path), false, 0, 0)
                    .map_err(bad)?;
            art.subs = drawn(v, cx, scratch, (&bytes, &hint), 0.0)?;
        }
        Some(Burn::Track { stream }) => {
            let track = v
                .src
                .subs
                .iter()
                .find(|s| s.stream == *stream)
                .ok_or_else(|| bad("ไม่มีแทร็กซับที่เลือกไว้ในไฟล์นี้"))?;
            let from = window.map(|w| (w[0] - lead(track.text)).max(0.0));
            if track.text {
                let until = window.map(|w| w[1]);
                let bytes = extract(v, cx, scratch, track, from.zip(until))?;
                let hint = if styled(track) { "ass" } else { "srt" };
                art.subs = drawn(v, cx, scratch, (&bytes, hint), from.unwrap_or(0.0))?;
            } else {
                art.images = Some(from_movie(v, track, from));
            }
        }
    }
    Ok(art)
}

/// ข้อความที่ต้องเขียนลงภาพ
fn written<'a>(v: &VideoJob<'a>) -> Option<&'a TextMark> {
    let text = v.spec.picture.filters.text.as_ref();
    text.filter(|t| !t.value.trim().is_empty())
}

fn styled(track: &SubTrack) -> bool {
    matches!(track.codec.as_str(), "ass" | "ssa")
}

fn extension(path: &str) -> String {
    let ext = Path::new(path).extension();
    ext.map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default()
}

/// ไฟล์ซับภาพ · .sub เป็นซับภาพของดีวีดีเมื่อมี .idx คู่กัน ไม่มีคือซับตัวหนังสือแบบ MicroDVD
pub(super) fn is_image(path: &str) -> bool {
    match extension(path).as_str() {
        "sup" | "idx" => true,
        "sub" => Path::new(path).with_extension("idx").is_file(),
        _ => false,
    }
}

fn with_index(path: &str) -> String {
    if extension(path) == "sub" {
        let index = Path::new(path).with_extension("idx");
        index.to_string_lossy().into()
    } else {
        path.into()
    }
}

/// ไฟล์ซับภาพนอกหนัง · ffmpeg หักเวลาเริ่มของไฟล์ออกให้เอง ซับแรกขึ้นวินาทีที่ 60 จะกลายเป็น 0 ทั้งไฟล์เลื่อนหมด จึงสั่งให้ใช้เวลาตามจริง
fn from_file(path: &str) -> ImageSubs {
    let mut input = words("-seek_timestamp 1 -i");
    input.push(with_index(path));
    ImageSubs {
        pad: "1:0".into(),
        input,
        base: 0.0,
        canvas: None,
    }
}

/// ซับภาพในหนัง · ทั้งเรื่องอ่านจากไฟล์นำเข้าเดียวกับภาพ เริ่มกลางเรื่องต้องเปิดอีกรอบเพื่ออ่านย้อน
fn from_movie(v: &VideoJob, track: &SubTrack, from: Option<f64>) -> ImageSubs {
    let mut input = vec![];
    if let Some(from) = from {
        // สั่งไปที่ 0 แล้ว ffmpeg กระโดดไปเฟรมหลักแรกของภาพ ซับที่อยู่ก่อนหน้านั้นหาย
        if from > 0.0 {
            input.extend(["-ss".into(), format!("{from:.6}")]);
        }
        input.extend(["-i".into(), v.src.path.clone()]);
    }
    ImageSubs {
        pad: format!("{}:{}", u8::from(from.is_some()), track.stream),
        input,
        base: from.unwrap_or(0.0),
        canvas: track.canvas,
    }
}

/// ดึงแทร็กซับออกจากหนัง · ช่วงที่ให้มาอ่านเฉพาะช่วงนั้น
fn extract(
    v: &VideoJob,
    cx: &Ctx,
    scratch: &Scratch,
    track: &SubTrack,
    part: Option<(f64, f64)>,
) -> Result<Vec<u8>, ApplyProblem> {
    let out = scratch.side(LINES).map_err(bad)?;
    let _ = std::fs::remove_file(&out);
    let mut args = head();
    if let Some((from, until)) = part {
        if from > 0.0 {
            args.extend(["-ss".into(), format!("{from:.6}")]);
        }
        args.extend(["-t".into(), format!("{:.6}", until - from + 1.0)]);
    }
    args.extend(["-i".into(), v.src.path.clone()]);
    args.extend(["-map".into(), format!("0:{}", track.stream)]);
    let how = if styled(track) {
        "-c:s copy -f ass"
    } else {
        "-c:s srt -f srt"
    };
    args.extend(words(how));
    args.push(LINES.into());
    (cx.emit)(Step {
        phase: "กำลังดึงซับที่จะฝัง".into(),
        ..Step::default()
    });
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    match proc::run(cx, scratch.cwd(), "ffmpeg", &os, &mut |_| {}).map_err(bad)? {
        End::Done(_) => std::fs::read(&out).map_err(|e| bad(format!("อ่านซับที่ดึงออกมาไม่ได้ {e}"))),
        End::Cancelled => Err(cancelled("ไฟล์ต้นฉบับไม่ถูกแตะ", None)),
        End::Failed(why) => Err(bad(why.line())),
    }
}

/// ซับตัวหนังสือเป็นไฟล์พร้อมวาด · ไม่มีบรรทัดไหนเลยไม่ต้องวาด
fn drawn(
    v: &VideoJob,
    cx: &Ctx,
    scratch: &Scratch,
    (bytes, hint): (&[u8], &str),
    base: f64,
) -> Result<Option<DrawnSubs>, ApplyProblem> {
    let picture = v.picture();
    let Some(page) = script::page(
        bytes,
        hint,
        picture.canvas(),
        picture.whole(),
        picture.cut_away(),
    ) else {
        return Ok(None);
    };
    put(scratch, BURN, &page)?;
    let fonts = crate::subtitle::subshot::movie_fonts(cx.tools, cx.work, Path::new(&v.src.path));
    Ok(Some(DrawnSubs {
        file: BURN.into(),
        fonts: fonts.map(|f| f.to_string_lossy().into()),
        base,
    }))
}

fn put(scratch: &Scratch, name: &str, text: &str) -> Result<(), ApplyProblem> {
    let to = scratch.side(name).map_err(bad)?;
    std::fs::write(to, text).map_err(|e| bad(format!("เขียนไฟล์ชั่วคราวไม่ได้ {e}")))
}

/// ชื่อไฟล์ที่จะใช้ ไว้แสดงคำสั่งก่อนเริ่มโดยยังไม่ดึงอะไรออกมา
pub fn planned(v: &VideoJob, job: &EncodeJob) -> Art {
    let mut art = Art {
        text: written(v).map(|_| TEXT.into()),
        ..Art::default()
    };
    let lines = Some(DrawnSubs {
        file: BURN.into(),
        fonts: None,
        base: 0.0,
    });
    match &job.burn {
        Some(Burn::Track { stream }) => match v.src.subs.iter().find(|s| s.stream == *stream) {
            Some(s) if !s.text => {
                let from = job.cut.map(|c| (c[0] - lead(false)).max(0.0));
                art.images = Some(from_movie(v, s, from));
            }
            _ => art.subs = lines,
        },
        Some(Burn::File { path }) if is_image(path) => {
            art.images = Some(from_file(path));
        }
        Some(Burn::File { .. }) => art.subs = lines,
        None => {}
    }
    art
}

#[cfg(test)]
#[path = "burn_tests.rs"]
mod tests;
