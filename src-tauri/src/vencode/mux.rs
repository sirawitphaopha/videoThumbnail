//! ขั้นรวมไฟล์ของงาน encode ภาพที่เพิ่งเข้ารหัสกับเสียง ซับ บท ฟอนต์ ปกจากต้นทาง (BUGS ข้อ 1068)
//! MKV ใช้ mkvmerge ของจากต้นทางติดมาครบเองทั้งชื่อแทร็ก ภาษา ป้าย และแท็ก · กล่องอื่นใช้ ffmpeg แบบคัดลอก
//! 🔴 เวลาเริ่มของภาพเทียบเสียงต้องเท่าต้นฉบับ ไฟล์ที่ภาพเริ่มช้ากว่าเสียงมีจริง · ทุกไฟล์ที่เอามารวมมีระยะเลื่อนของตัวเอง คิดจากเวลาที่วัดได้
use crate::app::finish::Trouble;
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
use crate::merge::film_fonts::{Depth, film_fonts};
use crate::vencode::choice::RateMode;
use crate::vencode::text::size_of;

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
    /// ฟอนต์ที่ซับ ASS เรียกแต่ต้นฉบับไม่ได้แนบมา (BUGS ข้อ 1509)
    pub fonts: Vec<PathBuf>,
}

impl Extras {
    pub fn gather(w: &Work) -> Result<Self, ApplyProblem> {
        let to_mkv = w.video.container.id == "mkv";
        let own = if to_mkv && w.src.is_mkv() {
            Some(MkvIds::read(w).map_err(|e| bad(w, e))?)
        } else {
            None
        };
        Ok(Self {
            cover: cover_file(w).map_err(|e| bad(w, e))?,
            fonts: own.as_ref().map_or_else(Vec::new, |o| lacking_fonts(w, o)),
            own,
        })
    }

    pub fn bytes(&self, w: &Work) -> u64 {
        let cover = self.cover.as_ref().map_or(0, |(p, _)| size_of(p));
        let fonts: u64 = self.fonts.iter().map(|p| size_of(p)).sum();
        cover + fonts + self.own.as_ref().map_or(0, |o| o.attached_bytes(w))
    }
}

/// ฟอนต์ที่ฝังเพิ่มเองกินขนาดไฟล์ที่ตั้งไว้ได้ไม่เกินหนึ่งในยี่สิบ · ไม่ได้ตั้งขนาดไม่จำกัด
fn font_room(w: &Work) -> f64 {
    let rate = &w.spec.video.rate;
    if rate.mode == RateMode::Size {
        rate.size_mb * 1e6 / 20.0
    } else {
        f64::INFINITY
    }
}

/// ฟอนต์ที่ต้องฝังเพิ่ม เครื่องอื่นที่ไม่มีฟอนต์นี้จะได้เห็นซับหน้าตาเดียวกัน
/// หาไม่ได้ไม่ทำให้งานล้ม บอกในผลว่าฟอนต์ไหนไม่ได้ไปด้วย
fn lacking_fonts(w: &Work, own: &MkvIds) -> Vec<PathBuf> {
    let subs = own.styled_subs(w);
    if !w.spec.fonts || subs.is_empty() {
        return vec![];
    }
    let movie = Path::new(&w.src.path);
    let found = match film_fonts(w.cx.tools, w.cx.work, movie, &subs, Depth::Whole, w.cx.stop) {
        Ok(found) => found,
        Err(why) => {
            w.note(format!("ไม่รู้ว่าซับ ASS ขาดฟอนต์ไหน {why}"));
            return vec![];
        }
    };
    let (mut files, mut lost): (Vec<PathBuf>, Vec<String>) = (vec![], vec![]);
    for hit in found.into_iter().flat_map(|t| t.fonts) {
        match hit.file.map(PathBuf::from) {
            Some(f) if !files.contains(&f) => files.push(f),
            None if !lost.contains(&hit.name) => lost.push(hit.name),
            _ => {}
        }
    }
    // ตั้งขนาดไฟล์ไว้ ฟอนต์ใหญ่กินที่ของภาพ ฟอนต์จีนญี่ปุ่นตัวเดียวถึง 20 MB (BUGS ข้อ 1511)
    let bytes: u64 = files.iter().map(|p| size_of(p)).sum();
    if bytes as f64 > font_room(w) {
        w.note(format!(
            "ไม่ได้ฝังฟอนต์ที่ซับ ASS ใช้เพิ่ม {} ไฟล์ ขนาดรวม {:.1} MB กินขนาดไฟล์ที่ตั้งไว้มากเกินไป",
            files.len(),
            bytes as f64 / 1e6
        ));
        files.clear();
    }
    if !files.is_empty() {
        w.note(format!(
            "ฝังฟอนต์ที่ซับ ASS ใช้เพิ่มให้ {} ไฟล์ ต้นฉบับไม่ได้แนบมา",
            files.len()
        ));
    }
    if !lost.is_empty() {
        w.note(format!(
            "ซับ ASS ใช้ฟอนต์ {} ซึ่งไม่มีในไฟล์และไม่มีในเครื่องนี้ โปรแกรมเล่นจะใช้ฟอนต์อื่นแทน",
            lost.join(" และ ")
        ));
    }
    files
}

