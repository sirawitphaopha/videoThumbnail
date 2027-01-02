//! ภาพเคลื่อนไหว GIF WebP AVIF จากช่วงของหนัง (BUGS ข้อ 1113 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 2.3) · ไฟล์หนังอ่านอย่างเดียว
//! ทำสองขั้น ① ถ่ายช่วงของหนังลงม้วนพัก (roll.rs) ผ่านกราฟตัวกรองของ encode แล้วเว้นเฟรม ② เอาภาพจากม้วนไปทำไฟล์ (press.rs)
//! แยกขั้นเพราะเปลี่ยนคุณภาพ จำนวนสี จำนวนรอบ ทิศที่เล่น หรือลดให้พอดีขนาดที่จำกัด ไม่ต้องถอดหนังกับกรองภาพใหม่
//!
//! ก่อนเริ่ม limits.rs เพดาน spec.rs ค่าที่ตั้ง pace.rs เฟรมเรตกับจำนวนเฟรม sizing.rs ขนาดภาพ plan.rs รวมเป็นงาน
//! ตอนทำ roll.rs ม้วนพัก feed.rs อ่านม้วนตามทิศที่เล่น press.rs ต่อท่อเข้าเครื่องมือ makers.rs คำสั่งของแต่ละชนิด squeeze.rs ลดให้พอดีขนาด measure.rs นับเฟรมจากไฟล์ที่ได้
//! make.rs ทำไฟล์หนึ่งไฟล์จนตรวจผ่าน desk.rs ม้วนกับไฟล์ลองที่จำไว้ cmds.rs คำสั่งของหน้าจอ
use crate::app::finish::Trouble;
use serde::{Deserialize, Serialize};

use crate::app::finish::ApplyProblem;
use crate::vencode::text::count_text as comma;

pub mod cmds;
mod desk;
mod feed;
mod limits;
mod make;
mod makers;
mod measure;
mod pace;
mod plan;
mod press;
mod roll;
mod sizing;
mod spec;
mod squeeze;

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

/// ไม่ได้ไฟล์เพราะอะไร
#[derive(Debug, PartialEq)]
pub enum Miss {
    /// ผู้ใช้หยุด หรือมีคำสั่งใหม่กว่า
    Stopped,
    Broken(String),
}

impl From<String> for Miss {
    fn from(why: String) -> Self {
        Self::Broken(why)
    }
}

impl From<ApplyProblem> for Miss {
    fn from(p: ApplyProblem) -> Self {
        if p.kind == Trouble::Cancelled {
            return Self::Stopped;
        }
        let all: Vec<String> = std::iter::once(p.title).chain(p.detail).collect();
        Self::Broken(all.join(" "))
    }
}

impl Miss {
    /// ข้อความให้หน้าจอ
    fn text(self) -> String {
        match self {
            Self::Stopped => "หยุดแล้ว".into(),
            Self::Broken(why) => why,
        }
    }
}

/// ขนาดไฟล์เป็น KB ปัดขึ้น ตัวเลขที่บอกจะได้ไม่น้อยกว่าของจริง
fn kb(bytes: u64) -> String {
    format!("{} KB", comma(bytes.div_ceil(1024)))
}

#[cfg(test)]
mod make_tests;
#[cfg(test)]
mod press_tests;
#[cfg(test)]
mod roll_tests;
#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
