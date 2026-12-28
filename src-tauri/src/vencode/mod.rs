//! ระบบ encode แปลงไฟล์วิดีโอ (ROADMAP ข้อ 26 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md)
//! ไม่ใช้ชื่อ encode เฉย ๆ เพราะระบบเสียงมี audio/encode อยู่แล้ว · ไฟล์หนังต้นทางอ่านอย่างเดียว ไม่มีจุดไหนในโฟลเดอร์นี้แก้ ย้าย หรือลบ
//! ยกเว้น queue/trash.rs ที่เดียว ส่งต้นฉบับลงถังขยะเมื่อผู้ใช้กดเองและผ่านครบทุกด่าน
//!
//! ค่าที่ตั้งอยู่ spec.rs ค่าปรับภาพ picture.rs · ตารางตัวเข้ารหัส codecs.rs codec_table.rs codec_gpu.rs กล่องไฟล์ containers.rs ค่าละเอียด params.rs ชุดตั้งต้น presets.rs
//! แบ่งหนังยาวเป็นท่อน ทำพร้อมกันและทำต่อหลังปิดเครื่อง อยู่ segment/ (BUGS ข้อ 1164)
//! ก่อนเริ่ม source.rs อ่านต้นทาง timing.rs ดูเฟรมเรต tracks.rs เลือกแทร็ก problems.rs ไล่ค่าที่ขัดกัน size.rs คิดขนาด
//! ปรับภาพ (BUGS ข้อ 1074) look/ หาขอบดำกับภาพสลับเส้น filters/ กราฟตัวกรอง setup.rs วัดเวลากับเตรียมของ burn.rs script.rs ซับที่ฝัง preview.rs ภาพก่อนกับหลัง
//! ตั้งค่าละเอียด (BUGS ข้อ 1075) advanced.rs คำสั่งของหน้าต่าง fields.rs ช่องทุกช่อง pieces.rs คำสั่งที่รู้ว่าแต่ละตัวมาจากช่องไหน rate.rs คุมคุณภาพ parse/ อ่านคำสั่งของคนอื่น gpu.rs ลองการ์ดจอ
//! zones.rs ช่วงเวลาเป็นเฟรม devices.rs levels.rs เครื่องเล่นปลายทางกับระดับที่ภาพต้องใช้ problems_*.rs ข้อที่ขัดกันแยกตามเรื่อง card_turn.rs การ์ดที่ทำได้ทีละงาน
//! ตัวเข้ารหัสต้นฉบับแทน ffmpeg อยู่ exe/ (BUGS ข้อ 1154) order.rs คำสั่งหนึ่งรอบไม่ว่าจะใช้ตัวไหน
//! ข้อมูล Dolby Vision กับ HDR10+ รายเฟรมอยู่ dynamic/ (BUGS ข้อ 1169) อ่านก่อนเข้ารหัส ใส่กลับหลังเข้ารหัส
//! ชั้นไฟล์ที่แปลงแล้วอยู่ shelf/ (BUGS ข้อ 1105) อ่านรายการจาก history.rs
//! ตั้งคะแนนแล้วหา crf ให้อยู่ target/ หาเรื่องที่คุ้มจะแปลงในคลังอยู่ worth/ (BUGS ข้อ 1160)
//! คิวของหน้า encode อยู่ queue/ · mine.rs ชุดที่ผู้ใช้บันทึก history.rs รายการไฟล์ที่แปลงแล้ว power.rs กันหลับกับปิดเครื่อง slots.rs เลขงานที่กำลังทำ (BUGS ข้อ 1069)
//! ตอนทำ run.rs เดินทีละขั้น video_stage.rs เข้ารหัสภาพ rest.rs sound.rs args.rs mux.rs mux_mkv.rs verify.rs · proc.rs เรียกเครื่องมือ scratch.rs โฟลเดอร์ชั่วคราว meter.rs ความคืบหน้า why.rs เหตุที่ล้ม
use std::collections::BTreeMap;
use std::path::Path;

use serde::{Deserialize, Serialize};

