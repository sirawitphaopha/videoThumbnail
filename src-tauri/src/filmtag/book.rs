//! แท็กทั้งหมดของเรื่องหนึ่ง แบบที่เก็บในไฟล์และที่ส่งให้หน้าจอ (สัญญากับหน้าจอ src/lib/api/filmTag.ts)
//! ช่องที่รุ่นนี้ไม่รู้จักติดไปกับ rest เปิดด้วยรุ่นเก่าแล้วเขียนกลับ ของรุ่นใหม่ไม่หาย
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::scene::Span;

/// ท่าในเรื่องเดียวกันไม่ซ้อนกัน การกระทำซ้อนท่าได้ (ข้อ 1.65)
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Pose,
    Act,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Mark {
    pub id: String,
    pub kind: Kind,
    pub name: String,
    #[serde(flatten)]
    pub span: Span,
    #[serde(default)]
    pub liked: bool,
    #[serde(default)]
    pub cast: Vec<String>,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Who {
    Male,
    Female,
    Swallow,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum How {
    Inside,
    Face,
    Mouth,
    Body,
    Many,
}

/// หมุดฉากเสร็จ เวลาเดียว (ข้อ 1.64)
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Pin {
    pub id: String,
    pub who: Who,
    #[serde(default)]
    pub how: Option<How>,
    pub at: f64,
    pub frame: u32,
    /// จุดจบที่ผู้ใช้ตั้งเอง
    #[serde(default)]
    pub end: Option<f64>,
    #[serde(default)]
    pub liked: bool,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// ไฟล์หนึ่งไฟล์ของเรื่องนี้ · เรื่องเดียวกันมีหลายไฟล์ได้ถ้ายาวเท่ากัน (ข้อ 1.71)
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Place {
    #[serde(default)]
    pub movie: Option<String>,
    pub path: String,
    #[serde(default)]
    pub size: u64,
    /// วินาที 0 คือไม่รู้
    #[serde(default)]
    pub duration: f64,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Book {
    /// ชื่อไฟล์แท็กไม่รวมนามสกุล ไม่เปลี่ยนแม้หนังย้าย
    pub key: String,
    #[serde(default)]
    pub adult: bool,
    #[serde(default)]
    pub title: String,
    pub files: Vec<Place>,
    pub spans: Vec<Mark>,
    #[serde(default)]
    pub pins: Vec<Pin>,
    /// เส้นแบ่งซีนที่ผู้ใช้แก้เอง ไม่มีคือใช้ที่โปรแกรมแบ่งให้
    #[serde(default)]
    pub cuts: Option<Vec<f64>>,
    #[serde(default)]
    pub done: bool,
    /// เพิ่มทุกครั้งที่บันทึก
    #[serde(default)]
    pub rev: u64,
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct ShownFile {
    pub path: String,
    pub size: u64,
    pub duration: f64,
}

/// ที่ส่งให้หน้าจอ file คือไฟล์ที่เปิดอยู่ หรือไฟล์แรกที่ยังหาเจอ
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Shown {
    pub key: String,
    pub movie: Option<String>,
    pub adult: bool,
    pub title: String,
    pub file: ShownFile,
    pub spans: Vec<Mark>,
    pub pins: Vec<Pin>,
    pub cuts: Option<Vec<f64>>,
    pub done: bool,
    pub rev: u64,
}

impl Book {
    pub fn shown(&self, place: &Place) -> Shown {
        Shown {
            key: self.key.clone(),
            movie: place.movie.clone(),
            adult: self.adult,
            title: self.title.clone(),
            file: ShownFile {
                path: place.path.clone(),
                size: place.size,
                duration: place.duration,
            },
            spans: self.spans.clone(),
            pins: self.pins.clone(),
            cuts: self.cuts.clone(),
            done: self.done,
            rev: self.rev,
        }
    }

    /// มีอะไรติดไว้ไหม
    pub fn is_bare(&self) -> bool {
        self.spans.is_empty() && self.pins.is_empty() && self.cuts.is_none() && !self.done
    }
}
