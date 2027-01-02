//! ค่ายเดียวกันที่แต่ละเว็บเขียนคนละภาษา เช่น ムーディーズ กับ MOODYZ (BUGS ข้อ 1386)
//! หลักฐานคือหนังเรื่องเดียวกัน FANZA กับ r18.dev ให้ชื่อญี่ปุ่น ช่องชื่ออังกฤษของ r18.dev กับ JavLibrary ให้ชื่ออังกฤษ ชื่อที่มาคู่กันเกินครึ่งของทั้งสองฝั่งคือค่ายเดียวกัน
//! คิดจากข้อมูลแยกเว็บที่เก็บไว้แล้ว (site_store.rs) ค่ายใหม่ที่ดึงมาทีหลังจับคู่ได้เอง ไม่มีไฟล์ใหม่ให้ดูแล
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Mutex;
use std::time::SystemTime;

use serde::Serialize;
use tauri::AppHandle;

use super::site_store::dir_of;
use crate::app::lock::LockExt;
use crate::media::javcode::to_halfwidth;

/// คู่ที่ข้อมูลในคลังยังไม่มีหลักฐาน หรือเว็บสะกดชื่ออังกฤษไม่ตรงกับที่ค่ายใช้ (ชื่อที่ขึ้นจอ, ทุกชื่อของค่ายนั้น)
/// ค่ายที่หาชื่ออังกฤษของค่ายเองไม่เจอ ใช้คำอ่านอักษรโรมัน พี่กันสั่ง "เปลี่ยนเป็นโรมัน จะได้อ่านออก"
const KNOWN: &[(&str, &[&str])] = &[
    ("MOODYZ", &["ムーディーズ", "MOODYZ"]),
    ("DAS!", &["ダスッ！", "Das !"]),
    ("BALTAN", &["BALTAN＜バルタン＞", "バルタン", "BALTAN"]),
    ("SOD Create", &["SODクリエイト", "SOD Create"]),
    ("MAX-A", &["マックスエー", "Max A"]),
    ("Gain Corporation", &["ゲインコーポレーション"]),
    ("Chijo Heaven", &["痴女ヘブン"]),
    ("Jimmy Scandal", &["ジミースキャンダル"]),
    ("D no Keikaku", &["Dの計画"]),
    ("Akutoku Kitajima Shacho", &["悪徳北島社長"]),
    ("Icha Nuki Hame Real", &["いちゃヌキハメリアル"]),
    ("Tsuribito", &["釣り人☆彡"]),
];

/// ค่ายหนึ่งค่าย · en กับ ja ว่างได้ถ้าไม่มีชื่อภาษานั้น · names ทุกแบบที่เจอ
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Studio {
    pub en: String,
    pub ja: String,
    pub names: Vec<String>,
}

