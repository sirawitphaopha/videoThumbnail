//! นับเฟรม ความยาว และขนาดภาพจากไฟล์ที่ได้จริง (BUGS ข้อ 1113)
//! GIF กับ WebP อ่านเองทีละก้อน ffprobe ไม่บอกความยาวของ WebP · อ่านจนถึงท้ายไฟล์ ไฟล์ขาดครึ่งจึงไม่ผ่าน
//! AVIF เป็นวิดีโอสองสาย สายแรกภาพนิ่ง สายสองภาพเคลื่อนไหว นับสายที่มีเฟรมมากกว่า
use std::fs::File;
use std::io::{BufReader, Read, Seek, SeekFrom};
use std::path::Path;
use std::time::Duration;

use serde_json::Value;

use super::sizing::Size;
use super::spec::Kind;
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded};

const PATIENCE: Duration = Duration::from_secs(120);

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Found {
    pub frames: u64,
    /// 0 คือไฟล์เป็นภาพนิ่ง ไม่มีเวลา
    pub seconds: f64,
    pub size: Size,
}

pub fn measure(kind: Kind, file: &Path, tools: &Path) -> Result<Found, String> {
    let open = || File::open(file).map(BufReader::new);
    let bad = |e: std::io::Error| format!("ไฟล์ {} ที่ได้ไม่สมบูรณ์ {e}", kind.label());
    let found = match kind {
        Kind::Gif => gif(&mut open().map_err(bad)?).map_err(bad)?,
        Kind::Webp => webp(&mut open().map_err(bad)?).map_err(bad)?,
        Kind::Avif => avif(file, tools)?,
    };
    if found.frames == 0 {
        return Err(format!("ไฟล์ {} ที่ได้ไม่มีภาพ", kind.label()));
    }
    Ok(found)
}

fn broken(why: &str) -> std::io::Error {
    std::io::Error::new(std::io::ErrorKind::InvalidData, why)
}

fn take<const N: usize>(from: &mut impl Read) -> std::io::Result<[u8; N]> {
    let mut bytes = [0; N];
    from.read_exact(&mut bytes)?;
    Ok(bytes)
}

/// ตารางสีที่ตามมา ขนาดอยู่ในสามบิตท้าย
fn skip_colors(from: &mut impl Seek, flags: u8) -> std::io::Result<()> {
    if flags & 0x80 != 0 {
        from.seek_relative(3 << ((flags & 7) + 1))?;
    }
    Ok(())
}

/// ก้อนย่อยของ GIF จบด้วยก้อนยาวศูนย์
fn skip_blocks(from: &mut (impl Read + Seek)) -> std::io::Result<()> {
    loop {
        let [long] = take(from)?;
        if long == 0 {
            return Ok(());
        }
        from.seek_relative(i64::from(long))?;
    }
}

fn gif(from: &mut (impl Read + Seek)) -> std::io::Result<Found> {
    let head: [u8; 13] = take(from)?;
    let [b'G', b'I', b'F', _, _, _, w0, w1, h0, h1, flags, ..] = head else {
        return Err(broken("ไม่ใช่ GIF"));
    };
    skip_colors(from, flags)?;
    let (mut frames, mut ticks) = (0, 0_u64);
    loop {
        match take(from)? {
            [0x3B] => break,
            [0x2C] => {
                let [.., flags] = take::<9>(from)?;
                skip_colors(from, flags)?;
                let [_code_size] = take(from)?;
                skip_blocks(from)?;
                frames += 1;
            }
            [0x21] => {
                if let [0xF9] = take(from)? {
                    // เวลาของเฟรมถัดไป หนึ่งในร้อยวินาที
                    let [_long, _flags, low, high] = take(from)?;
                    ticks += u64::from(u16::from_le_bytes([low, high]));
                    from.seek_relative(1)?;
                }
                skip_blocks(from)?;
            }
            _ => return Err(broken("อ่านต่อไม่ได้")),
        }
    }
    Ok(Found {
        frames,
        seconds: ticks as f64 / 100.0,
        size: Size {
            w: u16::from_le_bytes([w0, w1]).into(),
            h: u16::from_le_bytes([h0, h1]).into(),
        },
    })
}

