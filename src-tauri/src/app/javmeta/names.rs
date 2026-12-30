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

use super::namekit::long_vowel::short_long;
use super::{Actress, JavMeta};
use crate::app::lock::LockExt;

static LOCK: Mutex<()> = Mutex::new(());

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_actress_names.json"))
}

/// อักษรโรมัน รวมชื่อที่มีขีดเสียงยาว (Satō Shiori) · เดิมเช็กแค่ ASCII ชื่อมีขีดถูกนับเป็นคันจิแล้วโดนล้างช่องอักษรโรมัน (Gemini ชี้ BUGS ข้อ 524)
fn is_latin(s: &str) -> bool {
    let f = super::names_split::fold_macrons(s);
    !f.trim().is_empty() && f.is_ascii()
}

/// หาในตารางตั้งต้นด้วยอักษรโรมัน ทั้งลำดับเดิมและสลับคำ (r18.dev เขียน Rikka Ono ตารางเขียน Ono Rikka)
fn seed_by_romaji_any(r: &str) -> Option<super::names_seed::SeedActress> {
    let w: Vec<&str> = r.split_whitespace().collect();
    super::names_seed::by_romaji(r).or_else(|| {
        (w.len() == 2)
            .then(|| super::names_seed::by_romaji(&format!("{} {}", w[1], w[0])))
            .flatten()
    })
}

/// แบ่งชื่ออักษรโรมันที่ติดกันด้วยชื่อในข้อความของเรื่อง ใช้เฉพาะคนที่รูปของ DMM แบ่งให้ไม่ได้
pub(crate) fn split_from_title(list: &mut [Actress], title_en: &str) {
    // ไม่มีชื่อเรื่องภาษาอังกฤษ ไม่มีอะไรให้แบ่ง (Gemini เสนอ BUGS ข้อ 584.208)
    if title_en.trim().is_empty() {
        return;
    }
    for a in list.iter_mut() {
        if super::names_split::spaced(&a.romaji, &a.thumb).is_some() {
            continue;
        }
        if let Some(s) = super::names_split::spaced_from_text(&a.romaji, title_en) {
            if a.name.trim().eq_ignore_ascii_case(a.romaji.trim()) || a.name.trim().is_empty() {
                a.name.clone_from(&s);
            }
            a.romaji = s;
        }
    }
}

