//! หัวไฟล์หนังเท่าที่ระบบฉากต้องรู้ จำไว้ต่อไฟล์ (BUGS ข้อ 1112)
//! เวลาที่หน้าจอใช้นับจาก start_time ของทั้งไฟล์ · ให้ ffmpeg เลื่อนเวลาเป็นศูนย์เอง (-start_at_zero) ไม่ได้
//! ไฟล์ .ts มันนับจากแทร็กที่ถอดเท่านั้น ไฟล์ที่เสียงเริ่มก่อนภาพจึงได้ภาพกับคลื่นเสียงเหลื่อมกัน
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::Path;
use std::process::Output;
use std::sync::{LazyLock, Mutex};
use std::time::Duration;

use serde_json::Value;

use super::shots::Miss;
use crate::app::lock::LockExt;
use crate::app::tools::{output_fail, run_tool_timeout, timed_out, tool_succeeded, words};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Head {
    /// เวลาในไฟล์ที่หน้าจอนับเป็นศูนย์ วินาที
    pub start: f64,
    /// 0 คือไฟล์ไม่บอก
    pub duration: f64,
    pub sound: bool,
}

static KNOWN: LazyLock<Mutex<HashMap<String, Head>>> = LazyLock::new(Mutex::default);

/// ไฟล์เดิมที่เนื้อเปลี่ยนได้ชื่อใหม่
pub fn print_of(film: &Path) -> String {
    let facts = std::fs::metadata(film).ok();
    let size = facts.as_ref().map_or(0, std::fs::Metadata::len);
    let changed = facts.and_then(|facts| facts.modified().ok());
    format!("{}|{size}|{changed:?}", super::key(&film.to_string_lossy()))
}

/// ถามเครื่องมือครั้งเดียวจนจบ · หมดเวลาคือเครื่องแน่นหรือไดรฟ์ช้า ไม่ใช่ไฟล์เสีย · sorry ขึ้นต้นข้อความตอนล้ม
pub fn ask_tool(
    tools: &Path,
    name: &str,
    args: &[OsString],
    patience: Duration,
    sorry: &str,
) -> Result<Output, Miss> {
    let out = run_tool_timeout(tools, name, args, patience).map_err(|why| {
        if timed_out(&why) {
            Miss::Slow
        } else {
            Miss::Broken(why)
        }
    })?;
    if tool_succeeded(name, &out.status) {
        return Ok(out);
    }
    let why = output_fail(name, &out, name == "ffprobe");
    Err(Miss::Broken(format!("{sorry} {why}")))
}

pub fn head_of(tools: &Path, film: &Path, patience: Duration) -> Result<Head, Miss> {
    let print = print_of(film);
    if let Some(head) = KNOWN.lock_or_recover().get(&print) {
        return Ok(*head);
    }
    let asked = "-v error -of json -show_entries format=start_time,duration:stream=codec_type";
    let mut args = words(asked);
    args.push(film.into());
    let out = ask_tool(tools, "ffprobe", &args, patience, "อ่านไฟล์หนังไม่ได้")?;
    let read = serde_json::from_slice(&out.stdout);
    let head = read.map(|read| parse(&read));
    let head = head.map_err(|e| Miss::Broken(format!("อ่านผลของ ffprobe ไม่ได้ {e}")))?;
    KNOWN.lock_or_recover().insert(print, head);
    Ok(head)
}

fn parse(read: &Value) -> Head {
    let number = |name: &str| {
        let text = read["format"][name].as_str();
        text.and_then(|text| text.parse::<f64>().ok())
            .filter(|n| n.is_finite())
            .unwrap_or(0.0)
    };
    let mut streams = read["streams"].as_array().into_iter().flatten();
    Head {
        start: number("start_time"),
        duration: number("duration"),
        sound: streams.any(|s| s["codec_type"] == "audio"),
    }
}

#[cfg(test)]
#[path = "head_tests.rs"]
mod tests;
