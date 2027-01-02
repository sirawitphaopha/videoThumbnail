//! จำผลหาสันของหน้าครอปละเอียดลงไฟล์ เปิดปกเดิมอีกครั้งได้ผลทันที ไม่ต้องเปิดรูปให้เครตดูใหม่ (BUGS ข้อ 878)
//! จำตามไฟล์รูป ขนาดกับเวลาแก้เปลี่ยนถือเป็นรูปใหม่ · ไฟล์นี้หายหรือเสีย แค่คำนวณใหม่ ไม่มีอะไรเสียหาย
use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::jacket::Help;
use crate::app::lock::LockExt;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Saved {
    bytes: u64,
    /// เวลาแก้ไฟล์รูป เป็นมิลลิวินาที
    modified: u64,
    help: Help,
}

type Memo = BTreeMap<String, Saved>;

/// เกินเท่านี้ ทิ้งรายการของรูปที่ถูกลบไปแล้ว
const ROOMY: usize = 3000;
static LOCK: Mutex<()> = Mutex::new(());

fn key(image: &str, has_spine: Option<bool>) -> String {
    let told = match has_spine {
        None => "เครต",
        Some(true) => "มีสัน",
        Some(false) => "ไม่มีสัน",
    };
    format!("{told}|{image}")
}

/// ขนาดกับเวลาแก้ของไฟล์รูป
fn stamp(image: &str) -> Option<(u64, u64)> {
    let m = std::fs::metadata(image).ok()?;
    let at = m
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?;
    Some((m.len(), u64::try_from(at.as_millis()).ok()?))
}

pub fn recall(file: &Path, image: &str, has_spine: Option<bool>) -> Option<Help> {
    let now = stamp(image)?;
    let mut all: Memo = super::jsonfile::read_or_default(file);
    all.remove(&key(image, has_spine))
        .filter(|s| (s.bytes, s.modified) == now)
        .map(|s| s.help)
}

pub fn remember(file: &Path, image: &str, has_spine: Option<bool>, help: &Help) {
    let Some((bytes, modified)) = stamp(image) else {
        return;
    };
    let _one = LOCK.lock_or_recover();
    let saved = super::jsonfile::update::<Memo>(file, |all| {
        if all.len() > ROOMY {
            all.retain(|k, _| {
                k.split_once('|')
                    .is_some_and(|(_, image)| Path::new(image).is_file())
            });
        }
        all.insert(
            key(image, has_spine),
            Saved {
                bytes,
                modified,
                help: help.clone(),
            },
        );
    });
    if let Err(e) = saved {
        super::jsonfile::drop_broken::<Memo>(file);
        crate::app::actlog::note("จำผลหาสันไม่ได้", &e);
    }
}

#[cfg(test)]
#[path = "jacket_memo_tests.rs"]
mod tests;