/// ชื่อที่ตัดเครื่องหมาย เว้นวรรค และตัวพิมพ์ออก Das ! กับ DAS! จึงเป็นชื่อเดียวกัน
fn key_of(name: &str) -> String {
    to_halfwidth(name)
        .chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

fn japanese(s: &str) -> bool {
    s.chars()
        .any(|c| matches!(c, '\u{3040}'..='\u{30ff}' | '\u{3400}'..='\u{9fff}'))
}

/// ชื่อค่ายของหนังแต่ละเรื่องจากทุกเว็บ ไปเป็นรายชื่อค่าย
fn link(titles: &[Vec<String>]) -> Vec<Studio> {
    // แต่ละแบบสะกดเจอกี่ครั้ง · แต่ละชื่ออยู่กี่เรื่อง · สองชื่อมาคู่กันกี่เรื่อง
    let mut spelled: BTreeMap<String, BTreeMap<&str, usize>> = BTreeMap::new();
    let mut count: BTreeMap<String, usize> = BTreeMap::new();
    let mut pair: BTreeMap<(String, String), usize> = BTreeMap::new();
    let mut note = |name| {
        let key = key_of(name);
        if !key.is_empty() {
            *spelled
                .entry(key.clone())
                .or_default()
                .entry(name)
                .or_default() += 1;
        }
        key
    };
    for row in titles {
        let mut keys: BTreeSet<String> = row.iter().map(|n| note(n.as_str())).collect();
        keys.remove("");
        for a in &keys {
            *count.entry(a.clone()).or_default() += 1;
            for b in keys.range(a.clone()..).skip(1) {
                *pair.entry((a.clone(), b.clone())).or_default() += 1;
            }
        }
    }
    // เลขกลุ่มของแต่ละชื่อ รวมสองกลุ่มคือเปลี่ยนเลขของฝั่งหนึ่งทั้งกลุ่ม
    let mut group: BTreeMap<String, usize> = BTreeMap::new();
    let mut join = |a: &str, b: &str| {
        let free = group.len();
        let to = *group.entry(a.to_string()).or_insert(free);
        let from = *group.entry(b.to_string()).or_insert(free + 1);
        for g in group.values_mut().filter(|g| **g == from) {
            *g = to;
        }
    };
    for ((a, b), n) in &pair {
        let most = |k: &String| n * 2 > count.get(k).copied().unwrap_or_default();
        // เว็บหนึ่งใส่ค่ายผิดเรื่องเดียว ไม่พอให้สองค่ายรวมกัน
        if most(a) && most(b) {
            join(a, b);
        }
    }
    let mut fixed: BTreeMap<String, &str> = BTreeMap::new();
    for (en, names) in KNOWN {
        for n in *names {
            join(&key_of(names[0]), &key_of(n));
            spelled.entry(key_of(n)).or_default().entry(n).or_default();
            fixed.insert(key_of(n), en);
        }
    }
    for k in spelled.keys() {
        join(k, k);
    }
    let mut out: BTreeMap<usize, Studio> = BTreeMap::new();
    let mut best: BTreeMap<(usize, bool), usize> = BTreeMap::new();
    for (key, forms) in &spelled {
        let Some(g) = group.get(key) else { continue };
        let s = out.entry(*g).or_insert_with(|| Studio {
            en: String::new(),
            ja: String::new(),
            names: Vec::new(),
        });
        for (name, n) in forms {
            s.names.push((*name).to_string());
            let ja = japanese(name);
            let top = best.entry((*g, ja)).or_default();
            // เจอบ่อยสุดชนะ เท่ากันเอาตัวแรกตามตัวอักษร ผลจึงเหมือนเดิมทุกครั้ง
            if n + 1 > *top {
                *top = n + 1;
                *(if ja { &mut s.ja } else { &mut s.en }) = (*name).to_string();
            }
        }
    }
    for (key, en) in fixed {
        if let Some(s) = group.get(&key).and_then(|g| out.get_mut(g)) {
            s.en = en.to_string();
        }
    }
    // ชื่อเดียวสะกดแบบเดียว ไม่มีอะไรให้บอก
    out.into_values()
        .filter(|s| s.names.len() > 1 || s.names.iter().any(|n| *n != s.en))
        .collect()
}

/// จำนวนไฟล์รายเรื่องกับเวลาแก้ล่าสุด ไม่เปลี่ยนคือใช้ผลเดิมได้
/// ไม่นับไฟล์รวม list.cache กับโฟลเดอร์หน้าเว็บ สองอย่างนั้นเขียนใหม่ได้โดยข้อมูลไม่เปลี่ยน (BUGS ข้อ 1534)
type Stamp = (usize, Option<SystemTime>);
fn stamp(dir: &Path) -> Stamp {
    let times: Vec<_> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| e.metadata().ok()?.modified().ok())
        .collect();
    (times.len(), times.into_iter().max())
}

fn studios(dir: &Path) -> Vec<Studio> {
    let titles: Vec<Vec<String>> = super::site_list::books(dir)
        .into_iter()
        .map(|b| {
            b.sites
                .into_values()
                .flat_map(|r| [r.meta.studio, r.meta.studio_en])
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect()
        })
        .collect();
    link(&titles)
}

/// ค่ายที่รู้ว่ามีหลายชื่อ · อ่านทั้งคลังเฉพาะตอนข้อมูลแยกเว็บเปลี่ยน
#[tauri::command]
pub async fn jav_studio_names(app: AppHandle) -> Result<Vec<Studio>, String> {
    static KEPT: Mutex<Option<(Stamp, Vec<Studio>)>> = Mutex::new(None);
    let dir = dir_of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let now = stamp(&dir);
        if let Some((at, list)) = KEPT.lock_or_recover().as_ref()
            && *at == now
        {
            return list.clone();
        }
        let list = studios(&dir);
        *KEPT.lock_or_recover() = Some((now, list.clone()));
        list
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
#[path = "studios_tests.rs"]
mod tests;