/// จัดชื่อนักแสดงทั้งรายการ · คืนคู่ คันจิ → อักษรโรมัน ที่ต้องจดเพิ่มหรือแก้ในตารางที่เรียนเอง (เฉพาะคู่ที่เปลี่ยน)
/// แยกจาก fix ให้เทสได้โดยไม่ต้องใช้แอป (BUGS ข้อ 524)
pub(crate) fn fix_actresses(
    list: &mut [Actress],
    table: &BTreeMap<String, String>,
) -> BTreeMap<String, String> {
    let mut added: BTreeMap<String, String> = BTreeMap::new();
    for a in list.iter_mut() {
        // ขีดเสียงยาวตัดทิ้งตามที่พี่กันเคาะ (BUGS ข้อ 520) · ช่องว่างหัวท้ายตัดก่อนเทียบ
        if is_latin(&a.romaji) {
            a.romaji = super::names_split::fold_macrons(a.romaji.trim());
        }
        let mut kanji = if !a.kanji.trim().is_empty() && !is_latin(&a.kanji) {
            a.kanji.trim().to_string()
        } else if !a.name.trim().is_empty() && !is_latin(&a.name) {
            a.name.trim().to_string()
        } else {
            String::new()
        };
        // ชื่ออังกฤษล้วน (JavLibrary ภาษาอังกฤษ) หาคันจิกับรูปจากตารางตั้งต้นก่อนจัดชื่อ · เดิมเติมหลังจัดชื่อ ชื่อจึงค้างแบบชื่อต้นก่อน (Gemini ชี้ BUGS ข้อ 524)
        if kanji.is_empty() {
            let probe = if is_latin(&a.romaji) {
                a.romaji.clone()
            } else {
                a.name.trim().to_string()
            };
            if let Some(sd) = seed_by_romaji_any(&probe) {
                kanji = sd.kanji;
            }
        }
        let seed = if kanji.is_empty() {
            None
        } else {
            super::names_seed::by_kanji(&kanji)
        };
        if let Some(sd) = &seed
            && a.thumb.trim().is_empty()
            && sd.thumb.starts_with("http")
        {
            a.thumb = sd.thumb.clone();
        }
        let seed_romaji = seed.as_ref().map(|s| s.romaji.clone());
        // ชื่อที่เคยจดไว้ของคันจินี้ ใช้เป็นหลักฐานจัดชื่อด้วย ชื่อติดกันหรือกลับลำดับจากเว็บจะไม่จดทับชื่อดีที่มีอยู่ (Gemini เสนอ BUGS ข้อ 584.208)
        // ใช้เฉพาะชื่อที่มีวรรค ชื่อคำเดียวไปทำให้ตัวจัดชื่อคิดว่าคนนี้ชื่อคำเดียว
        let known = if kanji.is_empty() {
            None
        } else {
            added.get(&kanji).or_else(|| table.get(&kanji)).cloned()
        };
        let reference = seed_romaji
            .as_deref()
            .or_else(|| known.as_deref().filter(|k| k.trim().contains(' ')));
        // แบ่งชื่อที่ติดกันจากรูปของ DMM แล้วเรียงนามสกุลก่อน (BUGS ข้อ 514.6 517)
        if let Some(s) = super::names_split::normalize(&a.romaji, &a.thumb, reference) {
            if is_latin(&a.name) || a.name.trim().is_empty() {
                a.name = s.clone();
            }
            a.romaji = s;
        }
        // ยังติดกันอยู่ แต่ชื่อที่จดไว้มีวรรค แบ่งตามชื่อที่จดไว้ Asaminami เป็น Asami Nami
        if is_latin(&a.romaji)
            && !a.romaji.trim().contains(' ')
            && let Some(s) = known
                .as_deref()
                .filter(|k| k.contains(' '))
                .and_then(|k| super::names_split::spaced_from_text(&a.romaji, k))
        {
            // ตัวแบ่งคืนลำดับตามตัวอักษรที่เว็บส่ง ติดกันแบบชื่อต้นก่อนได้ชื่อกลับลำดับ เรียงตามชื่อที่จดไว้ก่อนจด (Gemini รอบสอง BUGS ข้อ 584.239)
            let s = super::names_split::family_first(&s, &a.thumb, known.as_deref()).unwrap_or(s);
            if is_latin(&a.name) || a.name.trim().is_empty() {
                a.name = s.clone();
            }
            a.romaji = s;
        }
        if kanji.is_empty() {
            continue;
        }
        if is_latin(&a.romaji) {
            if known.as_deref() != Some(a.romaji.as_str()) {
                added.insert(kanji.clone(), a.romaji.clone());
            }
            if a.kanji.trim().is_empty() || is_latin(&a.kanji) {
                a.kanji = kanji;
            }
        } else if let Some(r) = known {
            // ชื่อที่เคยจดแบบติดกันหรือชื่อต้นก่อน จัดใหม่แล้วจดทับ
            let r = match super::names_split::normalize(&r, &a.thumb, seed_romaji.as_deref()) {
                Some(s) => {
                    added.insert(kanji.clone(), s.clone());
                    s
                }
                None => r,
            };
            a.romaji = r.clone();
            a.kanji = kanji;
            a.name = r;
        } else if let Some(sd) = seed {
            // ยังไม่เคยเรียนคนนี้ ใช้รายชื่อตั้งต้นจาก Javinizer (AUDIT-2026-12-12 ข้อ 75 · BUGS ข้อ 469.2) ไม่จดลงตารางที่เรียนเอง
            a.romaji = sd.romaji.clone();
            a.kanji = kanji;
            a.name = sd.romaji;
        } else {
            // ชื่อญี่ปุ่นที่ตัวอ่านใส่ไว้ในช่องอักษรโรมันด้วย (JavDB) ล้างช่องนั้น ให้หน้าจอรู้ว่ายังไม่มีอักษรโรมัน
            a.kanji = kanji;
            a.romaji.clear();
        }
    }
    // เสียงยาวตัดทิ้งแบบเดียวกันทั้งชื่อจากเว็บและชื่อที่แปลงจากคานะ เดิม Ooba กับ Otori อยู่คลังเดียวกัน (BUGS ข้อ 1424.3)
    for (kanji, roman) in &mut added {
        *roman = short_long(roman, kanji);
    }
    added.retain(|kanji, roman| table.get(kanji) != Some(roman));
    // ชื่อแบบคุนเรคู่กับเฮปเบิร์น เติมหลังจัดชื่อเสร็จ (BUGS ข้อ 520)
    for a in list.iter_mut() {
        let named = a.name == a.romaji;
        a.romaji = short_long(&a.romaji, &a.kanji);
        if named {
            a.name.clone_from(&a.romaji);
        }
        a.kunrei = super::names_split::kunrei(&a.romaji);
    }
    added
}

