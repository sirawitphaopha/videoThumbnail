//! ข้อมูลไฟล์แบบย่อไว้เทียบก่อนกับหลังแปลง (BUGS ข้อ 1105 · รายงานข้อ 7.16.1) · ไม่รู้ค่าไหนเป็น 0 หรือว่าง
use std::path::Path;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::super::history::Encoded;
use super::super::{codecs, source};
use crate::media::probe::{audio_name, layout};

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Facts {
    /// นามสกุลตัวใหญ่ เช่น MKV
    pub container: String,
    /// ชื่อแบบ ffprobe เช่น hevc
    pub codec: String,
    /// ขนาดที่ตาเห็น หลังหมุนตามป้ายในไฟล์
    pub width: u32,
    pub height: u32,
    pub bits: u8,
    /// ว่าง hdr10 hlg pq dv hdr10plus
    pub hdr: String,
    pub fps: f64,
    /// ทั้งไฟล์ รวมเสียงกับซับ
    pub kbps: u64,
    /// พร้อมขึ้นจอ เช่น 2 แทร็ก FLAC 5.1 ch
    pub audio: String,
    pub size: u64,
}

fn container(path: &str) -> String {
    Path::new(path)
        .extension()
        .map(|e| e.to_string_lossy().to_uppercase())
        .unwrap_or_default()
}

fn kbps(size: u64, seconds: f64) -> u64 {
    if seconds > 0.0 {
        (size as f64 * 8.0 / seconds / 1000.0).round() as u64
    } else {
        0
    }
}

fn audio(tracks: &[Value]) -> String {
    let Some(first) = tracks.first() else {
        return "ไม่มีเสียง".into();
    };
    let word = |key: &str| first[key].as_str().unwrap_or("");
    let mut channels = layout(word("layout"), first["channels"].as_u64().unwrap_or(0));
    if channels.contains('.') {
        channels.push_str(" ch");
    }
    let name = format!("{} {channels}", audio_name(word("codec"), word("profile")));
    if tracks.len() > 1 {
        format!("{} แทร็ก {name}", tracks.len())
    } else {
        name
    }
}

impl Facts {
    /// จากผลอ่านไฟล์แบบที่คิวเก็บ (SourceInfo เป็น JSON) · อ่านไม่ออกได้ None
    pub fn of(source: &Value) -> Option<Self> {
        let video = source.get("video")?;
        let number = |v: &Value| v.as_u64().and_then(|n| u32::try_from(n).ok()).unwrap_or(0);
        let word = |v: &Value| v.as_str().unwrap_or("").to_string();
        let (mut width, mut height) = (number(&video["width"]), number(&video["height"]));
        if video["rotation"].as_i64().unwrap_or(0) % 180 != 0 {
            (width, height) = (height, width);
        }
        let size = source["size"].as_u64()?;
        Some(Self {
            container: container(source["path"].as_str()?),
            codec: word(&video["codec"]),
            width,
            height,
            bits: u8::try_from(number(&video["bits"])).unwrap_or(0),
            hdr: word(&video["hdr"]),
            fps: video["fps"].as_f64().unwrap_or(0.0),
            kbps: kbps(size, source["duration"].as_f64().unwrap_or(0.0)),
            audio: audio(source["audio"].as_array().map_or(&[], Vec::as_slice)),
            size,
        })
    }

    /// อ่านจากไฟล์จริง อ่านอย่างเดียว
    pub fn read(tools: &Path, path: &Path) -> Option<Self> {
        let info = source::read(tools, path).ok()?;
        Self::of(&serde_json::to_value(info).ok()?)
    }

    /// ต้นฉบับไม่อยู่ให้อ่านแล้ว บอกเท่าที่จดไว้
    pub(super) fn hint_before(e: &Encoded) -> Self {
        // ตัดมาช่วงเดียว ความยาวของไฟล์ใหม่ไม่ใช่ความยาวของต้นฉบับ คิดบิตเรตไม่ได้
        let seconds = if e.cut.is_none() && !e.joined {
            e.result.duration
        } else {
            0.0
        };
        Self {
            container: container(&e.src),
            kbps: kbps(e.src_size, seconds),
            size: e.src_size,
            ..Self::default()
        }
    }

    /// ไฟล์ที่แปลงไม่อยู่ให้อ่านแล้ว บอกจากค่าที่ตั้งกับผลตอนแปลงเสร็จ
    pub(super) fn hint_after(e: &Encoded) -> Self {
        let codec = codecs::find(&e.spec.video.encoder);
        Self {
            container: container(&e.path),
            codec: codec.map_or_else(String::new, |c| c.codec.into()),
            bits: e.spec.video.bits,
            kbps: kbps(e.result.total(), e.result.duration),
            size: e.result.total(),
            ..Self::default()
        }
    }
}

impl Encoded {
    /// อ่านข้อมูลที่ยังไม่เคยจดจากไฟล์จริง · คืนว่าได้ของใหม่ไหม · ไฟล์ขนาดเปลี่ยนไปแล้วไม่ใช่ไฟล์ตอนแปลง ไม่จด
    pub(super) fn learn(&mut self, tools: &Path, src_here: bool, here: bool) -> bool {
        let read = |path: &str, size: u64| {
            let path = Path::new(path);
            let same = std::fs::metadata(path).is_ok_and(|m| m.len() == size);
            same.then(|| Facts::read(tools, path)).flatten()
        };
        let mut learned = false;
        if self.before.is_none() && src_here {
            self.before = read(&self.src, self.src_size);
            learned |= self.before.is_some();
        }
        if self.after.is_none() && here {
            self.after = read(&self.path, self.result.size);
            learned |= self.after.is_some();
        }
        learned
    }
}

#[cfg(test)]
#[path = "facts_tests.rs"]
mod tests;
