//! คัดลอกเรื่องที่เลือกจากแผ่นเป็น MKV ไม่เข้ารหัสใหม่ ภาษา บท และซับมาครบ (BUGS ข้อ 1170)
//! Blu-ray ใช้ mkvmerge กับรายการเล่น · DVD ใช้ ffmpeg เสียง PCM ของแผ่นเก็บเรียงแบบที่ MKV ไม่รับ เปลี่ยนการเรียงโดยไม่เสียคุณภาพ
//! 🔴 หยุดหรือล้มกลางทางไม่เหลือไฟล์ทำค้าง ไม่ทับไฟล์ที่มีอยู่
use crate::app::finish::Trouble;
use std::collections::HashSet;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;

use super::titles::{dvd_input, dvd_json, playlist_file};
use super::{DiscKind, Place, holes, playlist};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::media::check::fmt_time;
use crate::vencode::args::{head, words};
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

/// ไฟล์ที่ได้ กับเรื่องที่ควรรู้
#[derive(Debug, Serialize)]
pub struct Copied {
    pub path: PathBuf,
    pub notes: Vec<String>,
}

/// จุดที่เครื่องมือบ่นระหว่างอ่านแผ่น · แผ่นมีรอยแล้วความยาวยังครบได้ เดิมบอกว่าสำเร็จเฉย ๆ (AUDIT encode ข้อ 38)
#[derive(Default)]
struct Scars {
    count: u64,
    first: String,
}

impl Scars {
    fn add(&mut self, count: u64, said: &str) {
        if self.count == 0 {
            self.first = said.trim().chars().take(160).collect();
        }
        self.count += count;
    }

    fn note(&self) -> Option<String> {
        (self.count > 0).then(|| {
            format!(
                "แผ่นมีจุดที่อ่านแล้วไม่เรียบร้อย {} จุด ภาพหรือเสียงช่วงนั้นอาจเสีย เช็ดแผ่นแล้วคัดลอกใหม่ได้ จุดแรกคือ {}",
                self.count, self.first
            )
        })
    }
}

fn bad(why: String) -> ApplyProblem {
    fail(
        Trouble::Tool,
        "คัดลอกจากแผ่นไม่สำเร็จ",
        vec![why, UNTOUCHED.into()],
    )
}

pub fn copy(cx: &Ctx, place: &Place, pick: &Pick) -> Result<Copied, ApplyProblem> {
    // เดิมรู้ว่าชื่อใช้ไม่ได้ตอนคัดลอกครบทั้งแผ่นแล้ว ไฟล์ที่ได้ถูกลบทิ้ง (AUDIT encode ข้อ 86)
    run::good_name(pick.dir, pick.name).map_err(bad)?;
    std::fs::create_dir_all(pick.dir)
        .map_err(|_| bad(format!("เปิดโฟลเดอร์เก็บไฟล์ไม่ได้ {}", pick.dir.display())))?;
    run::check_space(room(place, pick), pick.dir, UNTOUCHED)?;
    let scratch = Scratch::new(pick.dir, pick.name, cx.work).map_err(bad)?;
    let out = scratch.file("partial-disc.mkv").map_err(bad)?;
    let (tool, args) = match place.kind {
        DiscKind::Bluray => ("mkvmerge", bluray(place, pick.id, &out)),
        DiscKind::Dvd => ("ffmpeg", dvd(cx, place, pick.id, &out).map_err(bad)?),
    };
    let (mut prog, mut scars) = (Progress::default(), Scars::default());
    let show = |part: f64| {
        (cx.emit)(Step {
            phase: "กำลังคัดลอกจากแผ่น".into(),
            pct: part.clamp(0.0, 1.0) * 100.0,
            ..Step::default()
        });
    };
    let clips = clips(place, pick.id);
    let over = AtomicBool::new(false);
    let halted = || over.load(Ordering::SeqCst) || (cx.stop)();
    let mut heard = |line: &str| {
        if let Some(pct) = line.strip_prefix("#GUI#progress ") {
            show(pct.trim_end_matches('%').parse::<f64>().unwrap_or(0.0) / 100.0);
        } else if let Some(said) = line.strip_prefix("#GUI#warning ") {
            scars.add(1, said);
        } else if prog.read(line) {
            show(prog.secs / pick.seconds.max(1.0));
        }
    };
    let (end, holes) = std::thread::scope(|s| {
        let scan = s.spawn(|| holes::scan(&clips, &halted));
        let end = proc::run(cx, scratch.cwd(), tool, &args, &mut heard);
        if !matches!(end, Ok(End::Clean(_) | End::Flawed(_))) {
            over.store(true, Ordering::SeqCst);
        }
        (end, scan.join().unwrap_or_default())
    });
    if holes.count > 0 {
        let at = fmt_time(holes.first * pick.seconds);
        scars.add(holes.count, &format!("ข้อมูลเสียราว {at} ของเรื่อง"));
    }
    match end.map_err(bad)? {
        End::Clean(_) => {}
        End::Flawed(log) => {
            let causes = log.causes();
            scars.add(log.error_count, causes.first().map_or("", String::as_str));
        }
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
    Ok(Copied {
        path: run::settle(&out, pick.dir, pick.name, "mkv").map_err(bad)?,
        notes: scars.note().into_iter().collect(),
    })
}

/// DVD ส่งข้อมูลได้ไม่เกินเท่านี้ ไบต์ต่อวินาที
const DVD_SPEED: f64 = 10.08e6 / 8.0;

/// ที่ที่ต้องใช้ ไบต์ · Blu-ray คือคลิปของเรื่องนี้ DVD คิดจากความยาวแต่ไม่เกินทั้งแผ่น
/// เดิมไม่ถามก่อน แผ่น 50 GB ทำไดรฟ์เต็มแล้วงานอื่นล้มไปด้วย (AUDIT encode ข้อ 39)
fn room(place: &Place, pick: &Pick) -> u64 {
    let size = |file: &Path| std::fs::metadata(file).map_or(0, |m| m.len());
    match place.kind {
        DiscKind::Bluray => clips(place, pick.id).iter().map(|clip| size(clip)).sum(),
        DiscKind::Dvd => {
            let files = std::fs::read_dir(place.root.join("VIDEO_TS"));
            let whole: u64 = files
                .into_iter()
                .flatten()
                .flatten()
                .map(|f| size(&f.path()))
                .sum();
            whole.min((pick.seconds.max(0.0) * DVD_SPEED) as u64)
        }
    }
}

/// คลิปของเรื่องนี้เรียงตามที่เล่น เล่นซ้ำนับครั้งเดียว · DVD ว่าง ใช้ข้อผิดพลาดที่ ffmpeg พิมพ์
fn clips(place: &Place, id: u32) -> Vec<PathBuf> {
    if place.kind == DiscKind::Dvd {
        return vec![];
    }
    let list = std::fs::read(playlist_file(&place.root, id));
    let clips = list.ok().and_then(|data| playlist::parse(&data));
    let stream = place.root.join("BDMV").join("STREAM");
    let mut seen = HashSet::new();
    let names = clips.into_iter().flatten().map(|clip| clip.name);
    names
        .filter(|name| seen.insert(name.clone()))
        .map(|name| stream.join(format!("{name}.m2ts")))
        .collect()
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
    let mut args: Vec<OsString> = head().into_iter().map(OsString::from).collect();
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
