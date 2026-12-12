//! ชื่อนักแสดงสองภาษากับชื่อค่ายที่สะอาด (BUGS ข้อ 394.1 พี่กันตอบ "เอา")
//!
//! ตารางชื่อนักแสดงสองภาษา เก็บที่ AppData/jav_actress_names.json ชื่อญี่ปุ่นไปหาอักษรโรมัน
//! ทุกครั้งที่ได้ข้อมูลที่มีทั้งสองแบบ (r18.dev) จดคู่ชื่อไว้ · เรื่องที่ได้แต่ชื่อญี่ปุ่น (JavDB) ถ้าเคยเจอคนนี้แล้วเติมอักษรโรมันให้
//! ไม่เคยเจอก็ยังเป็นชื่อญี่ปุ่นไปก่อน (ROADMAP ข้อ 79 หาแหล่งชื่ออักษรโรมันเพิ่ม)
//! ชื่อค่ายสองภาษาคั่นจุลภาค เช่น PRESTIGE,プレステージ เก็บแค่ชื่อแรก

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager};

use super::JavMeta;
use crate::app::lock::LockExt;

static LOCK: Mutex<()> = Mutex::new(());

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_local_data_dir().ok().map(|d| d.join("jav_actress_names.json"))
}

fn is_latin(s: &str) -> bool {
    !s.trim().is_empty() && s.is_ascii()
}

/// ชื่อแรกของชื่อค่ายที่คั่นด้วยจุลภาคหรือจุลภาคญี่ปุ่น
pub fn clean_studio(s: &str) -> String {
    s.split([',', '、', '，']).map(str::trim).find(|p| !p.is_empty()).unwrap_or_default().to_string()
}

/// จดคู่ชื่อแล้วเติมอักษรโรมันให้นักแสดงที่มีแต่ชื่อญี่ปุ่น · ล้างชื่อค่าย
pub fn fix(app: &AppHandle, m: &mut JavMeta) {
    m.studio = clean_studio(&m.studio);
    m.label = clean_studio(&m.label);
    let Some(path) = file_of(app) else { return };
    let _one = LOCK.lock_or_recover();
    // อ่านแบบไฟล์หลักเสียใช้ .bak (AUDIT-2026-12-12 ข้อ 35 · BUGS ข้อ 450.8)
    let loaded = super::jsonfile::load::<BTreeMap<String, String>>(&path);
    let can_save = loaded.is_ok();
    let mut table: BTreeMap<String, String> = loaded.map(|l| l.data).unwrap_or_default();
    let mut changed = false;
    for a in &mut m.actresses {
        let kanji = if !a.kanji.trim().is_empty() && !is_latin(&a.kanji) { a.kanji.trim().to_string() } else if !is_latin(&a.name) { a.name.trim().to_string() } else { String::new() };
        if kanji.is_empty() { continue; }
        if is_latin(&a.romaji) {
            if table.get(&kanji) != Some(&a.romaji) {
                table.insert(kanji.clone(), a.romaji.trim().to_string());
                changed = true;
            }
        } else if let Some(r) = table.get(&kanji) {
            a.romaji = r.clone();
            a.kanji = kanji.clone();
            a.name = r.clone();
        } else if let Some(sd) = super::names_seed::by_kanji(&kanji) {
            // ยังไม่เคยเรียนคนนี้ ใช้รายชื่อตั้งต้นจาก Javinizer (AUDIT-2026-12-12 ข้อ 75 · BUGS ข้อ 469.2) ไม่จดลงตารางที่เรียนเอง
            a.romaji = sd.romaji.clone();
            a.kanji = kanji.clone();
            a.name = sd.romaji;
        } else {
            // ชื่อญี่ปุ่นที่ตัวอ่านใส่ไว้ในช่องอักษรโรมันด้วย (JavDB) ล้างช่องนั้น ให้หน้าจอรู้ว่ายังไม่มีอักษรโรมัน
            a.kanji = kanji.clone();
            a.romaji.clear();
        }
    }
    // ชื่ออักษรโรมันอย่างเดียว (JavLibrary ภาษาอังกฤษ) เติมชื่อญี่ปุ่นจากรายชื่อตั้งต้น · ไม่มีรูปนักแสดง เติมรูปจากรายชื่อตั้งต้น (BUGS ข้อ 469.2)
    for a in &mut m.actresses {
        let sd = if a.kanji.trim().is_empty() { super::names_seed::by_romaji(&a.romaji).or_else(|| super::names_seed::by_romaji(&a.name)) } else { super::names_seed::by_kanji(&a.kanji) };
        if let Some(sd) = sd {
            if a.kanji.trim().is_empty() && !sd.kanji.is_empty() { a.kanji = sd.kanji.clone(); }
            if a.thumb.trim().is_empty() && sd.thumb.starts_with("http") { a.thumb = sd.thumb; }
        }
    }
    // บันทึกแบบปลอดภัย · อ่านของเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ
    if changed && can_save {
        let add = table;
        let _ = super::jsonfile::update::<BTreeMap<String, String>>(&path, |t| t.extend(add));
    }
}

#[cfg(test)]
#[path = "names_tests.rs"]
mod tests;
