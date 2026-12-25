//! นับเฟรมของท่อน แล้วต่อทุกท่อนเป็นไฟล์ภาพไฟล์เดียว (BUGS ข้อ 1164)
//! 🔴 ต่อด้วย concat ของ ffmpeg ที่บอกความยาวของทุกท่อนเอง ไม่ใช้ mkvmerge ซึ่งนับต่อจากเวลาที่ปัดเป็นมิลลิวินาทีของท่อนก่อน
//! ความคลาดจึงสะสม ลอง 26 ท่อนเสียงเลื่อนไปแล้ว 3.7 มิลลิวินาที แบบนี้คลาดไม่ถึงหนึ่งไม่ว่ากี่ท่อน MP4 ตรงทุกเฟรม
use std::ffi::OsString;
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use super::Halt;
use super::keep::Parts;
use crate::app::finish::{ApplyProblem, fail};
use crate::app::outfile::{free_space, is_away};
use crate::vencode::args::{head, words};
use crate::vencode::problems::count_text;
use crate::vencode::proc::{self, End, Progress};
use crate::vencode::run::Work;
use crate::vencode::source::count_packets;
use crate::vencode::timing::{Rational, count_times};

fn bad(w: &Work, why: String) -> ApplyProblem {
    fail("tool", "ต่อท่อนไม่สำเร็จ", vec![why, w.untouched.into()])
}

/// ท่อนที่เก็บไว้ยังใช้ได้ไหม ท่อนที่เสียกลับไปทำใหม่ · ปกติดูแค่ว่าไฟล์อยู่และขนาดตรง ถอดดูทุกท่อนเฉพาะเมื่อรอบก่อนรวมแล้วตรวจไม่ผ่าน
pub(super) fn recheck(w: &Work, parts: &mut Parts) -> Result<(), Halt> {
    let deep = parts.in_doubt();
    if deep {
        w.meter.show("กำลังตรวจท่อนที่เก็บไว้", 0.0, 0.0, None, 0);
    }
    parts
        .drop_bad(|file, frames| {
            if deep {
                decodes(w, file, frames)
            } else {
                Some(true)
            }
        })
        .map_err(Halt::Unfit)?;
    if (w.cx.stop)() {
        return Err(Halt::Problem(w.stopped()));
    }
    Ok(())
}

/// ถอดได้ครบทุกเฟรมโดยไม่มีข้อผิดพลาด · ถูกหยุดกลางทางยังไม่รู้ ได้ None
fn decodes(w: &Work, file: &Path, frames: u64) -> Option<bool> {
    let mut args = head();
    args.extend(["-i".into(), file.to_string_lossy().to_string()]);
    args.extend(words("-map 0:V:0 -fps_mode passthrough -f null -"));
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let mut got = Progress::default();
    let ran = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, &mut |l| {
        got.read(l);
    });
    match ran {
        Ok(End::Done(log)) => Some(log.error_count == 0 && got.frame == frames),
        Ok(End::Cancelled) => None,
        _ => Some(false),
    }
}

/// รายการท่อนที่ ffmpeg อ่าน · ความยาวนับเป็นช่องของเฟรมเรตแล้วค่อยเป็นวินาที ท่อนที่มีเฟรมขาดจึงยังเริ่มตรงเวลา
fn list(parts: &Parts, rate: Rational) -> String {
    let fps = rate.fps().max(1.0);
    let first = parts.piece(0).from;
    let micros = |at: f64| ((at - first) * fps).round() / fps * 1e6;
    let mut text = String::from("ffconcat version 1.0\n");
    for n in 0..parts.len() {
        let [from, to] = parts.span(n, fps);
        let secs = (micros(to).round() - micros(from).round()) / 1e6;
        // เครื่องหมาย ' ในชื่อโฟลเดอร์ต้องปิดคำก่อน
        let path = parts.file(n).to_string_lossy().replace('\'', r"'\''");
        let _ = write!(text, "file '{path}'\nduration {secs:.6}\n");
    }
    text
}

