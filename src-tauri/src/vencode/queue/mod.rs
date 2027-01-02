//! คิวของหน้า encode (BUGS ข้อ 1069 · รายงานข้อ 18.2.7 ถึง 18.2.9 18.7.4) · คิวตัวเดียวอยู่ฝั่งนี้ หน้าจอแค่แสดงกับสั่ง เปลี่ยนหน้างานไม่หยุด
//! store.rs ตัวคิวกับทางแก้ทุกทาง file.rs ไฟล์ encode-queue.json · intake.rs รับไฟล์กับอ่านเบื้องหลัง sources.rs ผลอ่านที่จำไว้
//! looks.rs หาขอบดำกับภาพสลับเส้นเบื้องหลัง · edit.rs คำสั่งแก้รายการ langs.rs กฎภาษา · start.rs ตรวจก่อนเริ่ม space.rs ที่ว่าง run.rs เดินคิว notice.rs ข้อความแจ้งเตือน
//! aim.rs หา crf ของเรื่องที่ตั้งคะแนนไว้ เป็นขั้นแรกก่อนแปลง (แผน encode ชั้น 4.3)
//! timer.rs ตั้งเวลาเริ่มกับจุดพัก (แผน encode ชั้น 5.4)
//! parts.rs ท่อนที่เก็บไว้ทำต่อของแต่ละเรื่อง ไม่ให้เหลือค้างโดยไม่มีใครรู้ (BUGS ข้อ 1164)
//! follow.rs ไฟล์ที่ย้ายหรือถูกแก้จากในโปรแกรม เรื่องในคิวตามไป (BUGS ข้อ 1212)
//! trash.rs ส่งต้นฉบับลงถังขยะ · host.rs ของนอกคิวที่คิวต้องใช้ ของจริงอยู่ real.rs เทสใส่ของปลอม · cmds.rs คำสั่งของหน้าจอ
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::look::EncodeLook;
use super::power::After;
use super::segment::SegmentsKept;
use super::size::Estimate;
use super::spec::{EncodeJob, EncodeResult};
use super::target::CrfFound;
use crate::app::finish::ApplyProblem;

mod aim;
pub mod cmds;
mod edit;
mod file;
mod follow;
mod host;
mod intake;
mod langs;
mod looks;
mod memory;
mod notice;
mod parts;
mod real;
mod run;
mod sources;
mod space;
mod start;
mod store;
mod timer;
mod trash;

pub use follow::{edited, followed};
pub use intake::{AddFile, Recipe, videos_in};
pub use sources::Sources;
pub use store::Queue;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EncodeState {
    #[default]
    Wait,
    Work,
    Done,
    Fail,
    /// ผู้ใช้สั่งหยุดเอง
    Stop,
}

/// เหตุที่ทำไม่ได้ให้คนอ่าน · kind busy empty folder settings space cancelled trash preset broken score other และทุกชนิดของ ApplyProblem
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct QueueProblem {
    pub kind: String,
    pub title: String,
    pub detail: Vec<String>,
}

impl QueueProblem {
    pub fn new(kind: &str, title: impl Into<String>, detail: Vec<String>) -> Self {
        Self {
            kind: kind.into(),
            title: title.into(),
            detail,
        }
    }
}

impl From<ApplyProblem> for QueueProblem {
    fn from(p: ApplyProblem) -> Self {
        Self::new(p.kind.as_str(), p.title, p.detail)
    }
}

impl From<String> for QueueProblem {
    fn from(title: String) -> Self {
        Self::new("other", title, vec![])
    }
}

