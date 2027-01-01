//! ชนิดข้อมูลของ AI แนะนำช่วงที่ส่งหน้าจอ (สัญญากับหน้าจอ src/lib/api/filmHint.ts · BUGS ข้อ 1231)
use serde::{Deserialize, Serialize};

use crate::filmtag::book::Kind;

/// ฟังด้วยโมเดลไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Hear {
    /// ตัวหลักตัวเดียว
    One,
    /// เพิ่มตัวที่สอง
    Two,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct HintSet {
    /// ดูภาพทุกกี่วินาที ไม่มีคือไม่ดูภาพ
    pub look: Option<u32>,
    pub hear: Option<Hear>,
    pub sounds: bool,
}

impl HintSet {
    pub fn checked(self) -> Result<Self, String> {
        if self.look.is_some_and(|every| !matches!(every, 5 | 10)) {
            return Err("ดูภาพได้ทุก 5 หรือ 10 วินาทีเท่านั้น".into());
        }
        if self == Self::default() {
            return Err("ยังไม่ได้เลือกว่าให้ AI ดูหรือฟังอะไร".into());
        }
        Ok(self)
    }
}

/// ช่วงที่แนะนำ
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HintSpan {
    pub id: String,
    pub kind: Kind,
    pub name: String,
    pub from: f64,
    pub to: f64,
    /// 0 ถึง 1
    pub sure: f64,
    /// ท่าแรกของซีนที่ไม่ได้ยินคำว่าใส่ใกล้ ๆ (แผนใหญ่ข้อ 1.63)
    pub unsure: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Word {
    /// ใส่ หรือเข้าแล้ว
    In,
    /// ปล่อย
    Out,
    /// อิคุ หรืออิคิโซ
    Climax,
}

/// ได้ยินคำไหนตรงไหน
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HintMark {
    pub id: String,
    pub kind: Word,
    pub at: f64,
    pub text: String,
    /// ได้ยินตรงกันกี่โมเดล
    pub heard: u32,
}

/// ชนิดเสียงที่เจอ กับช่วงที่ได้ยิน
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HintSound {
    pub name: String,
    pub spans: Vec<(f64, f64)>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct FilmHints {
    pub key: String,
    pub set: HintSet,
    /// ทำเสร็จเมื่อไหร่ มิลลิวินาที
    pub made: i64,
    pub spans: Vec<HintSpan>,
    pub marks: Vec<HintMark>,
    pub sounds: Vec<HintSound>,
    /// ช่วงที่เห็นว่าเปลือย ไม่มีคือไม่ได้ดูภาพ
    pub bare: Option<Vec<(f64, f64)>>,
    /// เลขของที่กดทิ้งหรือกดรับไปแล้ว
    pub gone: Vec<String>,
    /// ดูหรือฟังได้ถึงวินาทีไหน กับหนังยาวเท่าไหร่ · ไม่มีคือครบทั้งเรื่อง
    pub cut: Option<(f64, f64)>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct HintsOpen {
    pub hints: Option<FilmHints>,
    pub broken: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum HintStep {
    Look,
    Hear,
    Sounds,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum HintState {
    Wait,
    Work,
    Done,
    Failed,
}

/// หนึ่งเรื่องในคิว
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct HintJob {
    pub id: String,
    pub path: String,
    pub movie: Option<String>,
    pub title: String,
    pub set: HintSet,
    pub state: HintState,
    #[serde(default)]
    pub step: Option<HintStep>,
    /// ไปแล้วเท่าไหร่ของทั้งงาน 0 ถึง 1
    #[serde(default)]
    pub share: f64,
    /// เหลืออีกกี่วินาที
    #[serde(default)]
    pub left: Option<f64>,
    #[serde(default)]
    pub why: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct HintQueue {
    pub jobs: Vec<HintJob>,
    pub running: bool,
    /// เหตุที่ยังไม่เดินทั้งที่กดเริ่มแล้ว
    pub waits: Option<String>,
}
