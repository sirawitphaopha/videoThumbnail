//! ฉากที่จำไว้ และภาพเคลื่อนไหวที่ทำจากฉาก (ROADMAP ข้อ 14 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ช่วง 2)
//! ฉากเก็บแยกจากไฟล์คลัง หนังหายแล้วฉากยังอยู่ (รายงานข้อ 14.9.7)
use serde::{Deserialize, Serialize};

/// ค่าตั้งของภาพเคลื่อนไหว GIF WebP AVIF (store.rs ช่อง anim · BUGS ข้อ 1065)
#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AnimSet {
    /// โฟลเดอร์ของภาพเคลื่อนไหว ว่าง = ที่เดียวกับภาพเฟรม (ข้อ 14.10.2)
    pub dir: String,
}

impl AnimSet {
    pub fn sanitized(mut self) -> Self {
        self.dir = self.dir.trim().to_string();
        self
    }
}
