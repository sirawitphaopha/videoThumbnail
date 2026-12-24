//! อ่านลำดับแพ็กเก็ตภาพรอบจุดเริ่มกับจุดจบของฉาก (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · ไม่อ่านกลางฉาก ฉากยาวหนึ่งชั่วโมงตอบเร็วเท่าฉากสั้น
//! เวลาของแพ็กเก็ตใน ffprobe นับจากศูนย์ของไฟล์ ส่วนเวลาของฉากนับจากต้นไฟล์ ไฟล์ทีวีสองอย่างนี้ห่างกันหลายวินาที
use std::ffi::OsString;
use std::path::Path;
use std::time::Duration;

use super::edges::Packet;
use crate::app::tools::{output_fail, run_tool_timeout, timed_out, tool_succeeded};
use crate::scene::head::head_of;
use crate::scene::shots::Miss;

/// ปกติตอบในหนึ่งวินาที · เท่ากับระบบ encode ตอนเครื่องทำงานเต็มทุกคอร์ ลองแล้วหนึ่งนาทีไม่พอ งานที่เกือบเสร็จล้มไปเปล่า ๆ
pub const PATIENCE: Duration = Duration::from_secs(300);

/// ช่วงที่อ่านมาได้
#[derive(Debug, Default, PartialEq)]
pub struct Reading {
    pub packets: Vec<Packet>,
    /// อ่านมาถึงเวลานี้ ไม่มีคือถึงท้ายไฟล์
    pub seen: Option<f64>,
    /// มีเฟรมที่ไฟล์ไม่บอกเวลา
    pub untimed: bool,
}

/// แพ็กเก็ตภาพของหนัง ตั้งแต่คีย์เฟรมก่อน from ถึง to
pub fn read(tools: &Path, film: &Path, from: f64, to: f64) -> Result<Reading, Miss> {
    let zero = head_of(tools, film, PATIENCE)?.start;
    // ไม่บอกจุดเริ่มคืออ่านจากต้นไฟล์ · สั่งไปที่ศูนย์แล้ว ffprobe กระโดดไปข้างหน้าได้
    let start = if from > 0.0 {
        format!("{:.6}", zero + from)
    } else {
        String::new()
    };
    let part = format!("{start}%{:.6}", zero + to);
    let lines = ask(tools, film, Some(part), PATIENCE)?;
    Ok(parse(&lines, zero, Some(to)))
}

/// ทุกแพ็กเก็ตของไฟล์ที่เพิ่งทำ เวลาตามที่เขียนในไฟล์ · ไฟล์ที่มีไม่กี่เฟรม ffprobe เดาเวลาเริ่มผิด หักออกแล้วเพี้ยนทั้งไฟล์
pub fn whole(tools: &Path, file: &Path) -> Result<Reading, Miss> {
    // ไฟล์รวมหลายสิบ GB บนฮาร์ดดิสก์ต้องอ่านทั้งไฟล์ ช้าสุดที่ยอมรอวินาทีละ 20 MB
    let bytes = file.metadata().map_or(0, |m| m.len());
    let patience = PATIENCE + Duration::from_secs(bytes / 20_000_000);
    Ok(parse(&ask(tools, file, None, patience)?, 0.0, None))
}

fn ask(
    tools: &Path,
    file: &Path,
    part: Option<String>,
    patience: Duration,
) -> Result<String, Miss> {
    let mut args: Vec<OsString> =
        "-v error -select_streams V:0 -show_entries packet=pts_time,flags -of compact=p=0"
            .split(' ')
            .map(OsString::from)
            .collect();
    if let Some(part) = part {
        args.extend(["-read_intervals".into(), part.into()]);
    }
    args.push(file.into());
    let out = run_tool_timeout(tools, "ffprobe", &args, patience).map_err(|why| {
        if timed_out(&why) {
            Miss::Slow
        } else {
            Miss::Broken(why)
        }
    })?;
    if !tool_succeeded("ffprobe", &out.status) {
        let why = output_fail("ffprobe", &out, true);
        return Err(Miss::Broken(format!("อ่านไฟล์หนังไม่ได้ {why}")));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into())
}

/// บรรทัด `pts_time=1.541667|flags=K__` · ป้าย D คือเฟรมที่ตัวเล่นทิ้ง ตารางเฟรมไม่นับ ที่นี่จึงไม่นับด้วย
fn parse(lines: &str, zero: f64, to: Option<f64>) -> Reading {
    let mut read = Reading::default();
    for line in lines.lines() {
        let value = |name: &str| {
            let mut pairs = line
                .trim()
                .split('|')
                .filter_map(|pair| pair.split_once('='));
            pairs.find(|(key, _)| *key == name).map(|(_, value)| value)
        };
        let Some(flags) = value("flags") else {
            continue;
        };
        if flags.contains('D') {
            continue;
        }
        let at = value("pts_time").and_then(|at| at.parse::<f64>().ok());
        let Some(at) = at.filter(|at| at.is_finite()) else {
            read.untimed = true;
            continue;
        };
        read.packets.push(Packet {
            at: at - zero,
            key: flags.starts_with('K'),
        });
    }
    // ffprobe หยุดที่แพ็กเก็ตแรกที่ถึงเวลานั้น ไม่มีแพ็กเก็ตที่ถึงแปลว่าหมดไฟล์ก่อน
    let last = read.packets.iter().map(|p| p.at).fold(0.0, f64::max);
    read.seen = to.filter(|to| last >= *to - 1.0);
    read
}

#[cfg(test)]
#[path = "packets_tests.rs"]
mod tests;