/// เลขสามไบต์
fn three([a, b, c]: [u8; 3]) -> u32 {
    u32::from_le_bytes([a, b, c, 0])
}

fn webp(from: &mut (impl Read + Seek)) -> std::io::Result<Found> {
    let end = from.seek(SeekFrom::End(0))?;
    from.rewind()?;
    let head: [u8; 12] = take(from)?;
    let [b'R', b'I', b'F', b'F', a, b, c, d, b'W', b'E', b'B', b'P'] = head else {
        return Err(broken("ไม่ใช่ WebP"));
    };
    if u64::from(u32::from_le_bytes([a, b, c, d])) + 8 > end {
        return Err(broken("ไฟล์ขาดท้าย"));
    }
    let mut found = Found {
        frames: 0,
        seconds: 0.0,
        size: Size { w: 0, h: 0 },
    };
    let (mut ms, mut still) = (0_u64, false);
    let mut at = 12;
    while at + 8 <= end {
        from.seek(SeekFrom::Start(at))?;
        let name: [u8; 4] = take(from)?;
        let long = u64::from(u32::from_le_bytes(take(from)?));
        match &name {
            b"VP8X" => {
                from.seek_relative(4)?;
                found.size = Size {
                    w: three(take(from)?) + 1,
                    h: three(take(from)?) + 1,
                };
            }
            b"ANMF" => {
                // ตำแหน่งกับขนาดของส่วนที่เปลี่ยน แล้วจึงเป็นเวลา
                from.seek_relative(12)?;
                ms += u64::from(three(take(from)?));
                found.frames += 1;
            }
            b"VP8 " => {
                from.seek_relative(6)?;
                let [w0, w1, h0, h1] = take(from)?;
                let side = |low, high| u32::from(u16::from_le_bytes([low, high]) & 0x3FFF);
                found.size = Size {
                    w: side(w0, w1),
                    h: side(h0, h1),
                };
                still = true;
            }
            b"VP8L" => {
                from.seek_relative(1)?;
                let bits = u32::from_le_bytes(take(from)?);
                found.size = Size {
                    w: (bits & 0x3FFF) + 1,
                    h: (bits >> 14 & 0x3FFF) + 1,
                };
                still = true;
            }
            _ => {}
        }
        at += 8 + long + long % 2;
    }
    if at < end {
        return Err(broken("ไฟล์ขาดท้าย"));
    }
    if found.frames == 0 && still {
        found.frames = 1;
    }
    found.seconds = ms as f64 / 1000.0;
    Ok(found)
}

fn avif(file: &Path, tools: &Path) -> Result<Found, String> {
    let words = "-v error -count_packets -of json -show_entries stream=width,height,duration,nb_read_packets";
    let args = words.split(' ').map(std::ffi::OsString::from);
    let args = args.chain([file.into()]);
    let out = run_tool_timeout(tools, "ffprobe", args, PATIENCE)?;
    if !tool_succeeded("ffprobe", &out.status) {
        let why = output_fail("ffprobe", &out, true);
        return Err(format!("ไฟล์ AVIF ที่ได้ไม่สมบูรณ์ {why}"));
    }
    let read: Value =
        serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้ {e}"))?;
    let number = |v: &Value| v.as_str().and_then(|v| v.parse::<f64>().ok());
    let streams = read["streams"].as_array().into_iter().flatten();
    let all = streams.map(|s| Found {
        frames: number(&s["nb_read_packets"]).unwrap_or(0.0) as u64,
        seconds: number(&s["duration"]).unwrap_or(0.0),
        size: Size {
            w: s["width"].as_u64().unwrap_or(0) as u32,
            h: s["height"].as_u64().unwrap_or(0) as u32,
        },
    });
    all.max_by_key(|found| found.frames)
        .ok_or_else(|| "ไฟล์ AVIF ที่ได้ไม่มีภาพ".into())
}

#[cfg(test)]
#[path = "measure_tests.rs"]
mod tests;