/// หนึ่งเรื่องในคิว · ทุกช่องมีค่าตั้งต้น ไฟล์คิวรุ่นเก่าเปิดได้
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeItem {
    /// ไม่ซ้ำข้ามการเปิดโปรแกรม
    pub id: String,
    /// out_dir ว่างคือใช้โฟลเดอร์ในค่าตั้งตอนเริ่ม
    pub job: EncodeJob,
    /// รหัสชุด ว่างคือค่าที่ตั้งเอง
    pub preset: String,
    pub preset_name: String,
    pub title: String,
    /// เลขเรื่องบนชั้น
    pub movie: Option<String>,
    /// มาจากคลังหนังผู้ใหญ่
    pub adult: bool,
    pub state: EncodeState,
    /// ผลของ venc_source ไว้แสดงอย่างเดียว ไม่มีคือยังไม่ได้อ่าน
    /// 🔴 เก็บเป็น JSON ไม่ใช่ SourceInfo ตั้งใจ SourceInfo มีช่องที่ไม่ได้บันทึก เอาตัวที่อ่านคืนไปคิดต่อจะได้เวลากับเฟรมเรตผิด
    pub source: Option<Value>,
    /// อ่านไฟล์ไม่ได้เพราะอะไร
    pub bad: Option<String>,
    /// ขอบดำกับภาพสลับเส้นที่หาได้ ไม่มีคือยังหาไม่เสร็จหรือหาไม่ได้ (looks.rs)
    pub look: Option<EncodeLook>,
    pub problem: Option<QueueProblem>,
    pub result: Option<EncodeResult>,
    /// ล้างเมื่อค่าเปลี่ยน
    pub estimate: Option<Estimate>,
    /// ผลหา crf ที่ยังตรงกับค่าตอนนี้ ล้างพร้อม estimate
    pub found: Option<CrfFound>,
    /// ท่อนที่เสร็จแล้วเก็บไว้ทำต่อ มีเฉพาะเรื่องที่หยุด ล้ม หรือปิดโปรแกรมกลางทาง
    #[serde(skip_serializing_if = "Option::is_none")]
    pub segments: Option<SegmentsKept>,
    /// ส่งต้นฉบับลงถังขยะแล้ว
    pub trashed: bool,
    /// มิลลิวินาทีนับจาก 1970
    pub added: i64,
    pub finished: Option<i64>,
    /// ผู้ใช้เลือกแทร็กเอง โปรแกรมไม่ตั้งให้ตามชุดแล้ว (langs.rs)
    pub own_tracks: bool,
    /// จุดพัก จบเรื่องนี้แล้วคิวไม่หยิบเรื่องถัดไป (timer.rs)
    pub halt: bool,
}

/// คิวทั้งก้อนที่ส่งหน้าจอ
#[derive(Clone, Debug, Default, Serialize)]
pub struct EncodeQueue {
    pub items: Vec<EncodeItem>,
    pub running: bool,
    /// จบเรื่องที่ทำอยู่แล้วไม่หยิบเรื่องถัดไป
    pub pausing: bool,
    pub stopping: bool,
    pub after: After,
    /// อ่าน encode-queue.json ไม่ได้เพราะอะไร
    pub broken: Option<String>,
    /// จดผลล่าสุดลงไฟล์คิวไม่ได้เพราะอะไร ปิดโปรแกรมตอนนี้แล้วผลนั้นหาย
    pub unwritten: Option<String>,
    /// เวลาที่ตั้งให้เริ่มเอง มิลลิวินาทีนับจาก 1970
    #[serde(rename = "startAt")]
    pub start_at: Option<i64>,
    /// เริ่มเองไม่ได้เพราะอะไร ค้างไว้จนกว่าผู้ใช้จะอ่าน
    pub missed: Option<QueueProblem>,
}

/// ผลของคิวหนึ่งรอบที่ทำจนหมด
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
pub struct Finished {
    pub done: u32,
    pub failed: u32,
    /// แปลงเสร็จแต่ต้นฉบับมีจุดเสีย นับอยู่ใน done แล้ว
    pub damaged: u32,
    /// ไบต์ที่เล็กลงรวม ติดลบคือใหญ่ขึ้น
    pub saved: i64,
    pub after: After,
}

#[cfg(test)]
#[path = "bench_tests.rs"]
mod bench;
#[cfg(test)]
mod engine_tests;
#[cfg(test)]
mod flow_tests;
#[cfg(test)]
#[path = "paper_tests.rs"]
mod paper;
#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(super) mod testkit;
