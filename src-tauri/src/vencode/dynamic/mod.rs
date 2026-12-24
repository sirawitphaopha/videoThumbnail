//! ข้อมูลความสว่างรายฉากของ Dolby Vision กับ HDR10+ ติดไปกับไฟล์ที่แปลง (BUGS ข้อ 1169 · รายงานข้อ 7.5.2 7.5.3 18.6.2)
//! ทำแบบเดียวกับ dovi_tool กับ hdr10plus_tool อ่านข้อมูลออกจากต้นฉบับก่อนเข้ารหัส แล้วใส่กลับในภาพที่เข้ารหัสเสร็จ
//! ตัวเข้ารหัสไม่ต้องรู้จักข้อมูลนี้เลย จึงใช้ได้ทั้ง H.265 กับ AV1 ตัวที่แนบ ตัวต้นฉบับ และการ์ดจอ และไม่ต้องบังคับตั้งเพดานบิตเรต
//! plan.rs ตัดสินว่าเก็บได้ไหมก่อนเริ่ม · pull.rs อ่านออกมา · area.rs แก้ขอบดำตามภาพที่ตัดหรือย่อ · put.rs ใส่กลับ · check.rs อ่านกลับเทียบทุกเฟรม
//! light.rs กราฟความสว่างของหน้า MediaInfo · layer.rs ชั้นเสริมของแผ่น · hevc.rs av1.rs ข้อมูลอยู่ตรงไหนในสตรีม · boxes.rs ไฟล์พัก MP4
mod area;
mod av1;
pub(super) mod boxes;
mod check;
pub mod cmds;
mod hevc;
mod layer;
mod light;
pub mod plan;
mod pull;
mod put;

pub use check::check;
pub use layer::layer;
pub use pull::{Pulled, pull};
pub use put::put;

/// ข้อมูลของเฟรมเดียว ไบต์ล้วน ไม่มีส่วนที่ขึ้นกับว่าเก็บในสตรีมชนิดไหน
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Meta {
    /// RPU ของ Dolby Vision ขึ้นต้นด้วย 0x19 จบด้วย 0x80
    pub rpu: Option<Vec<u8>>,
    /// ก้อน T.35 ของ HDR10+ ขึ้นต้นด้วยรหัสประเทศ 0xB5
    pub plus: Option<Vec<u8>>,
}

/// ก้อน T.35 นี้คือ HDR10+ · รหัสประเทศ ผู้ให้ทะเบียน Samsung แบบที่ 1 โปรแกรมที่ 4
fn is_plus(text: &[u8]) -> bool {
    text.starts_with(&[0xb5, 0x00, 0x3c, 0x00, 0x01, 0x04])
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(crate) mod testkit;
#[cfg(test)]
mod tests;
