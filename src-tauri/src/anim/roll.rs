//! ม้วนพักของช่วงที่จะทำ ภาพทุกเฟรมผ่านตัวกรองแล้ว ขนาดกับเฟรมเรตของไฟล์จริง เก็บแบบไม่เสียคุณภาพ (BUGS ข้อ 1113)
//! สีในม้วนเป็น BT.709 ช่วงทีวีเสมอ ขั้นถัดไปจึงไม่ต้องเดา · 🔴 gifski กับ WebP ถือว่าภาพเล็กเป็น BT.601 ปล่อยไว้แล้วสีเพี้ยนทั้งภาพ (ลองแล้ว)
//! เปิดหนังตรงเวลาด้วยตัวกลาง video/seek.rs ไฟล์ .ts กระโดดตรง ๆ แล้วภาพเลยจุดที่ขอโดยไม่บอก
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use super::plan::Plan;
use super::sizing::Size;
use super::{Miss, comma};
use crate::app::outfile::{drive_letter, fmt_gb, free_space};
use crate::grab::hdr::{ColorInfo, guess_matrix};
use crate::vencode::args::words;
use crate::vencode::args::{VideoJob, head};
use crate::vencode::proc::{self, End, Log, Progress};
use crate::vencode::scratch::Scratch;
use crate::vencode::source::VideoTrack;
use crate::vencode::timing::Rational;
use crate::vencode::{Ctx, look, setup};
use crate::video::seek::open_at;

/// เริ่มก่อนเฟรมแรกเท่านี้ของเฟรม เฟรมที่ขอไม่หลุดเพราะการปัดเศษ
const EARLY: f64 = 0.25;

pub struct Roll {
    pub file: PathBuf,
    pub frames: u64,
    pub rate: Rational,
    pub size: Size,
    /// ตัวถอดบ่นว่าภาพเสียกี่ครั้ง จำนวนเฟรมครบแต่ภาพอาจแตก (BUGS ข้อ 1526)
    pub flaws: u64,
    /// ลบทั้งโฟลเดอร์เมื่อเลิกใช้ม้วน · อยู่ใน Mutex เพราะม้วนที่จำไว้ใช้ข้ามเธรด
    _home: Mutex<Scratch>,
}

/// ไบต์ต่อเฟรมแบบไม่บีบ
pub fn raw_bytes(size: Size, pix: &str) -> u64 {
    let halves = match pix {
        "yuv444p" | "rgb24" | "yuv420p10le" => 6,
        "bgra" => 8,
        _ => 3,
    };
    size.dots() * halves / 2
}

/// ถ่ายช่วงของหนังลงม้วน · beside โฟลเดอร์ที่จะวางของชั่วคราว done ได้ 0 ถึง 1
pub fn shoot(plan: &Plan, cx: &Ctx, beside: &Path, done: &dyn Fn(f64)) -> Result<Roll, Miss> {
    check_space(plan, beside)?;
    let scratch = Scratch::new(beside, "anim", cx.work)?;
    let mut src = (*plan.src).clone();
    look::settle_field(&mut src, &plan.job.spec.picture.filters, cx);
    let mut video = VideoJob::new(&plan.job, &src)?;
    // วัดเวลาจริงของเฟรมเฉพาะเมื่อมีตัวกรองที่ต้องรู้ ขั้นนี้เปิดหนังอ่านเพิ่มหนึ่งรอบ ราวสองวินาทีบนฮาร์ดดิสก์ (BUGS ข้อ 1358)
    let window = plan.job.cut.filter(|_| setup::needs_clock(&video));
    setup::ready(&mut video, &plan.job, cx, &scratch, window)?;
    let file = scratch.file("partial-roll.mkv")?;
    let args = command(plan, &video, &file);
    let mut progress = Progress::default();
    let end = proc::run(cx, scratch.cwd(), "ffmpeg", &args, &mut |line| {
        if progress.read(line) {
            done((progress.frame as f64 / plan.frames as f64).min(1.0));
        }
    })?;
    let log = match end {
        // หนังเสียตรงช่วงนี้ เฟรมหายนับข้างล่าง ภาพแตกบอกตอนบันทึก ตัวอย่างบนจอลองแค่ต้นช่วง
        End::Clean(log) | End::Flawed(log) => log,
        End::Cancelled => return Err(Miss::Stopped),
        End::Failed(why) => return Err(Miss::Broken(why.line())),
    };
    if torn(&log) {
        return Err(Miss::Broken(
            "อ่านไฟล์หนังต่อไม่ได้กลางทาง ไดรฟ์อาจหลุดหรือถูกถอดออก".into(),
        ));
    }
    // เศษของช่วงที่ไม่เต็มเฟรมทำให้ขาดได้หนึ่ง มากกว่านั้นคือหนังไม่มีภาพตรงนั้น
    let frames = progress.frame;
    if frames == 0 || frames + 1 < plan.frames {
        return Err(Miss::Broken(format!(
            "ถอดภาพได้ {} จาก {} เฟรม หนังอาจเสียตรงช่วงนี้หรือจบก่อนช่วงที่เลือก",
            comma(frames),
            comma(plan.frames)
        )));
    }
    Ok(Roll {
        file,
        frames,
        rate: plan.rate,
        size: plan.size,
        flaws: log.error_count,
        _home: Mutex::new(scratch),
    })
}

