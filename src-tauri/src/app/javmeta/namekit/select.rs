//! ใส่ชื่อโรมันตามตัวแปลงรุ่นฝั่ง Rust ที่เลือกในหน้าตั้งค่า (rs1 ถึง rs4) ตอนดึงข้อมูล (BUGS ข้อ 954 พี่กัน "มีปุ่มเลือกที่ตั้งค่า")
//! รุ่นฝั่ง TS (ts1 ถึง ts4) หน้าจอทำเองหลังดึง src/lib/nameReaders.ts · รุ่น 4 ใช้ชื่อจากประวัติ minnano-av ที่อ่านตรงกับคานะ ไม่มีหรือไม่ตรงใช้รุ่น 3
//! เว็บไม่ให้คานะ ทุกรุ่นใช้คานะจากประวัติของคันจิเดียวกัน (BUGS ข้อ 985.1) · ตรรกะตรงกับ nameReaders.ts แก้ที่หนึ่งแก้อีกที่ด้วย

use std::collections::BTreeMap;

use tauri::{AppHandle, Manager};

use super::common::{loose_romaji, no_space, to_hira};
use super::long_vowel::short_long;
use super::pipeline::parts;
use super::v2::kana_to_hepburn;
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

/// ชื่อญี่ปุ่นไม่รวมวงเล็บกับช่องว่าง · ชื่อที่เป็นอักษรโรมันได้ค่าว่าง
fn bare_kanji(s: &str) -> String {
    let main = no_space(&parts(s).0);
    if main.is_ascii() { String::new() } else { main }
}

/// คำอ่านกับชื่อโรมันของคนนี้จากประวัติ minnano-av · ชื่อที่คานะตรงก่อน แล้วชื่อหลักของประวัติ แล้วชื่ออื่นที่คันจิตรง
pub fn from_profile<'a>(
    a: &Actress,
    profiles: &'a BTreeMap<String, ActressProfile>,
) -> Option<(&'a str, &'a str)> {
    let k = bare_kanji(&a.kanji);
    if k.is_empty() {
        return None;
    }
    let mut mains = profiles.values().filter(|p| bare_kanji(&p.kanji) == k);
    let main = mains.next();
    // สองคนใช้คันจิเดียวกันแต่อ่านต่างกัน ไม่รู้ว่าคนไหน ไม่เดา แบบเดียวกับ names_seed.rs (BUGS ข้อ 1533)
    if mains.any(|p| main.is_some_and(|m| m.roman.trim() != p.roman.trim())) {
        return None;
    }
    let p = main.or_else(|| {
        profiles
            .values()
            .find(|p| p.alias_notes.iter().any(|n| bare_kanji(&n.name) == k))
    })?;
    let kana = to_hira(&no_space(&a.kana));
    let by_kana = p.alias_notes.iter().find(|n| {
        !kana.is_empty() && !n.roman.trim().is_empty() && to_hira(&no_space(&n.kana)) == kana
    });
    if let Some(n) = by_kana {
        return Some((n.kana.trim(), n.roman.trim()));
    }
    if main.is_some() {
        return Some((p.kana.trim(), p.roman.trim()));
    }
    p.alias_notes
        .iter()
        .find(|n| bare_kanji(&n.name) == k)
        .map(|n| (n.kana.trim(), n.roman.trim()))
}

/// ชื่อโรมันอ่านตรงกับคานะและเรียงนามสกุลก่อนไหม · มินนาโนพิมพ์ผิดหรือสลับลำดับบางคน Ksaragi Yuno ของ きさらぎゆの (BUGS ข้อ 985.1)
fn reads_as(kana: &str, roman: &str) -> bool {
    loose_romaji(&kana_to_hepburn(kana, "")) == loose_romaji(roman)
}

/// เว็บอื่นแบ่งนามสกุลกับชื่อคนละที่ ทั้งที่ตัวอักษรตรงกัน · มินนาโนเขียน Kochia Miri เว็บอื่น Amiri Kochi ของ 古知亜美莉 (BUGS ข้อ 1163)
fn splits_elsewhere(roman: &str, hints: &[String]) -> bool {
    let words = |s: &str| -> Vec<String> { s.split_whitespace().map(loose_romaji).collect() };
    let mine = words(roman);
    let whole = mine.concat();
    hints.iter().any(|hint| {
        let theirs = words(hint);
        let [a, b] = &theirs[..] else {
            return false;
        };
        !(mine.contains(a) && mine.contains(b))
            && [format!("{a}{b}"), format!("{b}{a}")].contains(&whole)
    })
}

/// คำที่ขึ้นต้นด้วยตัวเล็กเป็นตัวใหญ่ มินนาโนพิมพ์มาแบบ misaki nanami บางคน (BUGS ข้อ 1163)
fn cap_words(s: &str) -> String {
    let mut starts = true;
    s.chars()
        .map(|c| {
            let first = std::mem::replace(&mut starts, c.is_whitespace());
            if first { c.to_ascii_uppercase() } else { c }
        })
        .collect()
}

/// แปลงชื่อหนึ่งคนตามรุ่น · ไม่มีคานะหรือแปลงไม่ได้ได้สตริงว่าง
pub fn read_one(n: u8, a: &Actress, profiles: &BTreeMap<String, ActressProfile>) -> String {
    let (web_kana, roman) = from_profile(a, profiles).unwrap_or_default();
    // ชื่อฝรั่งเขียนคาตาคานะคั่นจุด ジューン・ラブジョイ แปลงกลับจากคานะไม่ได้ ใช้ชื่อที่เว็บเขียน
    if a.kanji.contains('・') {
        return if n >= 4 {
            roman.to_string()
        } else {
            String::new()
        };
    }
    let kana = if a.kana.trim().is_empty() {
        web_kana
    } else {
        a.kana.trim()
    };
    if kana.is_empty() {
        return String::new();
    }
    let hints: Vec<String> = [&a.romaji, &a.name]
        .into_iter()
        .chain(a.aliases.iter())
        .filter(|x| is_latin(x))
        .cloned()
        .collect();
    if n >= 4 && !roman.is_empty() && reads_as(kana, roman) && !splits_elsewhere(roman, &hints) {
        return short_long(&cap_words(roman), &a.kanji);
    }
    reading(ver_of(n.min(3)), kana, &a.kanji, hints).romaji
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
    let profiles =
        super::super::actress_profile_cmd::jav_actress_profiles(app.clone()).unwrap_or_default();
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
