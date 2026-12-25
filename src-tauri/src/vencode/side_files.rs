//! ไฟล์ที่ค่าของตัวเข้ารหัสชี้ถึง (AUDIT encode ข้อ 1 · BUGS ข้อ 1211)
//! 🔴 บางช่องตัวเข้ารหัสเขียนไฟล์ออก เช่น dump-yuv กับ analysis-save เปิดแล้วทับตั้งแต่ไบต์แรก ช่องพวกนี้ชี้ไฟล์ที่มีอยู่แล้วไม่ได้
//! ช่องไหนเขียนอยู่ในข้อมูลช่อง (writes ใน fields.rs) · ค่าที่ไม่มีในข้อมูลช่อง เช่นของที่ mod เพิ่มหรือพิมพ์เอง กันด้วยการไม่รับไฟล์หนังเลย
use std::path::Path;

use super::fields::{self, Field};
use super::spec::{EncodeJob, VideoSpec};
use crate::media::check::playable;

pub const WRITES_WHY: &str = "เขียนไฟล์ออก ตั้งในช่องของค่านั้นแทน";

/// ที่อยู่ที่ใส่ในช่องไฟล์ใช้ไม่ได้เพราะอะไร
pub fn trouble(field: &Field, value: &str) -> Option<String> {
    let text = value.trim();
    let path = Path::new(text);
    if !field.writes {
        return (!path.is_file()).then(|| format!("หาไฟล์ไม่เจอ {text}"));
    }
    if !path.is_absolute() {
        return Some("ใส่ที่อยู่เต็มของไฟล์ใหม่ เช่น D:\\ผล\\ชื่อไฟล์".into());
    }
    if path.exists() {
        let own = path
            .extension()
            .is_some_and(|e| !field.own_ext.is_empty() && e.eq_ignore_ascii_case(&field.own_ext));
        return (!own).then(|| format!("มีไฟล์นี้อยู่แล้ว ตัวเข้ารหัสจะเขียนทับ ตั้งชื่อใหม่ {text}"));
    }
    let home = path.parent().is_some_and(Path::is_dir);
    (!home).then(|| format!("ไม่มีโฟลเดอร์ที่จะเก็บไฟล์ {text}"))
}

/// ไฟล์หนังหรือเสียงที่มีอยู่จริงในค่าที่ตั้งหรือที่พิมพ์เอง · ไม่มีค่าไหนของตัวเข้ารหัสอ่านไฟล์พวกนี้ มีเมื่อไหร่คือกำลังจะโดนเขียนทับ
pub fn movie_in(set: &VideoSpec) -> Option<String> {
    let typed = super::params::split_words(&set.extra).unwrap_or_default();
    let inside = typed.iter().flat_map(|word| {
        let pairs = super::parse::joined_items(word);
        let values = pairs.into_iter().filter_map(|(_, value)| value);
        // แบบของ exe เขียน --ชื่อ=ที่อยู่ ติดกัน
        let glued = word.split_once('=').map(|(_, value)| value.to_string());
        values.chain(glued).chain([word.clone()])
    });
    let mut all = set.params.values().cloned().chain(inside);
    all.find(|text| {
        let path = Path::new(text.trim());
        playable(path) && path.is_file()
    })
}

/// งานเดียวกันสำหรับการลองช่วงสั้น · ไม่เขียนไฟล์ที่ผู้ใช้ขอไว้ ไม่งั้นตอนแปลงจริงเจอว่ามีไฟล์อยู่แล้ว
pub fn for_trial(job: &EncodeJob) -> EncodeJob {
    let mut trial = job.clone();
    let video = &mut trial.spec.video;
    if let Some(sheet) = fields::of(&video.encoder) {
        let writes = |name: &str| sheet.exact(name).is_some_and(|f| f.writes);
        video.params.retain(|name, _| !writes(name));
    }
    trial
}

#[cfg(test)]
#[path = "side_files_tests.rs"]
mod tests;
