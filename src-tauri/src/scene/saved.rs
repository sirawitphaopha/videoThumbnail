//! ฉากหนึ่งฉาก แบบเดียวกันทั้งใน scenes.json และที่ส่งให้หน้าจอ (BUGS ข้อ 1112 · สัญญากับหน้าจอ src/lib/api/scene.ts)
//! ต่างกันสองช่อง ในไฟล์ movie คือเลขเรื่องล่าสุดที่เคยต่อได้ กับ cover.path เป็นชื่อไฟล์อย่างเดียว ย้ายที่เก็บแล้วรายการไม่ต้องแก้
//! ช่องที่รุ่นนี้ไม่รู้จักติดไปกับ rest เปิดด้วยรุ่นเก่าแล้วเขียนกลับ ของรุ่นใหม่ไม่หาย
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    pub id: String,
    /// มิลลิวินาทีนับจาก 1970
    #[serde(default)]
    pub made: i64,
    #[serde(default)]
    pub movie: Option<String>,
    #[serde(default)]
    pub adult: bool,
    /// ชื่อเรื่องตอนจำ ไม่เปลี่ยนตามไฟล์
    #[serde(default)]
    pub title: String,
    pub file: FilmFile,
    #[serde(flatten)]
    pub span: Span,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub poses: Vec<String>,
    #[serde(default)]
    pub liked: bool,
    #[serde(default)]
    pub cover: Option<Cover>,
    /// ไฟล์ที่ตัดออกมาแล้ว เก่าไปใหม่ (แผน encode ชั้น 2.5)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub files: Vec<SceneFile>,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// ไฟล์ที่ตัดจากฉาก · from to frames คือช่วงของหนังที่อยู่ในไฟล์จริง ไม่ใช่ช่วงที่เลือก หน้าเทียบเฟรมใช้จับคู่ (รายงานข้อ 17.3)
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SceneFile {
    pub path: String,
    /// ไม่ได้เข้ารหัสใหม่
    pub copy: bool,
    pub from: f64,
    pub to: f64,
    pub frames: [u32; 2],
    #[serde(default)]
    pub bytes: u64,
    /// มิลลิวินาทีนับจาก 1970
    #[serde(default)]
    pub at: i64,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct FilmFile {
    pub path: String,
    #[serde(default)]
    pub size: u64,
    /// วินาที · 0 คือยังไม่รู้ ไฟล์ที่ไม่อยู่บนชั้นอ่านทีหลังพร้อมหน้าปก
    #[serde(default)]
    pub duration: f64,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// ช่วงของฉาก วินาทีนับจากต้นไฟล์ · to คือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย · frames รวมปลายทั้งสองข้าง
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Span {
    pub from: f64,
    pub to: f64,
    pub frames: [u32; 2],
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Cover {
    /// วินาทีของเฟรมในภาพ
    pub at: f64,
    pub path: String,
    /// โปรแกรมเลือกให้ ไม่ใช่ผู้ใช้
    pub auto: bool,
    /// ต้องเลือกใหม่ ช่วงเปลี่ยนหรือผู้ใช้สั่ง · ภาพเดิมยังใช้แสดงจนกว่าภาพใหม่จะเสร็จ
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub stale: bool,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// ฉากที่ส่งให้หน้าจอ
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SavedScene {
    #[serde(flatten)]
    pub scene: Scene,
    /// เลขเรื่องที่จำไว้ในไฟล์ แม้ตอนนี้ไม่อยู่บนชั้น · เลิกทำการลบต้องได้คืน ไม่งั้นหนังกลับมาชื่อใหม่แล้วต่อไม่ติด (BUGS ข้อ 1526)
    #[serde(default)]
    pub known: Option<String>,
    pub here: bool,
    /// ไฟล์ที่ชื่อกับขนาดตรงกันมากกว่าหนึ่งไฟล์ ไม่รู้ว่าไฟล์ไหน จึงไม่ต่อให้
    #[serde(default)]
    pub unsure: Vec<String>,
    /// ทำหน้าปกไม่ได้เพราะอะไร
    #[serde(default)]
    pub flaw: Option<String>,
}

/// ตัวเลขที่หน้าจอส่งมา · JSON ไม่มีค่าที่ไม่ใช่ตัวเลข มาถึงเป็น null
pub type Num = Option<f64>;

/// ความยาวที่ไฟล์บอกมักสั้นกว่าเวลาจบของเฟรมสุดท้ายได้เล็กน้อย
const PAST_END: f64 = 1.0;
/// ห่อไฟล์ใหม่แล้วเวลาของเฟรมเดิมปัดต่างจากเดิมได้เท่านี้
const SAME: f64 = 0.02;

impl Span {
    /// duration 0 คือไม่รู้ความยาว
    pub fn check(from: Num, to: Num, frames: [Num; 2], duration: f64) -> Result<Self, String> {
        let time = |n: Num| n.filter(|n| n.is_finite()).ok_or("เวลาของฉากไม่ถูกต้อง");
        let (from, to) = (time(from)?, time(to)?);
        if from < 0.0 || (duration > 0.0 && to > duration + PAST_END) {
            return Err("ฉากอยู่นอกช่วงของเรื่อง".into());
        }
        if to <= from {
            return Err("จุดจบต้องอยู่หลังจุดเริ่ม".into());
        }
        let frame = |n: Num| {
            n.filter(|n| n.fract() == 0.0 && (0.0..=f64::from(u32::MAX)).contains(n))
                .map(|n| n as u32)
                .ok_or("เลขเฟรมของฉากไม่ถูกต้อง")
        };
        let frames = [frame(frames[0])?, frame(frames[1])?];
        if frames[1] < frames[0] {
            return Err("เลขเฟรมของฉากไม่ถูกต้อง".into());
        }
        Ok(Self { from, to, frames })
    }

    pub fn same_as(&self, other: &Self) -> bool {
        let close = |a: f64, b: f64| (a - b).abs() < SAME;
        self.frames == other.frames && close(self.from, other.from) && close(self.to, other.to)
    }

    pub fn holds(&self, at: f64) -> bool {
        (self.from..self.to).contains(&at)
    }
}

/// ช่องว่างหัวท้ายกับช่องว่างซ้อนไม่มีความหมาย
pub fn tidy(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// ท่าแบบย่อยต่อท้ายด้วยเครื่องหมายทับ เช่น Cowgirl/Anal
pub fn tidy_pose(text: &str) -> String {
    let parts = text.split('/').map(tidy).filter(|part| !part.is_empty());
    parts.collect::<Vec<_>>().join("/")
}

/// คำที่ไม่ว่างและไม่ซ้ำ ตัวใหญ่ตัวเล็กถือเป็นคำเดียวกัน เก็บแบบที่มาก่อน
pub fn words(list: &[String], tidy: fn(&str) -> String) -> Vec<String> {
    let mut seen = std::collections::HashSet::new();
    let words = list.iter().map(|word| tidy(word));
    words
        .filter(|word| !word.is_empty() && seen.insert(word.to_lowercase()))
        .collect()
}

#[cfg(test)]
#[path = "saved_tests.rs"]
mod tests;
