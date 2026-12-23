//! encodes.json รายการไฟล์ที่แปลงเสร็จและตรวจผ่านแล้ว จดทันทีที่เสร็จ (BUGS ข้อ 1069) · ชั้นไฟล์ที่แปลง (ชั้น 1.5) อ่านไฟล์นี้
//! ไฟล์เสียแล้วไม่ถือว่าว่าง ไม่เขียนทับ (javmeta/jsonfile.rs)
use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::queue::EncodeItem;
use super::spec::{Borders, Burn, EncodeResult, EncodeSpec, TrackPick, Zone};
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;

/// ช่องใหม่มีค่าตั้งต้นเสมอ ไฟล์รุ่นเก่าเปิดได้
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Encoded {
    /// เลขเรื่องในคิว
    pub id: String,
    pub src: String,
    pub src_size: u64,
    pub movie: Option<String>,
    pub adult: bool,
    pub title: String,
    pub path: String,
    pub spec: EncodeSpec,
    /// แทร็กกับช่วงที่ตัดเป็นของเรื่องนี้เอง ไม่อยู่ในชุด ไม่จดแล้ววันหลังไม่รู้ว่าไฟล์นี้ไม่ใช่ทั้งเรื่อง
    pub tracks: Vec<TrackPick>,
    pub cut: Option<[f64; 2]>,
    pub crop: Option<Borders>,
    pub burn: Option<Burn>,
    pub zones: Vec<Zone>,
    pub preset: String,
    pub preset_name: String,
    pub result: EncodeResult,
    /// มิลลิวินาทีนับจาก 1970
    pub at: i64,
    /// แปลงเรื่องนี้ครั้งที่เท่าไหร่ นับจาก 1
    pub times: u32,
    pub on_shelf: bool,
}

impl Encoded {
    /// เรื่องเดียวกัน ย้ายหรือเปลี่ยนชื่อไฟล์แล้วเลขเรื่องบนชั้นยังเดิม
    fn same_movie(&self, item: &EncodeItem) -> bool {
        (self.movie.is_some() && self.movie == item.movie)
            || self.src.to_lowercase() == item.job.src.to_lowercase()
    }
}

/// อ่าน เติม แล้วเขียนทั้งไฟล์ เรื่องที่เสร็จพร้อมกันต้องทำทีละเรื่อง ไม่งั้นเรื่องหนึ่งหาย
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

pub fn add(file: &Path, item: &EncodeItem, made: &EncodeResult, at: i64) -> Result<(), String> {
    let _turn = ONE_AT_A_TIME.lock_or_recover();
    jsonfile::update::<Vec<Encoded>>(file, |all| {
        let before = all.iter().filter(|e| e.same_movie(item)).count();
        all.push(Encoded {
            id: item.id.clone(),
            src: item.job.src.clone(),
            src_size: made.src_size,
            movie: item.movie.clone(),
            adult: item.adult,
            title: item.title.clone(),
            path: made.path.clone(),
            spec: item.job.spec.clone(),
            tracks: item.job.tracks.clone(),
            cut: item.job.cut,
            crop: item.job.crop,
            burn: item.job.burn.clone(),
            zones: item.job.zones.clone(),
            preset: item.preset.clone(),
            preset_name: item.preset_name.clone(),
            result: made.clone(),
            at,
            times: u32::try_from(before + 1).unwrap_or(u32::MAX),
            on_shelf: false,
        });
    })
}

#[cfg(test)]
#[path = "history_tests.rs"]
mod tests;
