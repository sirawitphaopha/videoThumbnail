//! ตัวแปลงเสียง (แผนเสียงและซับ ขั้น 3) · ใช้ในหน้าเสียงและซับ (แปลงชนิดเสียงตอนรวม) และหน้ากราฟเสียง (แปลงเป็นคิว ขั้น 8)
//! ① ตัวแปลงของผู้ทำ codec เป็นค่าตั้งต้น ffmpeg ถอดเสียงเป็นเสียงดิบ (WAV 24 บิต) ส่งทางท่อให้ opusenc lame flac wavpack qaac fdkaac
//! ② ffmpeg ล้วนเป็นตัวรอง (และเป็นตัวเดียวของ AC-3 E-AC-3 ที่ไม่มีตัวแปลงต้นฉบับ)
//! คำสั่งสร้างจากค่าในการ์ดที่เดียวที่นี่ หน้าจอเรียก encode_preview มาแสดง คำสั่งที่เห็นคือคำสั่งที่รันจริง (มอคอัป *"คำสั่งที่จะรัน"*)
//! ความเร็วเสียง ยืดด้วย rubberband ใน ffmpeg · ค่าตั้งต้นคืนระดับเสียง (tempo กับ pitch อัตราเดียวกัน) เลือกคงระดับเสียงได้ (keep_pitch) · Gain ด้วย volume · ปรับความดังมาตรฐาน EBU R128 ด้วย loudnorm
//! 🔴 ไฟล์ปลายทางเขียนลงโฟลเดอร์ชั่วคราวของโปรแกรมเสมอ ไม่เขียนข้างไฟล์หนัง · ตัวแปลงตายตามโปรแกรมด้วย Job Object

use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// ค่าในแผงตั้งค่าเสียงของแทร็กหนึ่งแทร็ก · p เก็บค่าของการ์ดแต่ละใบ ชื่อเดียวกับมอคอัป
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct EncodeSpec {
    /// opus aac mp3 ac3 eac3 flac wv alac ape tak
    pub codec: String,
    /// native (ตัวต้นฉบับ) · ffmpeg · qaac · fdkaac
    pub encoder: String,
    /// จำนวนช่องในไฟล์ใหม่ · ไม่มี = ตามต้นฉบับ
    pub channels: Option<u32>,
    /// 16 = ลดเป็น 16 บิตพร้อม dither · ไม่มี = ตามต้นฉบับ
    pub bits: Option<u32>,
    /// อัตราสุ่มใหม่ · ไม่มี = ตามต้นฉบับ
    pub rate: Option<u32>,
    /// ปรับความดัง dB
    pub gain: f64,
    /// ปรับความดังมาตรฐาน EBU R128 (−23 LUFS)
    pub loudnorm: bool,
    /// ความเร็วเสียง [จาก, เป็น] เช่น [25, 23.976] · ไม่มี = ไม่เปลี่ยน
    pub speed: Option<[f64; 2]>,
    /// เปลี่ยนความเร็วแล้วคงระดับเสียงแบบในไฟล์ (ยืดเวลาอย่างเดียว) · false (ค่าตั้งต้น) = คืนระดับเสียง ยืดเวลากับระดับเสียงด้วยอัตราเดียวกัน
    /// แผ่น PAL เล่นหนังเร็วขึ้น 4% เสียงสูงขึ้นราว 0.7 ครึ่งเสียง · คืนระดับเสียง = กลับเป็นเสียงเดิมก่อนทำแผ่น · คงระดับเสียง = แผ่นที่สตูดิโอแก้ระดับเสียงมาแล้ว
    /// (ผู้ช่วยตรวจขั้น 10 ข้อ 29 · พี่กันเคาะ 8 พ.ย. 2569 "เอาตามเธอได้ เพราะยังไงเราคงเเทบไม่เอาแบบนั้นมา")
    pub keep_pitch: bool,
    /// ค่าของการ์ดแต่ละใบ เช่น bitrate mode comp framesize tune quality level verify
    pub p: serde_json::Map<String, Value>,
    /// ซ่อมเสียงแตก ลดซ่า ดันเสียงพูด บีบช่วงดังเบา
    pub polish: Polish,
    /// อัตราสุ่มของต้นทาง คนเรียกตั้งก่อนสร้างคำสั่ง (หน้าจอไม่ต้องส่ง) · ใช้คืนอัตราสุ่มหลัง loudnorm
    pub src_rate: Option<u32>,
    /// ต้นทางเป็นเสียง float (pcm_f32 pcm_f64) · คนเรียกตั้งจาก codec ของต้นทาง · ใช้ตัดสินว่าส่ง 32 บิตได้ไหม (AUDIT 2026-12-12 ข้อ 52)
    pub src_float: bool,
    /// ALAC 8 ช่อง ติดป้ายช่องเป็น 7.1(wide) ก่อนส่ง (build ตั้งเอง หน้าจอไม่ส่ง)
    #[serde(skip)]
    pub wide71: bool,
    /// ช่องของต้นทาง (settled ตั้งเอง หน้าจอไม่ส่ง) · ใช้ดูว่าต้องลดช่องจริงไหม
    #[serde(skip)]
    pub src_channels: Option<u32>,
    /// ผลวัดความดังรอบแรกของทั้งแทร็ก · คนเรียกวัดด้วย loud::measure ก่อนสร้างคำสั่ง (หน้าจอไม่ส่ง) · ไม่มี = loudnorm แบบผ่านเดียว
    #[serde(skip)]
    pub loud_measured: Option<loud::LoudMeasured>,
}

