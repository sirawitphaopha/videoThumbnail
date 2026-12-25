//! ค่าตั้งของหน้าติดแท็กกับเมนูท่า (BUGS ข้อ 1229)
use serde::{Deserialize, Serialize};

/// ค่าตั้งของหน้าติดแท็กกับเมนูท่า ช่อง filmTag ใน settings.json
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct TagSet {
    /// แผนที่ภาพตอนเปิดเรื่อง ช่องละกี่วินาที (ข้อ 1.41)
    pub cell: u32,
    /// ช่องของแผนที่ s m l
    pub size: String,
    /// ภาพของท่า video รูปจากวิดีโอ หรือ drawing ภาพวาดที่ใส่เอง (ข้อ 1.90)
    pub art: String,
}

impl Default for TagSet {
    fn default() -> Self {
        Self {
            cell: 20,
            size: "m".into(),
            art: "video".into(),
        }
    }
}

impl TagSet {
    pub fn sanitized(mut self) -> Self {
        let plain = Self::default();
        if !matches!(self.cell, 5 | 10 | 20 | 60) {
            self.cell = plain.cell;
        }
        if !matches!(self.size.as_str(), "s" | "m" | "l") {
            self.size = plain.size;
        }
        if !matches!(self.art.as_str(), "video" | "drawing") {
            self.art = plain.art;
        }
        self
    }
}

#[cfg(test)]
#[path = "set_tests.rs"]
mod tests;
