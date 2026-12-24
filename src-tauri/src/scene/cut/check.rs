//! ตรวจไฟล์ที่ตัดหรือรวมก่อนปล่อย (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · จำนวนเฟรมต้องเท่ากับที่บอกบนจอ ภาพต้องเป็นเฟรมเดียวกับในหนัง
//! นับเฟรมจากแพ็กเก็ตทั้งไฟล์ ถอดภาพเฉพาะเฟรมที่ปลาย ฉากยาวจึงไม่ต้องรอถอดภาพทั้งฉาก
use std::ffi::OsString;
use std::path::Path;

use super::packets::{self, PATIENCE};
use super::{SLACK, Slice};
use crate::app::tools::{output_fail, run_tool_timeout, timed_out, tool_succeeded};
use crate::scene::shots::{HAIR, Miss};
use crate::video::seek::open_at;

/// ไฟล์ที่ตัดได้ตรงกับช่วงของหนังไหม
pub fn check(tools: &Path, film: &Path, slice: &Slice, made: &Path) -> Result<(), Miss> {
    let times = times(tools, made)?;
    let (got, want) = (times.len(), slice.count() as usize);
    if got != want {
        return Err(wrong(&format!("ไฟล์ที่ได้มี {got} เฟรม ต้องมี {want} เฟรม")));
    }
    let long = slice.last - slice.start;
    let ends = [times.first(), times.last()].map(|at| at.copied().unwrap_or(f64::NAN));
    // เขียนให้เวลาที่ไม่ใช่ตัวเลขนับเป็นผิด
    let near = |a: f64, b: f64| (a - b).abs() <= 2.0 * SLACK;
    if !(near(ends[0], 0.0) && near(ends[1], long)) {
        return Err(wrong("เวลาของเฟรมในไฟล์ที่ได้ไม่ตรงกับหนัง"));
    }
    for (name, there, here) in [
        ("แรก", slice.start, ends[0]),
        ("สุดท้าย", slice.last, ends[1]),
    ] {
        let original = of_film(tools, film, there)?;
        if prints(tools, made, here, 1)?.first() != Some(&original) {
            return Err(wrong(&format!("เฟรม{name}ของไฟล์ที่ได้ไม่ใช่เฟรมเดียวกับในหนัง")));
        }
    }
    Ok(())
}

pub fn wrong(what: &str) -> Miss {
    Miss::Broken(format!("{what} จึงไม่ปล่อยไฟล์นี้ ใช้แบบเข้ารหัสใหม่แทนได้"))
}

/// เวลาของทุกเฟรมตามลำดับที่ขึ้นจอ
pub fn times(tools: &Path, file: &Path) -> Result<Vec<f64>, Miss> {
    let read = packets::whole(tools, file)?;
    if read.untimed {
        return Err(wrong("ไฟล์ที่ได้มีเฟรมที่ไม่บอกเวลา"));
    }
    let mut times: Vec<f64> = read.packets.iter().map(|p| p.at).collect();
    times.sort_by(f64::total_cmp);
    Ok(times)
}

/// ลายนิ้วมือของเฟรมนี้ในหนัง
fn of_film(tools: &Path, film: &Path, at: f64) -> Result<String, Miss> {
    // เวลาเริ่มก่อนเฟรมนิดเดียว ปัดเศษแล้วไม่หลุดไปเฟรมถัดไป
    let open = open_at(tools, film, at - HAIR);
    let first = hashes(tools, film, open, 1)?.into_iter().next();
    first.ok_or_else(|| Miss::Broken("ถอดภาพจากหนังมาเทียบไม่ได้".into()))
}

/// ลายนิ้วมือของภาพ count เฟรมในไฟล์ที่เพิ่งทำ ตามลำดับที่ตัวถอดส่งออกมา · at คือเวลาที่เขียนในไฟล์ เหตุผลเดียวกับ packets::whole
pub fn prints(tools: &Path, file: &Path, at: f64, count: usize) -> Result<Vec<String>, Miss> {
    let open = format!("-seek_timestamp 1 -ss {:.6}", at - HAIR);
    let open = open.split(' ').map(String::from).collect();
    hashes(tools, file, open, count)
}

fn hashes(tools: &Path, file: &Path, open: Vec<String>, count: usize) -> Result<Vec<String>, Miss> {
    let words = |line: &str| -> Vec<OsString> { line.split(' ').map(OsString::from).collect() };
    let mut args = words("-nostdin -v error");
    args.extend(open.into_iter().map(OsString::from));
    // ภาพที่ติดป้ายหมุน ป้ายอยู่ในไฟล์คนละแบบ เทียบภาพก่อนหมุน
    args.extend(words("-noautorotate -i"));
    args.push(file.into());
    args.extend(words(&format!(
        "-map 0:V:0 -fps_mode passthrough -frames:v {count} -f framehash -hash murmur3 -"
    )));
    let out = run_tool_timeout(tools, "ffmpeg", &args, PATIENCE).map_err(|why| {
        if timed_out(&why) {
            Miss::Slow
        } else {
            Miss::Broken(why)
        }
    })?;
    if !tool_succeeded("ffmpeg", &out.status) {
        let why = output_fail("ffmpeg", &out, false);
        return Err(Miss::Broken(format!("ถอดภาพมาตรวจไม่ได้ {why}")));
    }
    let lines = String::from_utf8_lossy(&out.stdout);
    let hash = |line: &str| line.rsplit(',').next().map(|hash| hash.trim().to_string());
    let frames = lines
        .lines()
        .filter(|l| !l.is_empty() && !l.starts_with('#'));
    Ok(frames.filter_map(hash).collect())
}