/// ต่อไม่ผ่าน · ครั้งแรกให้ลองใหม่ ท่อนที่ทำมาอาจมีตัวเสีย · ท่อนดีหมดแล้วยังไม่ผ่าน ลองกี่ครั้งก็เหมือนเดิม ทำรวดเดียวแทน
/// ไดรฟ์เต็มหรือหลุดไม่ใช่ความผิดของท่อน เก็บไว้เสมอ
fn failed(w: &Work, parts: &mut Parts, out: &Path, why: ApplyProblem) -> Halt {
    let _ = std::fs::remove_file(out);
    if is_away(out) || free_space(w.scratch.dir()) < parts.kept().bytes {
        return Halt::Problem(why);
    }
    if parts.stumbled() {
        return Halt::Unfit(why.detail.into_iter().next().unwrap_or(why.title));
    }
    parts.stumble();
    let mut why = why;
    let next = "ลองใหม่ได้ โปรแกรมจะตรวจทุกท่อนก่อน ถ้ายังต่อไม่ได้จะทำรวดเดียวให้";
    why.detail.insert(1.min(why.detail.len()), next.into());
    Halt::Problem(why)
}

/// ไฟล์ภาพทั้งเรื่องในโฟลเดอร์ชั่วคราวของงาน · เฟรมไม่ครบไม่ส่งต่อ
pub(super) fn join(
    w: &Work,
    parts: &mut Parts,
    commands: &mut Vec<String>,
) -> Result<PathBuf, Halt> {
    let (ext, muxer) = w.video.stage_box();
    let made = || -> Result<(PathBuf, PathBuf), String> {
        let names = w.scratch.file("partial-parts.txt")?;
        std::fs::write(&names, list(parts, w.src.video.rate))
            .map_err(|e| format!("เขียนรายการท่อนไม่ได้ {e}"))?;
        Ok((names, w.scratch.file(&format!("partial-video.{ext}"))?))
    };
    let (names, out) = made().map_err(|e| bad(w, e))?;
    let mut args = head();
    args.extend(words("-f concat -safe 0 -i"));
    args.push(names.to_string_lossy().to_string());
    args.extend(words("-map 0:v:0 -c copy -map_metadata -1"));
    if w.video.apple_tag() {
        args.extend(words("-tag:v hvc1"));
    }
    args.extend(["-f".into(), muxer.into()]);
    args.push(out.to_string_lossy().to_string());
    commands.push(w.readable("ffmpeg", &args));
    let phase = "กำลังต่อท่อน";
    w.meter.show(phase, 0.0, 0.0, None, 0);
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let mut got = Progress::default();
    let end = proc::run(w.cx, w.scratch.cwd(), "ffmpeg", &os, &mut |l| {
        if got.read(l) {
            w.meter.show(phase, 0.0, 0.0, None, got.bytes);
        }
    });
    match end.map_err(|e| bad(w, e))? {
        End::Done(_) => {}
        End::Cancelled => return Err(w.stopped().into()),
        End::Failed(why) => return Err(failed(w, parts, &out, bad(w, why.line()))),
    }
    match miscounted(w, parts, &out)? {
        None => Ok(out),
        Some(why) => Err(failed(w, parts, &out, why)),
    }
}

/// จำนวนเฟรมหรือเวลาของเฟรมในไฟล์ที่ต่อแล้วไม่ครบ
fn miscounted(w: &Work, parts: &Parts, out: &Path) -> Result<Option<ApplyProblem>, ApplyProblem> {
    let (frames, want) = (
        count_packets(w.cx.tools, out).map_err(|e| bad(w, e))?,
        parts.frames(),
    );
    if frames != want {
        let [got, all] = [frames, want].map(count_text);
        return Ok(Some(fail(
            "verify",
            "จำนวนเฟรมไม่ครบ",
            vec![
                format!("ต่อท่อนแล้วได้ {got} เฟรม ต้นฉบับมี {all} เฟรม"),
                w.untouched.into(),
            ],
        )));
    }
    let times = count_times(w.cx.tools, out).map_err(|e| bad(w, e))?;
    if times != want {
        let [got, all] = [times, want].map(count_text);
        let why = format!("ต่อท่อนแล้วเหลือเวลาของเฟรม {got} จาก {all} เฟรม ภาพจะไม่ตรงเสียง");
        return Ok(Some(fail(
            "verify",
            "เวลาของเฟรมไม่ครบ",
            vec![why, w.untouched.into()],
        )));
    }
    Ok(None)
}

#[cfg(test)]
#[path = "join_tests.rs"]
mod tests;
