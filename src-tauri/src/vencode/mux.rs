//! ขั้นรวมไฟล์ของงาน encode ภาพที่เพิ่งเข้ารหัสกับเสียง ซับ บท ฟอนต์ ปกจากต้นทาง (BUGS ข้อ 1068)
//! MKV ใช้ mkvmerge ของจากต้นทางติดมาครบเองทั้งชื่อแทร็ก ภาษา ป้าย และแท็ก · กล่องอื่นใช้ ffmpeg แบบคัดลอก
//! 🔴 เวลาเริ่มของภาพเทียบเสียงต้องเท่าต้นฉบับ ไฟล์ที่ภาพเริ่มช้ากว่าเสียงมีจริง · ทุกไฟล์ที่เอามารวมมีระยะเลื่อนของตัวเอง คิดจากเวลาที่วัดได้
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use super::args::{head, words};
use super::dynamic::plan;
use super::mux_mkv::{MkvIds, mkv_args};
use super::proc::{self, End, Progress};
use super::rest::{Rest, tag_args};
use super::run::Work;
use super::sound::Sound;
use super::source::{PROBE_TIMEOUT, frame_from};
use super::timing::first_shown;
use crate::app::finish::{ApplyProblem, fail};
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};

/// ของทุกชิ้นที่จะรวม
pub struct Parts<'a> {
    pub video: &'a Path,
    pub rest: &'a Rest,
    pub sounds: &'a [Sound],
    pub extras: &'a Extras,
}

/// ปกกับไฟล์แนบ หาไว้ก่อนเข้ารหัสภาพ โหมดตั้งขนาดต้องหักขนาดของพวกนี้ด้วย
#[derive(Default)]
pub struct Extras {
    /// รูปปกที่ดึงออกมาแล้ว กับชนิดไฟล์
    pub cover: Option<(PathBuf, &'static str)>,
    /// แทร็กกับไฟล์แนบของต้นทางที่เป็น MKV
    pub own: Option<MkvIds>,
}

impl Extras {
    pub fn gather(w: &Work) -> Result<Self, ApplyProblem> {
        let to_mkv = w.video.container.id == "mkv";
        Ok(Self {
            cover: cover_file(w).map_err(|e| bad(w, e))?,
            own: if to_mkv && w.src.is_mkv() {
                Some(MkvIds::read(w).map_err(|e| bad(w, e))?)
            } else {
                None
            },
        })
    }

