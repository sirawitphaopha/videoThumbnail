//! เทียบเฟรมเดียวกันจากหลายไฟล์ และคะแนนภาพ (ROADMAP ข้อ 67 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ช่วง 4 · รายงานข้อ 17)
//! 🔴 ภาพที่ให้เป็นภาพจริงของไฟล์ ปรับอะไรบอกใน notes ทุกครั้ง · จับคู่ด้วยเวลา ไม่ใช่เลขเฟรม · ไฟล์หนังอ่านอย่างเดียวทั้งโฟลเดอร์
//! เวลาทุกค่าเป็นวินาทีนับจากต้นไฟล์ (start_time) แบบเดียวกับหน้าดูหนังและหน้าฉาก · เวลาในไฟล์ + offset = เวลาในต้นฉบับ
//!
//! film.rs หนังหนึ่งไฟล์ tool.rs เรียก ffmpeg small.rs ภาพเทาเล็กของช่วงหนึ่ง
//! open.rs ข้อมูลไฟล์กับต้นฉบับ known.rs ระยะที่โปรแกรมรู้เอง · pick.rs เลือกเฟรม
//! link.rs หาเฟรมที่ตรงกันสามจุด align.rs เลื่อนสองช่วงให้ทับกัน alike.rs ความเหมือนของสองภาพ
//! still.rs ภาพเต็มหนึ่งเฟรม look.rs ขนาดกับสีของภาพ glow.rs HDR จริงหรือแค่ป้าย shots.rs คำขอซ้อนกับที่เก็บ diff.rs จุดต่าง
//! store.rs ชุดกับระยะที่จำไว้ desk.rs ของที่ใช้ร่วมกัน cmds.rs คำสั่งของหน้าจอ
use serde::{Deserialize, Serialize};

mod align;
mod alike;
pub mod cmds;
mod desk;
mod diff;
mod film;
mod glow;
mod known;
mod link;
mod look;
mod open;
mod pick;
pub mod score;
mod shots;
mod small;
mod still;
mod store;
mod tool;

/// ชนิดของไฟล์ ขึ้นเป็นแท็กบนจอ (รายงานข้อ 14.10.7)
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Original,
    Encoded,
    Cut,
    #[default]
    Other,
}

/// รู้ระยะของไฟล์นี้จากไหน
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sure {
    /// โปรแกรมเป็นคนทำไฟล์นี้ จดไว้แล้ว
    Known,
    /// หาให้จากหน้าตาภาพ
    Matched,
    /// ผู้ใช้เลื่อนเอง
    Manual,
    #[default]
    None,
}

/// ข้อมูลที่ขึ้นข้างชื่อไฟล์ ไม่รู้ค่าไหนเป็น 0 หรือว่าง
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Facts {
    pub codec: String,
    /// ขนาดที่เก็บในไฟล์ หลังหมุนตามป้าย
    pub width: u32,
    pub height: u32,
    pub fps: f64,
    pub bits: u8,
    pub hdr: String,
    /// ของภาพ ไม่รวมเสียงเมื่อแยกได้
    pub kbps: u64,
    pub size: u64,
    /// ค่าที่ใช้เข้ารหัสแบบย่อ
    pub line: String,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CompareFile {
    pub path: String,
    /// เลขเรื่องบนชั้น
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    pub label: String,
    pub kind: Kind,
    pub offset: f64,
    pub sure: Sure,
    pub facts: Facts,
}

/// ชุดที่เทียบ ชุดที่ยังไม่บันทึก id ว่าง · frames วินาทีของต้นฉบับ
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CompareSet {
    pub id: String,
    pub name: String,
    /// มิลลิวินาทีนับจาก 1970
    pub made: i64,
    /// ที่อยู่ของต้นฉบับ
    pub base: String,
    pub files: Vec<CompareFile>,
    pub frames: Vec<f64>,
}

impl CompareSet {
    /// ที่อยู่ไฟล์ทุกช่องในชุดนี้
    fn places(&mut self) -> impl Iterator<Item = &mut String> {
        let files = self.files.iter_mut().map(|f| &mut f.path);
        std::iter::once(&mut self.base).chain(files)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Size {
    pub width: u32,
    pub height: u32,
}

impl std::fmt::Display for Size {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} × {}", self.width, self.height)
    }
}

/// ภาพหนึ่งเฟรมของไฟล์หนึ่ง
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct CompareShot {
    /// ไฟล์หนัง
    pub path: String,
    /// ไฟล์ PNG
    pub file: String,
    /// None คือเฟรมเรตแปรผัน ต้องอ่านตารางเฟรมทั้งไฟล์ ถามต่อด้วย cmp_number
    pub frame: Option<u64>,
    /// เวลาในไฟล์หนังของเฟรมนี้
    pub pts: f64,
    /// I P B ว่างคือไฟล์ไม่บอก
    #[serde(rename = "type")]
    pub kind: String,
    /// ขนาดจริงในไฟล์
    pub width: u32,
    pub height: u32,
    /// ขนาดของ PNG
    pub shown: Size,
    /// สิ่งที่ทำกับภาพ ว่างคือตรงกับไฟล์ทุกจุด
    pub notes: Vec<String>,
}

/// ที่อยู่แบบที่ใช้เทียบ Windows ไม่แยกตัวใหญ่ตัวเล็กและรับเครื่องหมายคั่นได้สองแบบ
fn key(path: &str) -> String {
    path.replace('/', "\\").to_lowercase()
}

#[cfg(test)]
#[path = "testkit_tests.rs"]
mod testkit;
