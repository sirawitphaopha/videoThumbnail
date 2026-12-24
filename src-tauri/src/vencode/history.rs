//! encodes.json รายการไฟล์ที่แปลงเสร็จและตรวจผ่านแล้ว จดทันทีที่เสร็จ (BUGS ข้อ 1069) · ชั้นไฟล์ที่แปลง (shelf/ BUGS ข้อ 1105) อ่านและแก้ไฟล์นี้
//! ไฟล์เสียแล้วไม่ถือว่าว่าง ไม่เขียนทับ (javmeta/jsonfile.rs)
use std::collections::HashSet;
use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::queue::EncodeItem;
use super::shelf::changes::{self, Change};
use super::shelf::facts::Facts;
use super::shelf::key;
use super::spec::{Borders, Burn, EncodeResult, EncodeSpec, TrackPick, Zone};
use crate::app::javmeta::jsonfile;
use crate::app::lock::LockExt;
use crate::compare::score::Spot;
use crate::scene::SceneJob;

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
    /// ต้นฉบับลงถังขยะแล้วจากหน้า encode
    pub trashed: bool,
    /// ข้อมูลของต้นฉบับกับไฟล์ที่ได้ · รายการก่อนชั้น 1.5 ยังไม่มี อ่านครั้งแรกที่เปิดแผง
    pub before: Option<Facts>,
    pub after: Option<Facts>,
    /// ค่าที่ต่างจากชุดตอนแปลง ไม่มีคือหาชุดที่มาไม่เจอ
    pub changed: Option<Vec<Change>>,
    /// คะแนนภาพที่วัดไว้
    pub score: Option<Score>,
    /// รวมจากหลายฉาก src เป็นแค่หนังของฉากแรก
    pub joined: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Score {
    /// วิธีวัด เช่น vmaf
    pub kind: String,
    /// ค่าเฉลี่ยทั้งเรื่อง
    pub value: f64,
    /// สี่ช่องข้างล่างมีตั้งแต่ชั้น 4.2 ความหมายเดียวกับ compare::score::Score
    pub low1: Option<f64>,
    pub min: Option<f64>,
    pub worst: Vec<Spot>,
    pub frames: usize,
}

impl Encoded {
    /// เรื่องเดียวกัน ย้ายหรือเปลี่ยนชื่อไฟล์แล้วเลขเรื่องบนชั้นยังเดิม
    fn same_movie(&self, item: &EncodeItem) -> bool {
        (self.movie.is_some() && self.movie == item.movie) || same_path(&self.src, &item.job.src)
    }
}

/// อ่าน แก้ แล้วเขียนทั้งไฟล์ เรื่องที่เสร็จพร้อมกันต้องทำทีละเรื่อง ไม่งั้นเรื่องหนึ่งหาย
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

pub fn all(file: &Path) -> Result<Vec<Encoded>, String> {
    let mut all: Vec<Encoded> = jsonfile::load(file)?.data;
    split_ids(&mut all);
    Ok(all)
}

/// แก้รายการ · อ่านหรือเขียนไม่ได้ ไฟล์คงเดิม
pub fn change<T>(file: &Path, edit: impl FnOnce(&mut Vec<Encoded>) -> T) -> Result<T, String> {
    let _turn = ONE_AT_A_TIME.lock_or_recover();
    let mut made = None;
    jsonfile::update::<Vec<Encoded>>(file, |all| {
        split_ids(all);
        made = Some(edit(all));
        split_ids(all);
    })?;
    made.ok_or_else(|| "แก้รายการไฟล์ที่แปลงไม่ได้".into())
}

/// สั่งทำเรื่องเดิมใหม่ในคิวได้เลขเดิม รายการจึงซ้ำเลขกันได้ · ไม่แยกแล้วสั่งลบหนึ่งไฟล์โดนสองไฟล์
fn split_ids(all: &mut [Encoded]) {
    let mut seen = HashSet::new();
    for e in all {
        let first = e.id.clone();
        let mut names = (2..).map(|n| format!("{first}-{n}"));
        while !seen.insert(e.id.clone()) {
            e.id = names.next().unwrap_or_default();
        }
    }
}