    pub fn bytes(&self, w: &Work) -> u64 {
        let cover = self
            .cover
            .as_ref()
            .map_or(0, |(p, _)| std::fs::metadata(p).map_or(0, |m| m.len()));
        cover + self.own.as_ref().map_or(0, |o| o.attached_bytes(w))
    }
}

fn bad(w: &Work, why: impl Into<String>) -> ApplyProblem {
    fail(
        "tool",
        "รวมไฟล์ไม่สำเร็จ",
        vec![why.into(), w.untouched.into()],
    )
}

/// ไฟล์ภาพต้องเลื่อนไปเท่าไหร่ ให้เฟรมแรกอยู่ที่เวลาเดียวกับในต้นฉบับ
fn video_shift(w: &Work, p: &Parts) -> Result<f64, String> {
    let start = first_shown(w.cx.tools, p.video)?;
    let v = &w.src.video;
    let at = if let Some([from, _]) = w.video.cut {
        let start = w.src.start;
        let near = (from - 0.3 / v.fps.max(1.0)).max(0.0);
        frame_from(w.cx.tools, Path::new(&w.src.path), start, near)?
            .map_or(0.0, |f| (f.time - start - from).max(0.0))
    } else if p.rest.prepared || !(w.src.is_mkv() && w.video.container.id == "mkv") {
        v.first - w.src.start
    } else {
        v.first
    };
    Ok(at - start)
}

pub fn run(w: &Work, p: &Parts, commands: &mut Vec<String>) -> Result<PathBuf, ApplyProblem> {
    let name = format!("partial-out.{}", w.video.container.ext);
    let out = w.scratch.file(&name).map_err(|e| bad(w, e))?;
    let shift = video_shift(w, p).map_err(|e| bad(w, e))?;
    let (tool, args) = if w.video.container.id == "mkv" {
        ("mkvmerge", mkv_args(w, p, shift, &out))
    } else {
        ("ffmpeg", ffmpeg_args(w, p, shift, &out))
    };
    commands.push(w.readable(tool, &args));
    let phase = "กำลังรวมไฟล์";
    w.meter.show(phase, w.meter.mux, 0.0, None, 0);
    let os: Vec<OsString> = args.into_iter().map(OsString::from).collect();
    let mut prog = Progress::default();
    let end = proc::run(w.cx, w.scratch.cwd(), tool, &os, &mut |l| {
        if let Some(pct) = l.strip_prefix("#GUI#progress ") {
            let pct = pct.trim_end_matches('%').parse::<f64>().unwrap_or(0.0);
            w.meter.show(phase, w.meter.mux, pct / 100.0, None, 0);
        } else if prog.read(l) {
            let part = prog.secs / w.secs.max(0.1);
            w.meter.show(phase, w.meter.mux, part, None, prog.bytes);
        }
    })
    .map_err(|e| bad(w, e))?;
    match end {
        End::Done(log) => w.note_errors("รวมไฟล์", &log),
        End::Cancelled => return Err(w.stopped()),
        End::Failed(why) => return Err(bad(w, why.line())),
    }
    w.meter.finish(w.meter.mux);
    Ok(out)
}

/// ปกเป็นไฟล์รูป ที่อยู่กับชนิด · MKV ไป MKV ไม่ต้องดึง ไฟล์แนบตามไปเองพร้อมชื่อเดิมทุกรูป
fn cover_file(w: &Work) -> Result<Option<(PathBuf, &'static str)>, String> {
    let c = w.video.container;
    let same = c.id == "mkv" && w.src.is_mkv();
    let Some((stream, codec)) = w
        .src
        .cover_stream
        .as_ref()
        .filter(|_| w.spec.cover && c.cover && !same)
    else {
        return Ok(None);
    };
    let (ext, mime) = match codec.as_str() {
        "mjpeg" => ("jpg", "image/jpeg"),
        "png" => ("png", "image/png"),
        other => {
            w.note(format!(
                "รูปปกเป็น {} ซึ่งใส่ต่อไม่ได้ ไฟล์ใหม่ไม่มีปก",
                other.to_uppercase()
            ));
            return Ok(None);
        }
    };
    let out = w.scratch.file(&format!("partial-cover.{ext}"))?;
    let map = format!("0:{stream}");
    let args: Vec<OsString> = ["-v", "error", "-nostdin", "-n", "-i"]
        .iter()
        .map(OsString::from)
        .chain([OsString::from(&w.src.path)])
        .chain(
            [
                "-map",
                &map,
                "-c",
                "copy",
                "-frames:v",
                "1",
                "-f",
                "image2",
                "-update",
                "1",
            ]
            .iter()
            .map(OsString::from),
        )
        .chain([out.clone().into_os_string()])
        .collect();
    let r = run_tool_timeout(w.cx.tools, "ffmpeg", &args, PROBE_TIMEOUT)?;
    if !tool_succeeded("ffmpeg", &r.status) || !out.exists() {
        w.note(format!(
            "ดึงรูปปกจากต้นฉบับไม่ได้ {}",
            output_fail("ffmpeg", &r, false)
        ));
        return Ok(None);
    }
    Ok(Some((out, mime)))
}

fn seconds(shift: f64) -> String {
    format!("{shift:.6}")
}

/// กล่องอื่นที่ไม่ใช่ MKV · -copyts ให้เวลาของทุกไฟล์เป็นเวลาจริงในไฟล์ แล้วเลื่อนเองทีละไฟล์
fn ffmpeg_args(w: &Work, p: &Parts, shift: f64, out: &Path) -> Vec<String> {
    let cover = p.extras.cover.as_ref();
    let c = w.video.container;
    let mut a = head();
    a.push("-copyts".into());
    let mut input = |shift: f64, path: &Path| {
        a.extend(["-itsoffset".into(), seconds(shift)]);
        a.extend(["-i".into(), path.to_string_lossy().to_string()]);
    };
    input(shift, p.video);
    input(p.rest.shift, &p.rest.path);
    for s in p.sounds {
        input(s.shift, &s.path);
    }
    if let Some((path, _)) = cover {
        input(0.0, path);
    }
    for delay in w.tracks.copied_delays() {
        input(p.rest.shift + delay, &p.rest.path);
    }
    let mut tags = vec![];
    a.extend(words("-map 0:v:0"));
    let mut n = 0;
    // แทร็กคัดลอกที่เลื่อนเวลาอ่านต้นทางอีกทาง เวลาตั้งได้ทีละไฟล์ ไม่ใช่ทีละแทร็ก
    let mut own = p.sounds.len() + 2 + usize::from(cover.is_some());
    let mut copied = |stream: u64, delay: f64| {
        let from = if delay == 0.0 {
            1
        } else {
            own += 1;
            own - 1
        };
        [
            "-map".to_string(),
            format!("{from}:{}", p.rest.input(stream).1),
        ]
    };
    for (i, t) in w.tracks.audio.iter().enumerate() {
        if t.convert.is_some() {
            a.extend(["-map".into(), format!("{}:a:0", n + 2)]);
            n += 1;
        } else {
            a.extend(copied(t.src.stream, t.delay));
        }
        tags.extend(tag_args('a', i, &t.src.tag, &t.title, t.default));
    }
    for (i, s) in w.tracks.subs.iter().enumerate() {
        a.extend(copied(s.src.stream, s.delay));
        tags.extend([format!("-c:s:{i}"), s.codec.into()]);
        tags.extend(tag_args('s', i, &s.tag, &s.tag.title, s.tag.default));
    }
    if cover.is_some() {
        a.extend(["-map".into(), format!("{}:v:0", p.sounds.len() + 2)]);
        tags.extend(words("-disposition:v:1 attached_pic"));
    }
    let chapters = w.spec.chapters && c.chapters && (w.video.cut.is_none() || p.rest.prepared);
    a.extend(words("-map_metadata 1 -map_chapters"));
    a.push(if chapters { "1" } else { "-1" }.into());
    a.extend(words("-c copy"));
    a.extend(tags);
    let v = &w.src.video.tag;
    a.extend(["-metadata:s:v:0".into(), format!("language={}", v.lang)]);
    a.extend(["-metadata:s:v:0".into(), format!("title={}", v.title)]);
    let dolby = &w.src.video.dv;
    let kept = plan::wanted(w.video).dv.is_some() || w.video.codec.is_copy();
    if w.video.apple_tag() {
        // ภาพสีเฉพาะของ Dolby ใช้อีกชื่อ เครื่องที่ไม่มี Dolby Vision จะได้ไม่เปิดเป็นสีเพี้ยน
        let own = kept && plan::own_colors(dolby);
        a.extend(words(if own {
            "-tag:v:0 dvh1"
        } else {
            "-tag:v:0 hvc1"
        }));
    }
    let mut muxer = c.muxer;
    if (kept && !dolby.is_empty()) || w.video.view.any() {
        // ไม่บอก ffmpeg จะไม่จดโปรไฟล์ Dolby Vision กับป้ายสามมิติในหัวไฟล์
        a.extend(words("-strict unofficial"));
        if c.id == "mov" {
            // ตัวเขียน mov ของ ffmpeg ทิ้งป้ายพวกนี้โดยไม่เตือน ใช้ตัวเขียน mp4 แล้วบอกยี่ห้อไฟล์เป็น QuickTime
            muxer = "mp4";
            a.extend(["-brand".into(), "qt  ".into()]);
        }
    }
    if matches!(c.id, "mp4" | "mov") {
        // สารบัญอยู่หัวไฟล์ เว็บกับทีวีเริ่มเล่นได้โดยไม่ต้องโหลดทั้งไฟล์
        a.extend(words("-movflags +faststart"));
    }
    a.extend(["-f".into(), muxer.into(), out.to_string_lossy().to_string()]);
    a
}

#[cfg(test)]
#[path = "mux_tests.rs"]
mod tests;
