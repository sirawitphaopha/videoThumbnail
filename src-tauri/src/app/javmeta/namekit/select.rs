//! ใส่ชื่อโรมันตามตัวแปลงรุ่นฝั่ง Rust ที่เลือกในหน้าตั้งค่า (rs1 ถึง rs4) ตอนดึงข้อมูล (BUGS ข้อ 954 พี่กัน "มีปุ่มเลือกที่ตั้งค่า")
//! รุ่นฝั่ง TS (ts1 ถึง ts4) หน้าจอทำเองหลังดึง src/lib/nameReaders.ts · รุ่น 4 ใช้ชื่อจากประวัติ minnano-av ที่บันทึกไว้ ไม่มีประวัติใช้รุ่น 3

use std::collections::BTreeMap;

use tauri::{AppHandle, Manager};

use super::common::{no_space, to_hira};
use super::{reading, ver_of};
use crate::app::javmeta::Actress;
use crate::app::javmeta::actress_profile::ActressProfile;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

fn is_latin(s: &str) -> bool {
    let t = s.trim();
    t.chars().next().is_some_and(|c| c.is_ascii_alphabetic())
        && t.chars()
            .all(|c| c.is_ascii_alphabetic() || " .'-".contains(c))
}

/// เลขรุ่นของค่าตั้ง rs1 ถึง rs4 · ค่าอื่นหรือรุ่นฝั่ง TS ได้ None
pub fn rust_ver(setting: &str) -> Option<u8> {
    setting
        .strip_prefix("rs")
        .and_then(|n| n.parse::<u8>().ok())
        .filter(|n| (1..=4).contains(n))
}

/// ชื่อโรมันของคนนี้จากประวัติ minnano-av · ชื่อในบันทึกชื่อที่คานะตรงก่อน แล้วชื่อโรมันของประวัติ
pub fn from_profile(a: &Actress, profiles: &BTreeMap<String, ActressProfile>) -> String {
    let kana = to_hira(&no_space(&a.kana));
    let Some(p) = profiles
        .values()
        .find(|p| !p.kanji.is_empty() && p.kanji == a.kanji)
    else {
        return String::new();
    };
    p.alias_notes
        .iter()
        .find(|n| !n.roman.trim().is_empty() && to_hira(&no_space(&n.kana)) == kana)
        .map_or_else(
            || p.roman.trim().to_string(),
            |n| n.roman.trim().to_string(),
        )
}

/// แปลงชื่อหนึ่งคนตามรุ่น · ไม่มีคานะหรือแปลงไม่ได้ได้สตริงว่าง
pub fn read_one(n: u8, a: &Actress, profiles: &BTreeMap<String, ActressProfile>) -> String {
    if n >= 4 {
        let got = from_profile(a, profiles);
        if !got.is_empty() {
            return got;
        }
    }
    if a.kana.trim().is_empty() {
        return String::new();
    }
    let hints: Vec<String> = [&a.romaji, &a.name]
        .into_iter()
        .chain(a.aliases.iter())
        .filter(|x| is_latin(x))
        .cloned()
        .collect();
    reading(ver_of(n.min(3)), &a.kana, &a.kanji, &hints).romaji
}

/// ใส่ชื่อโรมันตามรุ่นที่เลือกให้นักแสดงทุกคนในเรื่อง · ไม่ได้เลือกรุ่นฝั่ง Rust ไม่แตะ
pub fn apply_selected(app: &AppHandle, list: &mut [Actress]) {
    let setting = app
        .state::<SettingsStore>()
        .current
        .lock_or_recover()
        .jav_name_reader
        .clone();
    let Some(n) = rust_ver(&setting) else {
        return;
    };
    let profiles = if n >= 4 {
        super::super::actress_profile_cmd::jav_actress_profiles(app.clone()).unwrap_or_default()
    } else {
        BTreeMap::new()
    };
    for a in list.iter_mut() {
        let r = read_one(n, a, &profiles);
        if r.is_empty() {
            continue;
        }
        if is_latin(&a.name) || a.name.trim().is_empty() {
            a.name.clone_from(&r);
        }
        a.kunrei = crate::app::javmeta::names_split::kunrei(&r);
        a.romaji = r;
    }
}

#[cfg(test)]
#[path = "select_tests.rs"]
mod tests;