/// ชื่อแรกของชื่อค่ายที่คั่นด้วยจุลภาคหรือจุลภาคญี่ปุ่น
pub fn clean_studio(s: &str) -> String {
    s.split([',', '、', '，'])
        .map(str::trim)
        .find(|p| !p.is_empty())
        .unwrap_or_default()
        .to_string()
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
    let table: BTreeMap<String, String> = loaded.map(|l| l.data).unwrap_or_default();
    // ชื่อเก่าในวงเล็บไปอยู่ชื่ออื่นก่อน ตารางที่เรียนเองจดเฉพาะชื่อหลัก (BUGS ข้อ 985.1)
    m.actresses.iter_mut().for_each(super::names_old::clean);
    // ชื่อติดกันที่ไม่มีรูปของ DMM บอกจุดแบ่ง ใช้ชื่อที่เขียนเว้นวรรคในชื่อเรื่องภาษาอังกฤษของเรื่องนี้ (BUGS ข้อ 584.117)
    split_from_title(&mut m.actresses, &m.title_en);
    // ลำดับชื่อที่ยืนยันแล้วชนะลำดับที่เว็บส่งมา เรียงก่อนจดตารางที่เรียนเอง ตารางจึงไม่จดลำดับผิด แล้วเรียงซ้ำหลังจัดชื่อ (BUGS ข้อ 584.189)
    let order = super::names_order::load(app);
    super::names_order::apply(&mut m.actresses, &order);
    let mut added = fix_actresses(&mut m.actresses, &table);
    if super::names_order::apply(&mut m.actresses, &order) {
        // ตารางสองภาษาจดลำดับที่ยืนยันแล้วด้วย คู่ที่จดไว้เดิมแบบกลับลำดับก็แก้ ไม่ใช่แค่คู่ที่เพิ่งได้รอบนี้ (Gemini รอบสอง BUGS ข้อ 584.239)
        for a in &m.actresses {
            let k = a.kanji.trim();
            if !k.is_empty() && is_latin(&a.romaji) && table.get(k) != Some(&a.romaji) {
                added.insert(k.to_string(), a.romaji.clone());
            }
        }
    }
    // บันทึกแบบปลอดภัย เฉพาะคู่ที่เปลี่ยนในรอบนี้ (งานอื่นที่จดพร้อมกันไม่โดนค่าเก่าทับ · Gemini ชี้ BUGS ข้อ 524) · อ่านของเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ
    if !added.is_empty() && can_save {
        let _ = super::jsonfile::update::<BTreeMap<String, String>>(&path, |t| t.extend(added));
    }
    // ตัวแปลงชื่อรุ่นฝั่ง Rust ที่เลือกในหน้าตั้งค่า แปลงจากคำอ่านคานะทับชื่อที่จัดแล้ว (BUGS ข้อ 954)
    super::namekit::select::apply_selected(app, &mut m.actresses);
    // ชื่อที่ผู้ใช้แก้เองชนะทุกอย่าง (BUGS ข้อ 1437)
    super::actress_fix::apply(&mut m.actresses, &super::actress_fix::load(app));
}

#[cfg(test)]
#[path = "names_tests.rs"]
mod tests;
