//! ชั้นไฟล์ที่แปลงแล้ว ทั่วไปกับผู้ใหญ่ (BUGS ข้อ 1105 · แผน encode ชั้น 1.5 · รายงานข้อ 1.29 1.32 1.34 ถึง 1.39)
//! รายการมาจาก encodes.json (vencode/history.rs) ไม่ได้มาจากการอ่านโฟลเดอร์ ไฟล์หายจากดิสก์แล้วรายการยังอยู่ พร้อมบอกว่าหาไฟล์ไม่เจอ
//! ปกกับข้อมูลโยงจากเรื่องต้นทาง ไม่คัดลอก · 🔴 ไฟล์ต้นฉบับไม่ถูกแตะจากโฟลเดอร์นี้เลย ลบได้เฉพาะไฟล์ที่แปลงเอง (act.rs)
//!
//! list.rs ประกอบรายการ · presence.rs ไฟล์ยังอยู่ไหม · films.rs เรื่องต้นทางในคลัง · for_library.rs บอกตัวอ่านโฟลเดอร์ว่าไฟล์ไหนขึ้นชั้น
//! facts.rs ข้อมูลก่อนกับหลัง changes.rs ค่าที่ต่างจากชุด line.rs บรรทัดย่อ · covers/ ปกขนาดเต็มที่เก็บไว้ · cmds.rs คำสั่งของหน้าจอ
use std::path::Path;

use serde::Serialize;

use super::history::{Encoded, Score};
use super::parse::embedded;
use super::spec::{Borders, Burn, EncodeSpec, TrackPick, Zone};
use super::target::AimedCrf;

mod act;
pub mod changes;
pub mod cmds;
mod covers;
pub mod facts;
mod films;
mod for_library;
mod line;
mod list;
pub mod presence;

pub use cmds::{changed, edited, followed, keep_covers, seen, start};
pub use for_library::for_library;

pub(super) use crate::scene::key;
use changes::Change;
use facts::Facts;
use presence::Away;

/// หนึ่งเรื่องบนชั้นไฟล์ที่แปลง
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EncodedItem {
    pub id: String,
    /// มิลลิวินาทีนับจาก 1970
    pub at: i64,
    pub title: String,
    pub adult: bool,
    pub src: String,
    pub src_size: u64,
    pub src_here: bool,
    /// ต้นฉบับไม่อยู่เพราะอะไร ว่างคืออยู่
    pub src_away: Away,
    /// เลขเรื่องต้นทางบนชั้น ยังมีเลขได้แม้เรื่องนั้นไม่อยู่ในคลังแล้ว
    pub movie: Option<String>,
    pub movie_here: bool,
    pub path: String,
    pub size: u64,
    pub here: bool,
    pub away: Away,
    pub cover: Option<String>,
    /// กว้างหารสูง
    pub cover_aspect: Option<f32>,
    pub times: u32,
    pub on_shelf: bool,
    pub preset: String,
    pub preset_name: String,
    /// ค่าที่ใช้แบบย่อ เช่น x265 crf 20 preset slow 10 บิต
    pub line: String,
    pub duration: f64,
    pub took: f64,
    /// ความเร็วตอนแปลง เฟรมต่อวินาที
    pub fps: f64,
    pub damaged: bool,
    /// ตัดมาแค่ช่วงเดียว เทียบขนาดกับต้นฉบับทั้งเรื่องไม่ได้
    pub cut: bool,
    /// ต้นฉบับลงถังขยะแล้ว
    pub trashed: bool,
}

/// รายละเอียดของเรื่องที่เปิดแผง
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EncodedMore {
    pub item: EncodedItem,
    pub spec: EncodeSpec,
    /// ของเรื่องนี้เอง ไม่อยู่ในชุด · แปลงใหม่แล้วต้องได้ไฟล์แบบเดิม
    pub tracks: Vec<TrackPick>,
    pub cut: Option<[f64; 2]>,
    pub crop: Option<Borders>,
    pub burn: Option<Burn>,
    pub zones: Vec<Zone>,
    pub changed: Vec<Change>,
    pub commands: Vec<String>,
    pub encoder: String,
    /// แรมสูงสุดของตัวเข้ารหัส ไบต์ ศูนย์คือไม่รู้
    pub ram: u64,
    pub started: i64,
    pub finished: i64,
    pub before: Facts,
    pub after: Facts,
    pub notes: Vec<String>,
    /// วัดทั้งไฟล์ทีหลัง
    pub score: Option<Score>,
    /// crf ที่หาให้ตอนแปลง คะแนนเป็นของฉากที่ลอง
    pub found: Option<AimedCrf>,
    /// ใบตรวจเทียบต้นฉบับ ว่างคือแปลงก่อนมีใบตรวจ
    pub proof: Vec<super::proof::Row>,
}

impl EncodedMore {
    fn of(e: Encoded, item: EncodedItem, changed: Vec<Change>) -> Self {
        let before = e.before.clone().unwrap_or_else(|| Facts::hint_before(&e));
        let after = e.after.clone().unwrap_or_else(|| Facts::hint_after(&e));
        Self {
            item,
            changed,
            started: e.at - (e.result.took * 1000.0) as i64,
            finished: e.at,
            before,
            after,
            spec: e.spec,
            tracks: e.tracks,
            cut: e.cut,
            crop: e.crop,
            burn: e.burn,
            zones: e.zones,
            commands: e.result.commands,
            encoder: e.result.encoder,
            ram: e.result.ram,
            notes: e.result.notes,
            found: e.result.found,
            proof: e.result.proof,
            score: e.score,
        }
    }
}

/// ค่าที่ใช้เข้ารหัสแบบย่อของไฟล์ไหนก็ได้ · ไม่ได้แปลงในโปรแกรมนี้ อ่านจากที่ x264 กับ x265 ฝังไว้ในไฟล์ ไม่มีได้ข้อความว่าง (หน้าเทียบเฟรม)
pub fn line_of(tools: &Path, file: &Path, spec: Option<&EncodeSpec>) -> String {
    let embedded = || {
        embedded::of_file(tools, file, EncodeSpec::default())
            .ok()
            .map(|e| e.spec)
    };
    let spec = spec.cloned().or_else(embedded);
    spec.map(|s| line::short(&s)).unwrap_or_default()
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