fn bad(w: &Work, why: impl Into<String>) -> ApplyProblem {
    fail(
        Trouble::Tool,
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
    let mut prog = Progress::default();
    let end = proc::run(w.cx, w.scratch.cwd(), tool, &args, &mut |l| {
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
        End::Clean(_) => {}
        End::Flawed(log) => w.note_errors("รวมไฟล์", &log),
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
    let mut a = head();
    a.push("-copyts".into());
    a.extend(inputs(w, p, shift));
    let (maps, tags) = chosen(w, p);
    a.extend(words("-map 0:v:0"));
    a.extend(maps);
    let c = w.video.container;
    let chapters = w.spec.chapters && c.chapters && (w.video.cut.is_none() || p.rest.prepared);
    a.extend(words("-map_metadata 1 -map_chapters"));
    a.push(if chapters { "1" } else { "-1" }.into());
    a.extend(words("-c copy"));
    a.extend(tags);
    let muxer = labels(w, &mut a);
    a.extend(["-f".into(), muxer.into(), out.to_string_lossy().to_string()]);
    a
}

/// ไฟล์เข้าตามลำดับ ภาพ ของที่เหลือจากต้นฉบับ เสียงที่แปลงทีละแทร็ก ปก แล้วต้นทางซ้ำสำหรับแทร็กคัดลอกที่เลื่อนเวลา
/// เวลาตั้งได้ทีละไฟล์ ไม่ใช่ทีละแทร็ก · chosen นับเลขไฟล์ตามลำดับนี้
fn inputs(w: &Work, p: &Parts, shift: f64) -> Vec<String> {
    let sounds = p.sounds.iter().map(|s| (s.shift, &*s.path));
    let cover = p.extras.cover.iter().map(|(path, _)| (0.0, &**path));
    let delays = w.tracks.copied_delays();
    let own = delays.map(|delay| (p.rest.shift + delay, &*p.rest.path));
    [(shift, p.video), (p.rest.shift, &*p.rest.path)]
        .into_iter()
        .chain(sounds)
        .chain(cover)
        .chain(own)
        .flat_map(|(shift, path): (f64, &Path)| {
            let path = path.to_string_lossy().to_string();
            ["-itsoffset".into(), seconds(shift), "-i".into(), path]
        })
        .collect()
}

/// แทร็กที่เลือกจากไฟล์เข้า กับป้ายของแทร็กพวกนั้น
fn chosen(w: &Work, p: &Parts) -> (Vec<String>, Vec<String>) {
    let cover = p.extras.cover.is_some();
    let (mut maps, mut tags) = (vec![], vec![]);
    // ไฟล์ต้นทางซ้ำไฟล์ถัดไป อยู่หลังเสียงที่แปลงกับปก
    let mut own = p.sounds.len() + 2 + usize::from(cover);
    let mut copied = |stream: u64, delay: f64| {
        let from = if delay == 0.0 {
            1
        } else {
            own += 1;
            own - 1
        };
        format!("{from}:{}", p.rest.input(stream).1)
    };
    let mut converted = 2..;
    for (i, t) in w.tracks.audio.iter().enumerate() {
        let from = if t.convert.is_some() {
            format!("{}:a:0", converted.next().unwrap_or_default())
        } else {
            copied(t.src.stream, t.delay)
        };
        maps.extend(["-map".into(), from]);
        tags.extend(tag_args('a', i, &t.src.tag, &t.title, t.default));
    }
    for (i, s) in w.tracks.subs.iter().enumerate() {
        maps.extend(["-map".into(), copied(s.src.stream, s.delay)]);
        tags.extend([format!("-c:s:{i}"), s.codec.into()]);
        tags.extend(tag_args('s', i, &s.tag, &s.tag.title, s.tag.default));
    }
    if cover {
        maps.extend(["-map".into(), format!("{}:v:0", p.sounds.len() + 2)]);
        tags.extend(words("-disposition:v:1 attached_pic"));
    }
    (maps, tags)
}

/// ป้ายของแทร็กภาพกับของกล่อง · คืนชื่อตัวเขียนกล่องที่ใช้จริง
fn labels(w: &Work, a: &mut Vec<String>) -> &'static str {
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
    let c = w.video.container;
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
    muxer
}

#[cfg(test)]
#[path = "mux_tests.rs"]
mod tests;