/// อ่านไฟล์ต่อไม่ได้กลางทาง
fn torn(log: &Log) -> bool {
    crate::app::tools::torn(log.lines().chain(&log.errors).map(String::as_str))
}

/// ม้วนบีบแบบไม่เสียคุณภาพเหลือราวครึ่ง ภาพที่มีเม็ดฟิล์มมากบีบได้น้อยกว่านั้น
fn check_space(plan: &Plan, beside: &Path) -> Result<(), Miss> {
    let need = raw_bytes(plan.size, &plan.pix) * plan.frames * 7 / 10 + (50 << 20);
    let free = free_space(beside);
    if free >= need {
        return Ok(());
    }
    Err(Miss::Broken(format!(
        "ที่ว่างในไดรฟ์ {} ไม่พอ ระหว่างทำต้องใช้ราว {} มีว่าง {}",
        drive_letter(beside),
        fmt_gb(need),
        fmt_gb(free)
    )))
}

/// จุดที่เริ่มอ่าน วินาทีนับจากต้นไฟล์
fn opening(from: f64, fps: f64) -> f64 {
    (from - EARLY / fps.max(1.0)).max(0.0)
}

fn command(plan: &Plan, video: &VideoJob, out: &Path) -> Vec<OsString> {
    let v = &video.src.video;
    let [from, to] = plan.job.cut.unwrap_or_default();
    let start = opening(from, v.fps);
    // เวลาในกราฟนับจากจุดที่เริ่มอ่าน
    let early = EARLY / v.fps.max(1.0);
    let window = [from, to].map(|at| (at - early - start).max(0.0));
    let mut args = head();
    if start > 0.0 {
        args.extend(open_at(&video.src.tools, Path::new(&video.src.path), start));
    }
    args.extend(["-i".into(), video.src.path.clone()]);
    if let Some(subs) = &video.art.images {
        args.extend(subs.input.iter().cloned());
    }
    let graph = format!(
        "[0:{}]trim=start={:.6}:end={:.6},{},{},{}[done]",
        v.stream,
        window[0],
        window[1],
        video.graph(),
        plain_color(v, video.picture().makes_sdr(), &plan.pix),
        plan.tail
    );
    args.extend([
        "-filter_complex".into(),
        graph,
        "-map".into(),
        "[done]".into(),
    ]);
    args.extend(words("-an -sn -dn -map_metadata -1 -map_chapters -1"));
    args.extend(["-frames:v".into(), plan.frames.to_string()]);
    args.extend(words(
        "-fps_mode passthrough -c:v ffv1 -level 3 -g 1 -slices 12 -f matroska",
    ));
    args.push(out.to_string_lossy().into());
    os(args)
}

/// แปลงเป็น BT.709 ช่วงทีวี · ไฟล์ที่ไม่ติดป้ายตารางสีเดาแบบเดียวกับหน้าเฟรม · บอกช่วงของค่าตรง ๆ ไม่ดูป้าย กราฟเดิมแก้ป้ายได้
fn plain_color(v: &VideoTrack, sdr: bool, pix: &str) -> String {
    let unknown = matches!(v.matrix.as_str(), "" | "unknown" | "unspecified");
    let matrix = if sdr {
        "bt709"
    } else if unknown {
        guess_matrix(&ColorInfo {
            width: v.width,
            height: v.height,
            ..ColorInfo::default()
        })
    } else {
        "auto"
    };
    let range = if v.range == "pc" && !sdr { "pc" } else { "tv" };
    format!(
        "scale=flags=accurate_rnd+full_chroma_int:in_color_matrix={matrix}:in_range={range}:out_color_matrix=bt709:out_range=tv,format={pix},setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709"
    )
}

pub(super) fn os(args: Vec<String>) -> Vec<OsString> {
    args.into_iter().map(OsString::from).collect()
}

#[cfg(test)]
#[path = "roll_part_tests.rs"]
mod tests;