pub mod advanced;
pub(crate) mod args;
pub mod auto;
mod burn;
mod card_turn;
mod chapters;
pub mod choice;
pub mod cmds;
mod codec_gpu;
mod codec_table;
pub mod codecs;
pub mod containers;
mod count;
mod devices;
pub mod disc;
pub mod dynamic;
mod encoder_name;
pub mod exe;
mod fields;
mod filters;
mod forced;
mod gpu;
mod grain;
pub mod history;
pub mod lab;
mod levels;
pub mod look;
mod meter;
pub mod mine;
mod mux;
mod mux_mkv;
pub mod onscreen;
mod order;
mod params;
mod parse;
pub mod picture;
mod pieces;
pub mod power;
pub mod presets;
pub mod preview;
pub mod problems;
mod problems_device;
mod problems_filters;
mod problems_params;
mod problems_picture;
mod problems_tracks;
mod problems_view;
mod problems_zones;
pub(crate) mod proc;
pub mod proof;
pub mod queue;
mod rate;
mod rehearsal;
mod rest;
pub mod run;
pub(crate) mod scratch;
mod script;
pub mod segment;
pub(crate) mod setup;
pub mod shelf;
mod side_files;
pub mod size;
pub(crate) mod slots;
mod sound;
pub mod source;
mod source_parse;
pub mod spec;
mod split;
pub mod target;
pub(crate) mod text;
pub(crate) mod timing;
mod tracks;
mod verify;
mod video_stage;
mod view;
mod why;
pub mod worth;
mod zones;

/// ของรอบตัวที่งานหนึ่งงานใช้ · คำสั่ง Tauri กับเทสสร้างก้อนนี้เอง เครื่องยนต์ไม่รู้จัก Tauri
#[derive(Clone, Copy)]
pub struct Ctx<'a> {
    pub tools: &'a Path,
    /// โฟลเดอร์ชั่วคราวของโปรแกรม
    pub work: &'a Path,
    /// โฟลเดอร์ตัวแปลงเสียงที่ผู้ใช้ใส่เอง
    pub user_encoders: &'a Path,
    /// idle normal
    pub priority: &'a str,
    /// ขนาดไฟล์ใหม่ที่คาดจากการลองเข้ารหัสจริง ใช้เช็กที่ว่างแทนการเดาจากจำนวนจุดภาพ
    pub expect: Option<u64>,
    pub stop: &'a (dyn Fn() -> bool + Sync),
    pub emit: &'a dyn Fn(Step),
}

/// ของรอบตัวแบบไม่บอกความคืบหน้า ส่งข้ามเธรดได้ · เธรดลูกสร้าง Ctx ของตัวเองจากก้อนนี้
#[derive(Clone, Copy)]
pub struct Quiet<'a> {
    tools: &'a Path,
    work: &'a Path,
    user_encoders: &'a Path,
    priority: &'a str,
    pub stop: &'a (dyn Fn() -> bool + Sync),
}

impl<'a> Ctx<'a> {
    pub fn quiet(&self) -> Quiet<'a> {
        Quiet {
            tools: self.tools,
            work: self.work,
            user_encoders: self.user_encoders,
            priority: self.priority,
            stop: self.stop,
        }
    }
}

impl<'a> Quiet<'a> {
    pub fn cx(&self) -> Ctx<'a> {
        Ctx {
            tools: self.tools,
            work: self.work,
            user_encoders: self.user_encoders,
            priority: self.priority,
            expect: None,
            stop: self.stop,
            emit: &|_| {},
        }
    }
}

/// ความคืบหน้าที่ส่งให้หน้าจอ
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct Step {
    pub phase: String,
    /// ของทั้งงาน 0 ถึง 100
    pub pct: f64,
    /// วินาทีที่เหลือ
    pub eta: Option<f64>,
    pub fps: Option<f64>,
    pub bytes: u64,
    /// ทุกท่อนของงานที่แบ่งท่อน งานอื่นไม่มีช่องนี้
    #[serde(skip_serializing_if = "Option::is_none")]
    pub segments: Option<segment::SegmentsNow>,
}

