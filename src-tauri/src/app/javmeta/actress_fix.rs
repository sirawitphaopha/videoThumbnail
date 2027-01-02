//! ชื่อนักแสดงที่ผู้ใช้แก้เอง โรมัน ญี่ปุ่น คำอ่าน แก้ครั้งเดียวได้ทุกเรื่อง (BUGS ข้อ 1437)
//! เดิมแก้ได้ทีละเรื่องในหน้าแก้ข้อมูลหนัง ไม่มีช่องคำอ่าน และดึงใหม่แล้วกลับไปเป็นชื่อจากเว็บ
//! จดไว้ที่ AppData/jav_actress_fixed.json พร้อมชื่อเดิม ดึงเรื่องใหม่ได้ชื่อเดิมมาก็แก้ให้เหมือนที่ผู้ใช้แก้ไว้
//! ห้ามใช้ unsafe / unwrap / expect

use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::names_order::order_key;
use super::names_split::kunrei;
use super::{Actress, JavMetaStore, jsonfile};
use crate::app::actlog;

/// ชื่อหนึ่งแบบของนักแสดง
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Named {
    pub roman: String,
    pub kanji: String,
    pub kana: String,
}

/// คนหนึ่งที่แก้ชื่อไว้ · was คือชื่อก่อนแก้ทุกรอบ
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Fixed {
    pub now: Named,
    pub was: Vec<Named>,
}

/// ชื่อญี่ปุ่นไม่นับช่องว่าง
fn bare(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).collect()
}

impl Named {
    fn clean(self) -> Self {
        let words = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
        Self {
            roman: words(&self.roman),
            kanji: words(&self.kanji),
            kana: words(&self.kana),
        }
    }

    /// เขียนชื่อเหมือนกันไหม ไม่ดูคำอ่าน
    fn same(&self, other: &Self) -> bool {
        self.roman == other.roman && bare(&self.kanji) == bare(&other.kanji)
    }

    /// นักแสดงในข้อมูลหนังคือชื่อนี้ไหม · มีชื่อญี่ปุ่นดูชื่อญี่ปุ่นอย่างเดียว คนละคนที่ชื่อโรมันตรงกันไม่โดนแก้ตาม
    /// เว็บให้มาแต่ชื่อโรมัน เทียบเฉพาะกับชื่อที่จดไว้แบบไม่มีคันจิเหมือนกัน ไม่เอาคันจิของคนชื่อพ้องมาใส่ (BUGS ข้อ 1528)
    fn is(&self, a: &Actress) -> bool {
        let kanji = bare(&a.kanji);
        if !kanji.is_empty() {
            return kanji == bare(&self.kanji);
        }
        if !self.kanji.is_empty() {
            return false;
        }
        let roman = if a.romaji.trim().is_empty() {
            &a.name
        } else {
            &a.romaji
        };
        !roman.trim().is_empty() && order_key(roman) == order_key(&self.roman)
    }

    fn put(&self, a: &mut Actress) -> bool {
        let old = a.clone();
        // ช่องชื่อเก็บโรมันหรือญี่ปุ่นตามที่เว็บส่งมา คงแบบเดิม
        let in_kanji = !a.kanji.is_empty() && a.name == a.kanji && !self.kanji.is_empty();
        a.name
            .clone_from(if in_kanji { &self.kanji } else { &self.roman });
        a.romaji.clone_from(&self.roman);
        a.kunrei = kunrei(&self.roman);
        if !self.kanji.is_empty() {
            a.kanji.clone_from(&self.kanji);
        }
        if !self.kana.is_empty() {
            a.kana.clone_from(&self.kana);
        }
        a.fixed = true;
        *a != old
    }
}

/// แก้ชื่อตามที่จดไว้ทั้งรายการ · คืน true เมื่อมีชื่อเปลี่ยน
pub(super) fn apply(list: &mut [Actress], table: &[Fixed]) -> bool {
    let mut changed = false;
    for a in list.iter_mut() {
        let hit = table
            .iter()
            .find(|f| std::iter::once(&f.now).chain(&f.was).any(|n| n.is(a)));
        if let Some(f) = hit {
            changed |= f.now.put(a);
        }
    }
    changed
}

/// จดชื่อที่แก้ · คนที่เคยแก้แล้วต่อประวัติเดิม ไม่เพิ่มคนซ้ำ
fn remember(table: &mut Vec<Fixed>, old: &Named, new: &Named) -> Fixed {
    let at = table.iter().position(|f| f.now.same(old));
    let mut one = at.map(|i| table.remove(i)).unwrap_or_default();
    // ชื่อที่แก้กลับมาใช้ ไม่ใช่ชื่อเดิมแล้ว
    one.was.retain(|n| !n.same(new) && !n.same(old));
    if !old.same(new) {
        one.was.push(old.clone());
    }
    one.now = new.clone();
    table.push(one.clone());
    one
}

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_actress_fixed.json"))
}

/// ชื่อที่แก้ไว้ทั้งหมด ให้ตัวจัดชื่อตอนดึงใช้ · อ่านไม่ได้ได้รายการว่าง
pub(super) fn load(app: &AppHandle) -> Vec<Fixed> {
    file_of(app)
        .map(|p| jsonfile::read_or_default(&p))
        .unwrap_or_default()
}

/// แก้ชื่อนักแสดงหนึ่งคนในทุกเรื่องของคลัง แล้วจดไว้ใช้ตอนดึงใหม่ · คืนจำนวนเรื่องที่แก้
#[tauri::command]
pub fn jav_actress_fix(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    old: Named,
    new: Named,
) -> Result<usize, String> {
    let (old, new) = (old.clean(), new.clean());
    if new.roman.is_empty() {
        return Err("ยังไม่ได้ใส่ชื่อโรมัน".into());
    }
    let path = file_of(&app).ok_or("หาโฟลเดอร์ข้อมูลของโปรแกรมไม่เจอ")?;
    let mut one = Fixed::default();
    jsonfile::update(&path, |t: &mut Vec<Fixed>| one = remember(t, &old, &new))?;
    let n = store.edit_all(|m| apply(&mut m.actresses, std::slice::from_ref(&one)))?;
    actlog::note(
        "แก้ชื่อนักแสดง",
        &format!("{} เป็น {} แก้ {n} เรื่อง", old.roman, new.roman),
    );
    Ok(n)
}

#[cfg(test)]
#[path = "actress_fix_tests.rs"]
mod tests;
