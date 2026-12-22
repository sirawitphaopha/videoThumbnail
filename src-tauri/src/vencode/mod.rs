//! ระบบ encode แปลงไฟล์วิดีโอ (ROADMAP ข้อ 26 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md)
//! ไม่ใช้ชื่อ encode เฉย ๆ เพราะระบบเสียงมี audio/encode อยู่แล้ว · ไฟล์หนังต้นทางอ่านอย่างเดียว ไม่มีจุดไหนในโฟลเดอร์นี้แก้ ย้าย หรือลบ
use serde::{Deserialize, Serialize};

/// ค่าตั้งของระบบ encode (store.rs ช่อง encode · BUGS ข้อ 1065)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeSet {
    /// โฟลเดอร์เก็บไฟล์ที่แปลง ว่าง = ยังไม่เคยเลือก หน้า encode ถามครั้งแรก (รายงานข้อ 18.7.6)
    pub dir: String,
    /// ทำพร้อมกันกี่เรื่อง 1 ถึง 8 ตั้งต้นทีละเรื่อง (ข้อ 18.2.7)
    pub jobs: u8,
    /// "idle" ให้โปรแกรมอื่นใช้เครื่องก่อน (ตั้งต้น) | "low" | "normal"
    pub priority: String,
}

impl Default for EncodeSet {
    fn default() -> Self {
        Self {
            dir: String::new(),
            jobs: 1,
            priority: "idle".into(),
        }
    }
}

impl EncodeSet {
    /// ค่าที่อยู่นอกรายการกลับเป็นค่าตั้งต้น (store_clean.rs)
    pub fn sanitized(mut self) -> Self {
        let d = Self::default();
        self.dir = self.dir.trim().to_string();
        if !(1..=8).contains(&self.jobs) {
            self.jobs = d.jobs;
        }
        if !["idle", "low", "normal"].contains(&self.priority.as_str()) {
            self.priority = d.priority;
        }
        self
    }
}

#[cfg(test)]
mod tests;
