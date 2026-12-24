//! ห้องลองค่า ลองเข้ารหัสฉากสั้นด้วยหลายระดับ แล้วเทียบภาพ ขนาด คะแนน และเวลา (แผน encode ชั้น 4.2 · รายงานข้อ 7.7.2 7.7.5 18.5.7)
//! ใช้กราฟตัวกรอง คำสั่ง และตัวคาดขนาดตัวเดียวกับตอนแปลงจริง ผลที่ลองจึงตรงกับที่จะได้
//! 🔴 ไฟล์หนังอ่านอย่างเดียว ไฟล์ลองอยู่โฟลเดอร์ชั่วคราวของโปรแกรม ลบเมื่อปิดห้อง · หยุดกลางทางแล้วไม่มีโปรเซสหรือไฟล์ทำค้าง
//!
//! scenes.rs เลือกฉาก · vary.rs ใส่ค่าที่ลองลงงาน · run.rs เดินทีละระดับ trial.rs ลองหนึ่งฉาก reference.rs ภาพที่เอามาเทียบ
//! home.rs ที่เก็บไฟล์ลองกับภาพ และบอกหน้าเทียบว่าไฟล์ไหนมาจากไหน · cmds.rs คำสั่งของหน้าจอ
use serde::{Deserialize, Serialize};

use super::spec::{EncodeJob, EncodeSpec};
use crate::app::finish::{ApplyProblem, cancelled, fail};
use crate::compare::CompareShot;
use crate::compare::score::{Miss, Score, ScoreKind};

pub mod cmds;
mod home;
pub(crate) mod reference;
mod run;
mod scenes;
pub(crate) mod trial;
mod vary;

pub(crate) use home::{TrialFile, trials};

/// ไม่แตะต้นฉบับ บอกทุกครั้งที่หยุดหรือล้ม
const UNTOUCHED: &str = "ไฟล์ต้นฉบับไม่ถูกแตะ";

/// ฉากนี้ลองเพราะอะไร
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SceneWhy {
    Dark,
    Fast,
    /// ไล่สีเรียบ
    Flat,
    /// ฉากที่จำไว้
    Saved,
}

/// วินาทีของต้นฉบับ to ไม่รวม
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LabScene {
    pub why: SceneWhy,
    pub from: f64,
    pub to: f64,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub note: String,
}

/// ลองอะไร
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(untagged)]
pub enum LabVary {
    /// ค่าเดียวหลายระดับ · field คือชื่อช่องแบบเดียวกับ Problem.field ไม่มี video. นำหน้า
    Field { field: String, values: Vec<String> },
    /// ค่าเดียวกันด้วยตัวเข้ารหัสสองตัว ว่างคือตัวที่แนบ
    Exe { exe: [String; 2] },
}

/// งานที่สั่งลอง
#[derive(Clone, Debug)]
pub struct LabAsk {
    pub id: String,
    pub path: String,
    pub spec: EncodeSpec,
    pub vary: LabVary,
    pub scenes: Vec<LabScene>,
    pub scores: Vec<ScoreKind>,
    /// ขอบที่ตัด ซับที่ฝัง ช่วง และแทร็กของเรื่องนี้
    pub job: Option<EncodeJob>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CellState {
    #[default]
    Work,
    Done,
    Fail,
    Stop,
}

/// ขนาดของทั้งไฟล์ที่คาด รวมเสียงกับซับ
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct WholeSize {
    pub bytes: u64,
    pub low: u64,
    pub high: u64,
}

/// ผลของระดับหนึ่ง
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct LabCell {
    /// ตรงกับที่ส่งมาทุกตัวอักษร
    pub value: String,
    pub state: CellState,
    /// ไฟล์ลองทุกฉากรวมกัน
    pub bytes: u64,
    pub whole: Option<WholeSize>,
    /// เวลาที่คาดว่าทั้งเรื่องจะใช้
    pub seconds: f64,
    /// เฟรมต่อวินาทีตอนเข้ารหัส
    pub fps: f64,
    pub scores: Vec<Score>,
    /// หนึ่งภาพต่อหนึ่งฉาก
    pub shots: Vec<CompareShot>,
    /// ล้มเพราะอะไร
    pub why: String,
}

/// การวัดหรือถอดภาพที่ไม่สำเร็จ เป็นก้อนเดียวกับข้อผิดพลาดอื่นของ encode
pub(crate) fn stumbled(miss: Miss) -> ApplyProblem {
    match miss {
        Miss::Stopped => cancelled(UNTOUCHED, None),
        Miss::Broken(why) => fail("tool", "วัดคะแนนไม่สำเร็จ", vec![why]),
    }
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
#[cfg(test)]
mod tests;
