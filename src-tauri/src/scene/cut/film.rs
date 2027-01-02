//! ของในไฟล์หนังที่ SourceInfo ไม่มี แต่ต้องพาไปกับฉากหรือใช้ดูว่าต่อกันได้ไหม (BUGS ข้อ 1112 · แผน encode ชั้น 2.5)
//! ค่าหัวของแต่ละแทร็ก รูปแนบ และชื่อบท · อ่านครั้งเดียวจำไว้จนไฟล์เปลี่ยน
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::Path;
use std::sync::{Arc, LazyLock, Mutex};

use serde_json::Value;

use super::packets::PATIENCE;
use crate::app::lock::LockExt;
use crate::app::streams::attached_name;
use crate::app::tools::{output_fail, run_tool_timeout, tool_succeeded, words};
use crate::scene::head::print_of;

/// รูปที่แนบในไฟล์หนัง
#[derive(Clone, Debug, PartialEq)]
pub struct Picture {
    pub stream: u64,
    pub name: String,
    pub mime: &'static str,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Chapter {
    /// วินาทีนับจากต้นไฟล์
    pub from: f64,
    pub to: f64,
    pub title: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Font {
    pub stream: u64,
    /// ชื่อไฟล์กับลายนิ้วมือของเนื้อ เหมือนกันคือฟอนต์เดียวกัน
    pub print: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Parts {
    /// ลายนิ้วมือของค่าหัว (extradata) ตามเลขสตรีม แทร็กที่ไม่มีค่าหัวไม่อยู่ในนี้
    pub heads: HashMap<u64, String>,
    /// ขนาดบล็อกที่หัวของ FLAC บอกไว้ น้อยสุดกับมากสุด ตามเลขสตรีม
    pub blocks: HashMap<u64, [u16; 2]>,
    /// ไฟล์แนบที่ไม่ใช่รูป
    pub fonts: Vec<Font>,
    pub pictures: Vec<Picture>,
    pub chapters: Vec<Chapter>,
}

static KNOWN: LazyLock<Mutex<HashMap<String, Arc<Parts>>>> = LazyLock::new(Mutex::default);

pub fn parts_of(tools: &Path, film: &Path) -> Result<Arc<Parts>, String> {
    let print = print_of(film);
    if let Some(parts) = KNOWN.lock_or_recover().get(&print) {
        return Ok(parts.clone());
    }
    let what = "format=start_time:stream=index,codec_type,codec_name,extradata_hash:stream_disposition=attached_pic\
                :stream_tags=filename:chapter=start_time,end_time:chapter_tags=title";
    let mut args: Vec<OsString> = "-v error -of json -show_data_hash md5 -show_entries"
        .split(' ')
        .map(OsString::from)
        .collect();
    args.extend([what.into(), film.into()]);
    let read = ask(tools, &args)?;
    let mut parts = parse(&read);
    let streams = read["streams"].as_array().into_iter().flatten();
    if streams.into_iter().any(|s| s["codec_name"] == "flac") {
        // หัวเต็มขอเฉพาะแทร็กเสียง หัวของฟอนต์ที่แนบคือฟอนต์ทั้งไฟล์
        let what = "-v error -of json -show_data -select_streams a -show_entries stream=index,codec_name,extradata";
        let mut args = words(what);
        args.push(film.into());
        parts.blocks = blocks(&ask(tools, &args)?);
    }
    let parts = Arc::new(parts);
    KNOWN.lock_or_recover().insert(print, parts.clone());
    Ok(parts)
}

fn ask(tools: &Path, args: &[OsString]) -> Result<Value, String> {
    let out = run_tool_timeout(tools, "ffprobe", args, PATIENCE)?;
    if !tool_succeeded("ffprobe", &out.status) {
        let why = output_fail("ffprobe", &out, true);
        return Err(format!("อ่านไฟล์หนังไม่ได้ {why}"));
    }
    serde_json::from_slice(&out.stdout).map_err(|e| format!("อ่านผลของ ffprobe ไม่ได้ {e}"))
}

/// ffprobe พิมพ์หัวเป็นเลขฐานสิบหก บรรทัดแรกคือ 00000000: 1000 1000 … · สี่ไบต์แรกของ STREAMINFO คือขนาดบล็อก · บางไฟล์มีคำว่า fLaC กับหัวก้อนนำหน้าอีกแปดไบต์
fn blocks(read: &Value) -> HashMap<u64, [u16; 2]> {
    let of = |stream: &Value| {
        if stream["codec_name"] != "flac" {
            return None;
        }
        let line = stream["extradata"]
            .as_str()?
            .lines()
            .find(|l| !l.is_empty())?;
        let (_, hex) = line.split_once(':')?;
        let hex = hex
            .split_once("  ")
            .map_or(hex, |(hex, _)| hex)
            .replace(' ', "");
        let hex = match hex.strip_prefix("664c6143") {
            Some(rest) => rest.get(8..)?,
            None => &hex,
        };
        let size = |at: usize| u16::from_str_radix(hex.get(at..at + 4)?, 16).ok();
        Some((stream["index"].as_u64()?, [size(0)?, size(4)?]))
    };
    let streams = read["streams"].as_array().into_iter().flatten();
    streams.filter_map(of).collect()
}

fn parse(read: &Value) -> Parts {
    let number = |value: &Value| value.as_str().and_then(|text| text.parse::<f64>().ok());
    let zero = number(&read["format"]["start_time"]).unwrap_or(0.0);
    let mut parts = Parts::default();
    for stream in read["streams"].as_array().into_iter().flatten() {
        let Some(index) = stream["index"].as_u64() else {
            continue;
        };
        if let Some(head) = stream["extradata_hash"].as_str() {
            parts.heads.insert(index, head.into());
        }
        if stream["codec_type"] == "attachment" {
            let name = stream["tags"]["filename"].as_str().unwrap_or_default();
            let head = stream["extradata_hash"].as_str().unwrap_or_default();
            parts.fonts.push(Font {
                stream: index,
                print: format!("{} {head}", attached_name(name).to_lowercase()),
            });
        }
        if stream["disposition"]["attached_pic"] == 1 {
            parts.pictures.extend(picture(index, stream));
        }
    }
    for chapter in read["chapters"].as_array().into_iter().flatten() {
        let (Some(from), Some(to)) = (number(&chapter["start_time"]), number(&chapter["end_time"]))
        else {
            continue;
        };
        parts.chapters.push(Chapter {
            from: from - zero,
            to: to - zero,
            title: chapter["tags"]["title"].as_str().unwrap_or_default().into(),
        });
    }
    parts
}

/// รูปชนิดอื่นแนบต่อใน MKV แล้วไม่มีโปรแกรมไหนเปิดเป็นปก
fn picture(stream: u64, read: &Value) -> Option<Picture> {
    let (ext, mime) = match read["codec_name"].as_str()? {
        "mjpeg" => ("jpg", "image/jpeg"),
        "png" => ("png", "image/png"),
        _ => return None,
    };
    let named = read["tags"]["filename"].as_str();
    Some(Picture {
        stream,
        name: named.map_or_else(|| format!("cover.{ext}"), String::from),
        mime,
    })
}

#[cfg(test)]
#[path = "film_tests.rs"]
mod tests;
