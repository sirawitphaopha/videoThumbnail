//! เครื่องเล่นปลายทางกับสิ่งที่แต่ละเครื่องรับ อ่านจาก src/lib/encode/data/devices.json ชุดเดียวกับหน้าจอ (BUGS ข้อ 1075 · รายงานข้อ 15.1.2)
//! 🔴 ช่องที่ไม่มีค่าแปลว่าผู้ผลิตไม่ได้บอก ห้ามเตือนว่าเกิน
use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde::Deserialize;

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Plays {
    pub profile: String,
    pub level: Option<String>,
    /// ระดับที่ต่างไปตามกล่องไฟล์
    #[serde(default)]
    pub level_in: BTreeMap<String, String>,
    pub bits: u8,
    pub max_w: Option<u32>,
    pub max_h: Option<u32>,
    pub max_fps: Option<f64>,
    pub max_kbps: Option<u32>,
    pub buf_kbps: Option<u32>,
    pub refs: Option<u32>,
    pub bframes: Option<u32>,
    /// รายการว่างคือไม่รับ HDR
    pub hdr: Option<Vec<String>>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Device {
    pub id: String,
    pub name: String,
    /// กุญแจเป็นชื่อชนิดภาพแบบ ffprobe
    pub codecs: BTreeMap<String, Plays>,
    pub containers: Option<Vec<String>>,
}

static DEVICES: LazyLock<Vec<Device>> = LazyLock::new(|| {
    // ไฟล์ฝังมากับโปรแกรมและมีเทสคุมว่าอ่านได้ครบ
    serde_json::from_str(include_str!("../../../src/lib/encode/data/devices.json"))
        .unwrap_or_default()
});

pub fn find(id: &str) -> Option<&'static Device> {
    DEVICES.iter().find(|d| d.id == id)
}

impl Plays {
    /// ระดับสูงสุดเมื่ออยู่ในกล่องนี้
    pub fn level_for(&self, container: &str) -> Option<&str> {
        self.level_in
            .get(container)
            .or(self.level.as_ref())
            .map(String::as_str)
    }
}

#[cfg(test)]
pub fn all() -> &'static [Device] {
    &DEVICES
}
