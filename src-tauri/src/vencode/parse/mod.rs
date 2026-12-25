//! อ่านคำสั่งหรือค่าที่คนอื่นเขียนแล้วเติมลงช่อง (BUGS ข้อ 1075 · รายงานข้อ 4.7 7.3.5 15.2.2 15.3.5)
//! รับสี่แบบ บรรทัด ffmpeg (ffmpeg.rs) · บรรทัดของตัวเข้ารหัสเอง (cli.rs nvencc.rs) · ค่าล้วน a=b:c=d (pairs.rs) · ข้อความที่ x264 x265 ฝังในไฟล์ (embedded.rs)
//! ทุกแบบลงที่ fill.rs ที่เดียว ค่าที่ใช้ไม่ได้ไปอยู่ left พร้อมเหตุผล ไม่หายเงียบ
//! 🔴 ข้อความมาจากข้างนอก เชื่อไม่ได้ ชื่อไฟล์ ตัวกรอง และตัวเลือกที่ไม่รู้จัก ห้ามหลุดลง params หรือ extra เพราะคำสั่งที่เติมจะถูกรันจริง
use serde::Serialize;

use super::codecs::{self, Codec};
use super::spec::EncodeSpec;

mod cli;
pub(super) mod colors;
pub mod embedded;
mod embedded_step;
mod ffmpeg;
mod fill;
mod names;
mod nvencc;
mod pairs;
mod rates;
mod words;

pub(super) use fill::FILE_WHY;
use fill::Fill;
use words::Program;

/// คำสั่งจริงยาวไม่กี่พันตัวอักษร ยาวกว่านี้คือวางผิดของ
const LONGEST: usize = 100_000;

/// ค่าที่เติมลงช่อง ชื่อชุดเดียวกับช่องของ venc_command_parts
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Taken {
    pub name: String,
    pub value: String,
}

/// ส่วนที่ใช้ไม่ได้
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Left {
    pub text: String,
    pub why: String,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Parsed {
    pub spec: EncodeSpec,
    pub taken: Vec<Taken>,
    pub left: Vec<Left>,
    /// ตัวเข้ารหัสที่ใช้อ่าน
    pub encoder: String,
}

pub fn parse(text: &str, spec: EncodeSpec) -> Parsed {
    let open = codecs::find(&spec.video.encoder).unwrap_or(&codecs::table().codecs[0]);
    let mut fill = Fill::new(spec, open);
    if text.trim().is_empty() {
        fill.leave("", "ยังไม่ได้วางข้อความ");
    } else if text.len() > LONGEST {
        let start: String = text.chars().take(80).collect();
        fill.leave(&format!("{start}…"), "ข้อความยาวเกินกว่าจะเป็นคำสั่ง");
    } else {
        read(text, &mut fill);
    }
    fill.done()
}

fn read(text: &str, fill: &mut Fill) {
    // คัดลอกจาก MediaInfo มาทั้งชื่อตัวเข้ารหัส ต้องดูก่อน ไม่งั้นชื่อนั้นเหมือนขึ้นต้นบรรทัดคำสั่ง
    if text.contains(" / ")
        && let Some(codec) = embedded::whose(text)
    {
        fill.turn_to(codec, true);
        return embedded::read(text.trim(), fill);
    }
    let lines = words::lines(text);
    let known = |l: &Vec<String>| l.first().is_some_and(|w| Program::of(w).is_some());
    let dashed = |l: &Vec<String>| l.first().is_some_and(|w| w.starts_with('-'));
    if !lines.iter().any(known) && !lines.first().is_some_and(dashed) {
        let settings = text.trim();
        if let Some(codec) = embedded::whose(settings) {
            fill.turn_to(codec, true);
        }
        if settings.contains(" / ") || embedded::whose(settings).is_some() {
            embedded::read(settings, fill);
        } else {
            pairs::read(settings, fill);
        }
        return;
    }
    for line in &lines {
        fill.start_line();
        match line.first().and_then(|w| Program::of(w)) {
            Some(Program::Ffmpeg) => ffmpeg::read(&line[1..], fill),
            Some(Program::Encoder(codec)) => {
                fill.turn_to(codec, true);
                cli::read(&line[1..], fill);
            }
            Some(Program::Card(tool)) => nvencc::read(tool, &line[1..], fill),
            // ไม่ได้บอกโปรแกรม ดูจากรูปของตัวเลือก
            None if dashed(line) => bare_options(line, fill),
            None => fill.leave(&line.join(" "), "ไม่ใช่คำสั่งของตัวเข้ารหัสที่โปรแกรมรู้จัก"),
        }
    }
}

/// ตัวเลือกที่ตัดมาแต่ส่วนหลัง · ขีดคู่คือของตัวเข้ารหัสเอง ขีดเดี่ยวคือของ ffmpeg
fn bare_options(line: &[String], fill: &mut Fill) {
    if !line.iter().any(|w| w.starts_with("--")) {
        ffmpeg::read(line, fill);
    } else if fill.codec.hardware.is_empty() {
        cli::read(line, fill);
    } else {
        nvencc::read(fill.codec.hardware, line, fill);
    }
}

/// ชื่อกับค่าทุกตัวในช่องรวมแบบ a=b:c=d ที่ผู้ใช้พิมพ์เอง ไม่มีค่าคือเขียนชื่อเปล่า
pub(super) fn joined_items(text: &str) -> Vec<(String, Option<String>)> {
    pairs::items(text)
}

/// ตัวเข้ารหัสตามชื่อใน ffmpeg
fn by_lib(lib: &str) -> Option<&'static Codec> {
    let id = match lib {
        "hevc" | "h265" => "x265",
        "h264" => "x264",
        "vp9" => "vp9",
        "vp8" => "vp8",
        "vvc" => "vvenc",
        "prores" | "prores_aw" => "prores",
        "nvenc" | "nvenc_h264" => "h264_nvenc",
        "nvenc_hevc" => "hevc_nvenc",
        _ => return codecs::table().codecs.iter().find(|c| c.lib == lib),
    };
    codecs::find(id)
}

#[cfg(test)]
mod embedded_run_tests;
#[cfg(test)]
mod embedded_tests;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod trip_tests;
#[cfg(test)]
mod wild_tests;
