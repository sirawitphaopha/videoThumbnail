//! ช่วงจอดำต้นเรื่องกับท้ายเรื่อง (BUGS ข้อ 1074 · รายงานข้อ 8.2.7)
//! ดูภาพย่อจากหัวไปท้ายจนเจอเฟรมแรกที่ไม่ดำ ส่วนใหญ่เจอในวินาทีแรก · ท้ายเรื่องย้อนกลับทีละช่วง ช่วงถัดไปยาวขึ้นสี่เท่า
use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;

use super::super::args::words;
use super::{BlackEnds, FoundCrop, Search, Stop, black_level, brightness, luma};
use crate::video::seek::open_at;

/// ขนาดภาพย่อที่ใช้ดู เล็กพอให้เร็ว ใหญ่พอให้ตัวหนังสือเครดิตยังสว่าง
const W: usize = 160;
const H: usize = 90;
/// เหนือดำไม่เกินนี้ทั้งภาพคือจอดำ เทียบเป็น 8 บิต
const DARK: f64 = 12.0;
/// ดำยาวกว่านี้ไม่ใช่หัวท้ายของเรื่องแล้ว
const MOST: f64 = 600.0;
/// สั้นกว่านี้เป็นแค่จังหวะเริ่มของการค่อย ๆ สว่าง
const LEAST: f64 = 0.2;

pub(super) fn find(s: &Search, crop: Option<FoundCrop>) -> Result<BlackEnds, Stop> {
    let whole = s.src.duration;
    if whole <= 0.0 {
        return Ok(BlackEnds::default());
    }
    let start = scan(s, crop, |done| done, |dark| dark.iter().position(|d| !d))?;
    s.show(92.0);
    let end = if start >= whole.min(MOST) {
        0.0
    } else {
        let last = |dark: &[bool]| dark.iter().rev().position(|d| !d);
        scan(s, crop, |done| (whole - done).max(0.0), last)?
    };
    let clean = |v: f64| if v < LEAST { 0.0 } else { v.min(whole) };
    Ok(BlackEnds {
        start: clean(start),
        end: clean(end),
    })
}

/// ไล่ทีละช่วงจนเจอเฟรมไม่ดำ คืนความยาวที่ดำ · at บอกขอบของช่วงถัดไปเมื่อผ่านมาแล้วกี่วินาที
fn scan(
    s: &Search,
    crop: Option<FoundCrop>,
    at: impl Fn(f64) -> f64,
    bright: impl Fn(&[bool]) -> Option<usize>,
) -> Result<f64, Stop> {
    let fps = s.src.video.fps.max(1.0);
    let limit = s.src.duration.min(MOST);
    let (mut done, mut long, mut seen) = (0.0, 4.0, 0.0);
    while done < limit {
        let next = f64::min(done + long, limit);
        let (a, b) = (at(done), at(next));
        let dark = darkness(s, crop, a.min(b), (a - b).abs())?;
        if let Some(n) = bright(&dark) {
            return Ok(seen + n as f64 / fps);
        }
        // เสียงยาวกว่าภาพ ช่วงท้ายสุดไม่มีภาพเลย ไม่นับเป็นจอดำ
        if dark.is_empty() && seen > 0.0 {
            break;
        }
        seen += dark.len() as f64 / fps;
        done = next;
        long *= 4.0;
    }
    Ok(seen)
}

/// ทุกเฟรมในช่วงนี้ดำไหม
fn darkness(s: &Search, crop: Option<FoundCrop>, from: f64, long: f64) -> Result<Vec<bool>, Stop> {
    let v = &s.src.video;
    let out = s.scratch.file("partial-dark.gray")?;
    let _ = std::fs::remove_file(&out);
    let inside = crop.filter(|c| c.top + c.bottom + c.left + c.right > 0);
    let inside = inside.map_or(String::new(), |c| {
        format!(
            "crop=iw-{}:ih-{}:{}:{},",
            c.left + c.right,
            c.top + c.bottom,
            c.left,
            c.top
        )
    });
    let graph = format!("{inside}{},scale={W}:{H}:flags=area", luma(v));
    let mut args = words("-hide_banner -nostdin -loglevel level+error -n");
    if from > 0.0 {
        args.extend(open_at(&s.src.tools, Path::new(&s.src.path), from));
    }
    args.extend([
        "-t".into(),
        format!("{long:.3}"),
        "-i".into(),
        s.src.path.clone(),
    ]);
    args.extend([
        "-map".into(),
        format!("0:{}", v.stream),
        "-vf".into(),
        graph,
    ]);
    args.extend(words("-fps_mode passthrough -f rawvideo"));
    args.push(out.to_string_lossy().into());
    match s.hand().ffmpeg(&args, &mut |_| {}) {
        // ช่วงนี้ถอดไม่ได้ ไม่เดาว่าดำ
        Err(Stop::Why(_)) => return Ok(vec![]),
        made => made?,
    }
    // ช่วงดำยาวไฟล์นี้หลายร้อย MB ถือไว้ทีละเฟรม
    let mut shown = BufReader::new(File::open(&out).map_err(|e| Stop::Why(e.to_string()))?);
    let dark = black_level(v) + DARK;
    let mut frame = vec![0; W * H * if v.bits > 8 { 2 } else { 1 }];
    let mut all = vec![];
    while shown.read_exact(&mut frame).is_ok() {
        all.push(brightness(&frame, v.bits).all(|p| p <= dark));
    }
    Ok(all)
}
