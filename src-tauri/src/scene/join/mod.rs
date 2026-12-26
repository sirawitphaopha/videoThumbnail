//! รวมหลายฉากเป็นไฟล์เดียว (BUGS ข้อ 1112 · แผน encode ชั้น 2.5 · รายงานข้อ 14.13.4 14.16.4)
//! ต่อตรง ๆ ได้เมื่อทุกฉากตรงกันครบ ไม่ตรงบอกทุกข้อพร้อมฉาก · 🔴 ต่อไม่ได้ไม่เข้ารหัสใหม่ให้เงียบ ๆ
//!
//! traits.rs สิ่งที่ต้องตรงกัน order.rs เรียงแทร็กตามภาษาของฉากแรก plan.rs คำตอบก่อนรวม paste.rs ต่อชิ้นที่ตัดแล้วเป็นไฟล์เดียว make.rs ทำทั้งงานจนได้ไฟล์
//! แบบเข้ารหัสใหม่ coded.rs งานในคิว encode even.rs ปรับทุกฉากให้เท่ากัน sound.rs เสียงที่ต่อแล้ว
use serde::{Deserialize, Serialize};

pub mod coded;
mod even;
pub mod make;
mod order;
pub mod paste;
pub mod plan;
mod sound;
pub mod traits;

/// เสียงตรงรอยต่อ ค่อย ๆ เบาก่อนถึงรอยแล้วค่อย ๆ ดังหลังรอย
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Seam {
    /// วินาทีของแต่ละข้าง 0 คือไม่ทำ
    #[serde(default)]
    pub fade: f64,
    /// ชื่อรูปโค้งของตัวกรอง afade
    #[serde(default)]
    pub curve: String,
}

/// ยาวสุดที่หน้าจอให้ตั้ง วินาที
const LONGEST: f64 = 10.0;
/// รูปโค้งที่หน้าจอมีให้เลือก (src/lib/scene/curves.ts)
const CURVES: [&str; 10] = [
    "tri", "qsin", "hsin", "esin", "log", "par", "cub", "squ", "cbr", "exp",
];

impl Seam {
    /// รอยต่อทั้งชุดใช้ได้ไหม scenes คือจำนวนฉาก
    pub fn check(seams: &[Self], scenes: usize) -> Result<(), String> {
        let want = scenes.saturating_sub(1);
        if seams.len() != want {
            return Err(format!("รอยต่อมี {} จุด ต้องมี {want} จุด", seams.len()));
        }
        let good =
            |s: &Self| (0.0..=LONGEST).contains(&s.fade) && CURVES.contains(&s.curve.as_str());
        if seams.iter().all(good) {
            Ok(())
        } else {
            Err("ค่าเสียงตรงรอยต่อไม่ถูกต้อง".into())
        }
    }
}

/// ข้อที่ทำให้ต่อตรง ๆ ไม่ได้ ชื่อฉากหน้าจอเติมเองจากเลข
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Reason {
    pub id: String,
    pub text: String,
}

/// คำตอบก่อนรวม (scene.ts JoinPlan)
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct JoinPlan {
    pub ok: bool,
    pub why: Vec<Reason>,
    pub frames: u64,
    pub seconds: f64,
}

/// ไฟล์ที่รวมเสร็จ (scene.ts SceneJoined)
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Joined {
    pub path: String,
    pub frames: u64,
    pub seconds: f64,
    pub bytes: u64,
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
