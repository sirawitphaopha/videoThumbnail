//! ชุดตั้งต้นที่มากับโปรแกรม 55 ชุด (BUGS ข้อ 1068 1020 · รายงานข้อ 12.9)
//! ไฟล์สร้างด้วย scripts/make-encode-data.mjs จาก docs/research/encode ห้ามแก้ด้วยมือ · หน้าจออ่านไฟล์เดียวกัน
use serde::{Deserialize, Serialize};

use super::spec::EncodeSpec;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Preset {
    /// ไม่เปลี่ยนตลอดไป ไฟล์ที่แปลงแล้วจำรหัสนี้ไว้
    pub id: String,
    pub group: String,
    pub name: String,
    #[serde(default)]
    pub note: String,
    pub spec: EncodeSpec,
}

/// ชุดที่หน้า encode เลือกไว้ให้ตั้งแต่เปิดครั้งแรก
pub const FIRST: &str = "matroska-h265-hq";

const FILE: &str = include_str!("../../../src/lib/encode/data/presets.json");

pub fn all() -> Result<Vec<Preset>, String> {
    serde_json::from_str(FILE).map_err(|e| format!("อ่านชุดตั้งต้นไม่ได้ {e}"))
}

#[cfg(test)]
#[path = "presets_tests.rs"]
mod tests;
