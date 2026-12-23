//! เพดานของแต่ละนามสกุล (BUGS ข้อ 1113) · ตารางชุดเดียวกับหน้าจอและคู่มือ อยู่ src/lib/scene/animLimits.json แก้เลขที่ไฟล์นั้นที่เดียว
use std::sync::LazyLock;

use serde::Deserialize;

use super::spec::Kind;

const FILE: &str = include_str!("../../../src/lib/scene/animLimits.json");

static TABLE: LazyLock<Result<Limits, String>> = LazyLock::new(|| {
    serde_json::from_str(FILE).map_err(|e| format!("อ่านตารางเพดานของภาพเคลื่อนไหวไม่ได้ {e}"))
});

#[derive(Deserialize, Debug)]
pub struct Limits {
    pub seconds: Seconds,
    pub width: Width,
    pub speed: Speed,
    kinds: Kinds,
}

#[derive(Deserialize, Debug)]
pub struct Seconds {
    pub most: f64,
}

#[derive(Deserialize, Debug)]
pub struct Width {
    pub least: u32,
}

#[derive(Deserialize, Debug)]
pub struct Speed {
    pub least: f64,
    pub most: f64,
}

#[derive(Deserialize, Debug)]
struct Kinds {
    gif: Cap,
    webp: Cap,
    avif: Cap,
}

/// เพดานของนามสกุลหนึ่ง
#[derive(Deserialize, Clone, Copy, Debug)]
pub struct Cap {
    /// จุดภาพต่อด้าน
    pub side: u32,
    /// เฟรมต่อวินาที
    pub fps: f64,
}

pub fn limits() -> Result<&'static Limits, String> {
    TABLE.as_ref().map_err(Clone::clone)
}

impl Limits {
    pub fn of(&self, kind: Kind) -> Cap {
        match kind {
            Kind::Gif => self.kinds.gif,
            Kind::Webp => self.kinds.webp,
            Kind::Avif => self.kinds.avif,
        }
    }
}