impl EncodeSpec {
    fn s(&self, k: &str, d: &str) -> String {
        match self.p.get(k) {
            Some(Value::String(s)) => s.clone(),
            Some(Value::Number(n)) => n.to_string(),
            Some(Value::Bool(b)) => {
                if *b {
                    "On".into()
                } else {
                    "Off".into()
                }
            }
            _ => d.to_string(),
        }
    }
    fn n(&self, k: &str, d: f64) -> f64 {
        match self.p.get(k) {
            Some(Value::Number(n)) => n.as_f64().unwrap_or(d),
            Some(Value::String(s)) => s.trim().trim_end_matches(" ms").parse().unwrap_or(d),
            _ => d,
        }
    }
    fn on(&self, k: &str, d: bool) -> bool {
        match self.p.get(k) {
            Some(Value::Bool(b)) => *b,
            Some(Value::String(s)) => s == "On",
            _ => d,
        }
    }
    /// นามสกุลไฟล์ที่ได้
    pub fn ext(&self) -> &'static str {
        match self.codec.as_str() {
            "opus" => "opus",
            "aac" => "m4a",
            "mp3" => "mp3",
            "ac3" => "ac3",
            "eac3" => "eac3",
            "flac" => "flac",
            "alac" => "m4a",
            "wv" => "wv",
            "ape" => "ape",
            "tak" => "tak",
            _ => "mka",
        }
    }
    /// ชื่อ codec ที่ ffprobe จะเห็นในไฟล์ที่ได้ (ใช้ตรวจไฟล์ใหม่)
    pub fn probe_codec(&self) -> &'static str {
        match self.codec.as_str() {
            "opus" => "opus",
            "aac" => "aac",
            "mp3" => "mp3",
            "ac3" => "ac3",
            "eac3" => "eac3",
            "flac" => "flac",
            "alac" => "alac",
            "wv" => "wavpack",
            "ape" => "ape",
            "tak" => "tak",
            _ => "",
        }
    }
}

/// ขั้นหนึ่งของงานแปลง · เครื่องมือกับอาร์กิวเมนต์ · ขั้นแรกส่งเสียงทางท่อให้ขั้นที่สองเมื่อ piped
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Step {
    pub tool: String,
    pub args: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    pub steps: Vec<Step>,
    /// ขั้นแรกส่งเสียงทางท่อให้ขั้นที่สอง
    pub piped: bool,
    /// คำสั่งทั้งชุดแบบที่พิมพ์ใน Command Prompt ได้ (หน้าจอแสดงกับปุ่มคัดลอก)
    pub text: String,
    /// คำอธิบายใต้คำสั่ง
    pub note: String,
}

/// คำสั่งทั้งชุดแบบที่พิมพ์ใน Command Prompt ได้ · หน้าแปลงเสียงเติมข้อมูลเพลงเข้าขั้นตอนแล้วสร้างข้อความใหม่
pub fn text_of(steps: &[Step]) -> String {
    steps
        .iter()
        .map(|s| {
            format!(
                "{} {}",
                s.tool,
                s.args
                    .iter()
                    .map(|a| quote(a))
                    .collect::<Vec<_>>()
                    .join(" ")
            )
        })
        .collect::<Vec<_>>()
        .join(" |\n  ")
}

fn quote(a: &str) -> String {
    if a.is_empty() || a.contains([' ', '"', '|', '&', '(', ')', ',', ';']) {
        format!("\"{}\"", a.replace('"', "\\\""))
    } else {
        a.to_string()
    }
}

pub mod depth;
mod encoders;
mod lossless;
pub use encoders::*;
pub mod cmds;
pub mod loud;
mod polish;
pub use polish::Polish;
mod runner;
pub use runner::{Done, run, run_heard};
pub(in crate::audio) use runner::{finished, hear};

#[cfg(test)]
mod tests;

/// ตัวกรองเสียง (แยกไฟล์ BUGS ข้อ 977.7)
mod filters;
use filters::*;
/// สร้างขั้นตอนคำสั่ง (แยกไฟล์ BUGS ข้อ 977.7)
mod build;
pub use build::*;
