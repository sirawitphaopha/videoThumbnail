//! คัดลอกเรื่องที่เลือกจากแผ่นเป็น MKV ไม่เข้ารหัสใหม่ ภาษา บท และซับมาครบ (BUGS ข้อ 1170)
//! Blu-ray ใช้ mkvmerge กับรายการเล่น · DVD ใช้ ffmpeg เสียง PCM ของแผ่นเก็บเรียงแบบที่ MKV ไม่รับ เปลี่ยนการเรียงโดยไม่เสียคุณภาพ
//! 🔴 หยุดหรือล้มกลางทางไม่เหลือไฟล์ทำค้าง ไม่ทับไฟล์ที่มีอยู่
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use super::titles::{dvd_input, dvd_json, playlist_file};
use super::{DiscKind, Place};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::vencode::args::words;
use crate::vencode::proc::{self, End, Progress};
use crate::vencode::run;
use crate::vencode::scratch::Scratch;
use crate::vencode::source;
use crate::vencode::{Ctx, Step};

const UNTOUCHED: &str = "แผ่นไม่ถูกแตะ อ่านอย่างเดียว";

/// ความยาวที่ได้ขาดได้ไม่เกินนี้ วินาที · รายการเล่นบอกความยาวถึงเฟรมสุดท้าย ไฟล์จริงสั้นกว่าได้เล็กน้อย
const SLACK: f64 = 2.0;

pub struct Pick<'a> {
    pub id: u32,
    pub seconds: f64,
    pub dir: &'a Path,
    pub name: &'a str,
}

fn bad(why: String) -> ApplyProblem {
    fail("tool", "คัดลอกจากแผ่นไม่สำเร็จ", vec![why, UNTOUCHED.into()])
}

pub fn copy(cx: &Ctx, place: &Place, pick: &Pick) -> Result<PathBuf, ApplyProblem> {
    std::fs::create_dir_all(pick.dir)
        .map_err(|_| bad(format!("เปิดโฟลเดอร์เก็บไฟล์ไม่ได้ {}", pick.dir.display())))?;
    let scratch = Scratch::new(pick.dir, pick.name, cx.work).map_err(bad)?;
    let out = scratch.file("partial-disc.mkv").map_err(bad)?;
    let (tool, args) = match place.kind {
        DiscKind::Bluray => ("mkvmerge", bluray(place, pick.id, &out)),
        DiscKind::Dvd => ("ffmpeg", dvd(cx, place, pick.id, &out).map_err(bad)?),
    };
    let mut prog = Progress::default();
    let show = |part: f64| {
        (cx.emit)(Step {
            phase: "กำลังคัดลอกจากแผ่น".into(),
            pct: part.clamp(0.0, 1.0) * 100.0,
            ..Step::default()
        });
    };
    let end = proc::run(cx, scratch.cwd(), tool, &args, &mut |line| {
        if let Some(pct) = line.strip_prefix("#GUI#progress ") {
            show(pct.trim_end_matches('%').parse::<f64>().unwrap_or(0.0) / 100.0);
        } else if prog.read(line) {
            show(prog.secs / pick.seconds.max(1.0));
        }
    });
    match end.map_err(bad)? {
        End::Done(_) => {}
        End::Cancelled => return Err(cancelled(UNTOUCHED, Some(scratch.dir()))),
        End::Failed(why) => return Err(bad(why.line())),
    }
    let made = source::read(cx.tools, &out).map_err(bad)?;
    if made.duration + SLACK < pick.seconds {
        return Err(bad(format!(
            "ได้มาแค่ {:.0} จาก {:.0} วินาที แผ่นอาจอ่านไม่ได้บางช่วง",
            made.duration, pick.seconds
        )));
    }
    run::settle(&out, pick.dir, pick.name, "mkv").map_err(bad)
}

fn bluray(place: &Place, id: u32, out: &Path) -> Vec<OsString> {
    let mut args: Vec<OsString> = words("--gui-mode --output")
        .into_iter()
        .map(OsString::from)
        .collect();
    args.extend([out.into(), playlist_file(&place.root, id).into_os_string()]);
    args
}

fn dvd(cx: &Ctx, place: &Place, id: u32, out: &Path) -> Result<Vec<OsString>, String> {
    let j = dvd_json(cx.tools, &place.root, id)?.ok_or("หาเรื่องนี้ในแผ่นไม่เจอ")?;
    let mut args: Vec<OsString> =
        words("-hide_banner -nostdin -nostats -loglevel level+info -progress pipe:1 -n")
            .into_iter()
            .map(OsString::from)
            .collect();
    args.extend(dvd_input(&place.root, id));
    args.extend(["-map", "0", "-c", "copy"].map(OsString::from));
    let sounds = j["streams"].as_array().into_iter().flatten();
    let sounds = sounds.filter(|s| s["codec_type"] == "audio");
    for (i, s) in sounds.enumerate() {
        if s["codec_name"] == "pcm_dvd" {
            let deep = s["bits_per_raw_sample"].as_str().is_some_and(|b| b != "16");
            let kind = if deep { "pcm_s24le" } else { "pcm_s16le" };
            args.extend([format!("-c:a:{i}").into(), kind.into()]);
        }
    }
    args.extend(["-f".into(), "matroska".into(), out.into()]);
    Ok(args)
}

#[cfg(test)]
#[path = "copy_tests.rs"]
mod tests;