impl Step {
    /// งานที่เป็นแค่ช่วงหนึ่งของทั้งแถบ · ยังไม่ใช่ช่วงสุดท้ายบอกเวลาที่เหลือไม่ได้ ไม่รู้ว่าช่วงถัดไปนานแค่ไหน
    #[must_use]
    pub(crate) fn within(self, [from, to]: [f64; 2]) -> Self {
        Self {
            pct: from + (to - from) * self.pct / 100.0,
            eta: self.eta.filter(|_| to >= 100.0),
            ..self
        }
    }
}

/// คำสั่งเป็นข้อความที่พิมพ์ใน Command Prompt ได้
fn command_text(tool: &str, args: &[String]) -> String {
    crate::audio::encode::text_of(&[crate::audio::encode::Step {
        tool: tool.into(),
        args: args.to_vec(),
    }])
}

/// ค่าตั้งของระบบ encode (store.rs ช่อง encode · BUGS ข้อ 1065)
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct EncodeSet {
    /// โฟลเดอร์เก็บไฟล์ที่แปลง ว่าง = ยังไม่เคยเลือก หน้า encode ถามครั้งแรก (รายงานข้อ 18.7.6)
    pub dir: String,
    /// ทำพร้อมกันกี่เรื่อง 1 ถึง 8 ตั้งต้นทีละเรื่อง (ข้อ 18.2.7)
    pub jobs: u8,
    /// "idle" ให้โปรแกรมอื่นใช้เครื่องก่อน (ตั้งต้น) | "normal" แบ่งเครื่องเท่ากับงานอื่นของโปรแกรม
    pub priority: String,
    /// ตัวเข้ารหัสที่ผู้ใช้เพิ่มเองและลองผ่านแล้ว เขียนผ่าน venc_exe_add กับ venc_exe_remove เท่านั้น
    pub exes: Vec<exe::EncoderExe>,
    /// ตัวตั้งต้นของแต่ละชนิด เช่น x265 กับเลขใน exes · ไม่มีชนิดนั้นคือตัวที่แนบ
    pub exe_default: BTreeMap<String, String>,
    /// แม่แบบชื่อไฟล์ใหม่ แยกโฟลเดอร์ด้วย \ ว่างคือชื่อเดิม (auto/names.rs)
    pub name_rule: String,
    /// ซ้อมสองวินาทีก่อนแปลงทั้งเรื่อง (rehearsal.rs)
    pub rehearse: bool,
}

impl Default for EncodeSet {
    fn default() -> Self {
        Self {
            dir: String::new(),
            jobs: 1,
            priority: "idle".into(),
            exes: vec![],
            exe_default: BTreeMap::new(),
            name_rule: String::new(),
            rehearse: true,
        }
    }
}

impl EncodeSet {
    /// ค่าที่อยู่นอกรายการกลับเป็นค่าตั้งต้น (store_clean.rs)
    pub fn sanitized(mut self) -> Self {
        let d = Self::default();
        self.dir = self.dir.trim().to_string();
        // แม่แบบที่ใช้ไม่ได้กลับไปใช้ชื่อเดิม ไม่ปล่อยให้ล้มทุกเรื่องตอนตีสอง
        self.name_rule = self.name_rule.trim().to_string();
        if auto::names::check(&self.name_rule).is_err() {
            self.name_rule.clear();
        }
        if !(1..=8).contains(&self.jobs) {
            self.jobs = d.jobs;
        }
        if !["idle", "normal"].contains(&self.priority.as_str()) {
            self.priority = d.priority;
        }
        self
    }
}

#[cfg(test)]
mod burn_run_tests;
#[cfg(test)]
mod encode_tests;
#[cfg(test)]
mod full_tests;
#[cfg(test)]
mod golden_tests;
#[cfg(test)]
mod late_tests;
#[cfg(test)]
#[path = "picture_kit_tests.rs"]
mod picture_kit;
#[cfg(test)]
mod picture_run_tests;
#[cfg(test)]
mod preview_run_tests;
#[cfg(test)]
mod rows_tests;
#[cfg(test)]
#[path = "testkit_tests.rs"]
pub(crate) mod testkit;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod truth_tests;
#[cfg(test)]
mod world_tests;