pub fn add(file: &Path, item: &EncodeItem, made: &EncodeResult, at: i64) -> Result<(), String> {
    let mine = file.with_file_name("encode-presets.json");
    let changed = changes::from_preset(&item.preset, &item.preset_name, &item.job.spec, &mine);
    change(file, |all| {
        // เอารายการเก่าออกได้ นับจำนวนที่เหลือจะได้เลขซ้ำ จึงต่อจากเลขมากสุด
        let same = all.iter().filter(|e| e.same_movie(item));
        let last = same.map(|e| e.times).max().unwrap_or(0);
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
            times: last.saturating_add(1),
            before: item.source.as_ref().and_then(Facts::of),
            joined: matches!(item.job.scene, Some(SceneJob::Join(_))),
            changed,
            ..Encoded::default()
        });
    })
}

/// ส่งต้นฉบับลงถังขยะแล้ว ทุกรายการที่แปลงจากไฟล์นี้รู้
pub fn source_trashed(file: &Path, src: &str) -> Result<(), String> {
    change(file, |all| {
        for e in all.iter_mut().filter(|e| same_path(&e.src, src)) {
            e.trashed = true;
        }
    })
}

/// เปลี่ยนชื่อหรือย้ายไฟล์จากในโปรแกรม รายการตามไปที่ใหม่ ไม่งั้นขึ้นว่าหาไฟล์ไม่เจอและหลุดจากชั้น · คู่ละ (ที่เดิม ที่ใหม่) ตามลำดับที่ทำ
/// คืนว่ามีรายการไหนตามไปไหม ไม่มีไม่เขียนไฟล์
pub fn moved(file: &Path, pairs: &[(String, String)]) -> Result<bool, String> {
    let places = |e: &Encoded| {
        let rest = e.result.rest.iter().map(|f| key(&f.path));
        [key(&e.path), key(&e.src)]
            .into_iter()
            .chain(rest)
            .collect::<Vec<_>>()
    };
    let ours = |all: &[Encoded]| {
        let from: HashSet<String> = pairs.iter().map(|(from, _)| key(from)).collect();
        all.iter()
            .flat_map(places)
            .any(|place| from.contains(&place))
    };
    if pairs.is_empty() || !ours(&all(file)?) {
        return Ok(false);
    }
    change(file, |all| {
        for (from, to) in pairs {
            let paths = all.iter_mut().flat_map(|e| {
                let rest = e.result.rest.iter_mut().map(|f| &mut f.path);
                [&mut e.path, &mut e.src].into_iter().chain(rest)
            });
            for path in paths {
                if same_path(path, from) {
                    path.clone_from(to);
                }
            }
        }
    })?;
    Ok(true)
}

/// โปรแกรมแก้ไฟล์ที่แปลงเอง เช่นใส่โปสเตอร์ ขนาดใหม่เป็นขนาดของไฟล์นี้ ไม่งั้นด่านก่อนลบเห็นเป็นคนละไฟล์
pub fn edited(file: &Path, path: &str, size: u64) -> Result<bool, String> {
    let stale = |e: &Encoded| same_path(&e.path, path) && e.result.size != size;
    if !all(file)?.iter().any(stale) {
        return Ok(false);
    }
    change(file, |all| {
        for e in all.iter_mut().filter(|e| stale(e)) {
            e.result.size = size;
            let total = e.result.total();
            if let Some(after) = &mut e.after {
                after.size = total;
            }
        }
    })?;
    Ok(true)
}

fn same_path(a: &str, b: &str) -> bool {
    key(a) == key(b)
}

#[cfg(test)]
#[path = "history_tests.rs"]
mod tests;
