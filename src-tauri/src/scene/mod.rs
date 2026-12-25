//! ฉากที่จำไว้ และภาพเคลื่อนไหวที่ทำจากฉาก (ROADMAP ข้อ 14 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ช่วง 2 · BUGS ข้อ 1112)
//! ฉากคือช่วงเวลาในหนัง ไม่ใช่ไฟล์วิดีโอ เก็บใน scenes.json แยกจากไฟล์คลัง หนังหายแล้วฉากยังอยู่ (รายงานข้อ 14.9.7)
//! 🔴 คำว่า scene ใน video/vidframes หมายถึงจุดเปลี่ยนฉากของภาพ คนละเรื่องกับโฟลเดอร์นี้ · ไฟล์หนังอ่านอย่างเดียวทั้งโฟลเดอร์
//!
//! saved.rs ฉากหนึ่งฉาก store.rs อ่านเขียน scenes.json edit.rs แก้รายการ films.rs ต่อฉากกับไฟล์หนัง tags.rs นับคำ
//! strip.rs แถบภาพเล็ก wave.rs คลื่นเสียงของหน้าฉาก (ชั้น 2.2)
//! ตัดกับรวมฉาก (ชั้น 2.5) cut/ ตัดโดยไม่เข้ารหัสใหม่ join/ รวมหลายฉาก lists.rs รายการเล่นต่อกัน order.rs ส่งเข้าคิว encode bin.rs ไฟล์ที่ตัดลงถังขยะ cut_cmds.rs คำสั่ง
//! find/ หาฉากจากบทพูดในซับ (ชั้น 2.6)
//! covers/ หน้าปก shots.rs ถอดภาพตรงเฟรม head.rs หัวไฟล์หนัง · desk.rs ของที่ใช้ร่วมกัน cmds.rs คำสั่งของหน้าจอ
use serde::{Deserialize, Serialize};

mod bin;
pub mod cmds;
mod covers;
mod cut;
pub mod cut_cmds;
mod desk;
mod edit;
mod films;
pub mod find;
pub(crate) mod head;
mod join;
mod lists;
mod order;
mod saved;
pub(crate) mod shots;
mod store;
mod strip;
mod tags;
mod wave;

pub use cmds::{followed, start};
pub(crate) use desk::Desk;
pub(crate) use films::{Film, Sides, Sought};
pub use join::coded;
pub use order::{SceneJob, clip_made};
pub(crate) use saved::{Num, Span, tidy, tidy_pose, words};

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

/// ที่อยู่แบบที่ใช้เทียบ Windows ไม่แยกตัวใหญ่ตัวเล็กและรับเครื่องหมายคั่นได้สองแบบ
pub(crate) fn key(path: &str) -> String {
    path.replace('/', "\\").to_lowercase()
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(crate) mod testkit;
