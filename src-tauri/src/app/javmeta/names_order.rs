//! ลำดับชื่อนักแสดงที่ยืนยันแล้ว นามสกุลก่อนเสมอ ไม่ว่าเว็บส่งมาลำดับไหน (BUGS ข้อ 584.189 พี่กัน
//! "ไม่ใช่ชื่ออื่นสิ มันชื่อเดียวกันนน ก็ระบบชื่อเราคือ ได้ชื่อแบบไหนมา มันต้องประบเป้นนามสกุลขึ้นห่อนนั้")
//!
//! ตัวแก้ชื่อ names.rs เรียงนามสกุลก่อนได้เฉพาะตอนมีรูปของ DMM หรือรายชื่อตั้งต้นบอก ไม่มีก็ใช้ลำดับที่ดึงมา (JavLibrary เขียน Alice Nanase)
//! ตารางนี้เก็บลำดับที่ยืนยันแล้ว จาก minnano-av ที่ตัวอ่านคานะตรวจแล้ว · กุญแจคือคำในชื่อเรียงตามตัวอักษร สองลำดับได้กุญแจเดียวกัน
//! เก็บที่ AppData/jav_actress_order.json · ไม่ใช่ตารางชื่ออื่น ชื่อสลับลำดับคือชื่อเดียวกัน
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use tauri::{AppHandle, Manager, State};

use super::{Actress, JavMeta, JavMetaStore};
use crate::app::actlog;

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_actress_order.json"))
}

/// กุญแจของชื่อ ไม่สนลำดับคำ ไม่สนตัวพิมพ์ · Alice Nanase กับ Nanase Alice ได้ alice nanase
pub(crate) fn order_key(name: &str) -> String {
    // ขีดเสียงยาวยุบก่อน Satō กับ Sato ได้กุญแจเดียวกัน (Gemini รอบสอง BUGS ข้อ 584.239)
    let mut w: Vec<String> = super::names_split::fold_macrons(name)
        .split_whitespace()
        .map(str::to_lowercase)
        .collect();
    w.sort();
    w.join(" ")
}

/// ลำดับที่ยืนยันแล้วของคนหนึ่ง จำคันจิไว้ด้วย คนละคนที่ชื่อสลับกันพอดี (Aoi Rena กับ Rena Aoi คันจิต่าง BUGS ข้อ 518) ไม่โดนกลับตาม
/// (แคลร์ตรวจโค้ดตัวเองเจอ BUGS ข้อ 584.208.2)
#[derive(Debug, Clone, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(default)]
pub struct Ordered {
    pub roman: String,
    pub kanji: String,
}

/// กุญแจเดียวเก็บได้หลายคน คนละคนที่ชื่อสลับกันพอดีอยู่กุญแจเดียวกัน แยกด้วยคันจิ
pub(crate) type Table = BTreeMap<String, Vec<Ordered>>;

/// ชื่อนี้ในลำดับที่ยืนยันแล้ว · ไม่มีในตาราง เป็นคำเดียว หรือคันจิของคนนี้ต่างจากที่จำไว้ ได้ None
pub(crate) fn ordered(table: &Table, name: &str, kanji: &str) -> Option<String> {
    let n = name.trim();
    if n.split_whitespace().count() < 2 {
        return None;
    }
    let list = table.get(&order_key(n))?;
    let k = kanji.trim();
    // มีคันจิ ใช้รายการที่คันจิตรง (หรือรายการที่ไม่ได้จำคันจิ) · ไม่มีคันจิ ใช้ได้เฉพาะเมื่อในกุญแจนี้มีคนเดียว ไม่เดา
    let o = if k.is_empty() {
        if list.len() != 1 {
            return None;
        }
        list.first()?
    } else {
        list.iter()
            .find(|o| o.kanji.trim() == k)
            .or_else(|| list.iter().find(|o| o.kanji.trim().is_empty()))?
    };
    (o.roman != n).then(|| o.roman.clone())
}

/// เรียงชื่อนักแสดงทั้งรายการตามตาราง ช่องโรมัน ช่องชื่อ และคุนเร · คืน true เมื่อมีชื่อเปลี่ยน
/// ชื่อที่ผู้ใช้แก้เองไม่แตะ เดิมกลับลำดับในคลัง ส่วนเรื่องที่ดึงใหม่กลับคืน คลังเดียวมีสองลำดับ (BUGS ข้อ 1533)
pub(crate) fn apply(list: &mut [Actress], table: &Table) -> bool {
    let mut changed = false;
    for a in list.iter_mut().filter(|a| !a.fixed) {
        if let Some(r) = ordered(table, &a.romaji, &a.kanji) {
            a.romaji = r;
            a.kunrei = super::names_split::kunrei(&a.romaji);
            changed = true;
        }
        if let Some(r) = ordered(table, &a.name, &a.kanji) {
            a.name = r;
            changed = true;
        }
    }
    changed
}

/// ตารางลำดับที่ยืนยันแล้ว อ่านไม่ได้ได้ตารางว่าง
pub(crate) fn load(app: &AppHandle) -> Table {
    file_of(app)
        .and_then(|p| super::jsonfile::load::<Table>(&p).ok())
        .map(|l| l.data)
        .unwrap_or_default()
}

/// จดลำดับชื่อที่ยืนยันแล้ว แล้วแก้ชื่อในทุกเรื่องของคลังให้ตรง · คืนจำนวนเรื่องที่แก้
/// หน้าจอเรียกตอนบันทึกประวัติจาก minnano-av ที่ชื่อในคลังสลับลำดับ (JavProfileBulk.tsx JavProfileReview.tsx)
#[tauri::command]
pub fn jav_actress_set_order(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    roman: &str,
    kanji: &str,
) -> Result<usize, String> {
    let r = roman.split_whitespace().collect::<Vec<_>>().join(" ");
    if r.split(' ').count() != 2 {
        return Err("ชื่อต้องมีนามสกุลกับชื่อต้น".into());
    }
    let path = file_of(&app).ok_or("หาโฟลเดอร์ข้อมูลของโปรแกรมไม่เจอ")?;
    let one = Ordered {
        roman: r.clone(),
        kanji: kanji.trim().to_string(),
    };
    super::jsonfile::update::<Table>(&path, |t| {
        let list = t.entry(order_key(&r)).or_default();
        // คนเดิม (คันจิเดียวกัน) แทนที่ คนใหม่ต่อท้าย
        list.retain(|o| o.kanji.trim() != one.kanji);
        list.push(one.clone());
    })?;
    let table = Table::from([(order_key(&r), vec![one])]);
    let n = store.edit_all(|m: &mut JavMeta| apply(&mut m.actresses, &table))?;
    actlog::note("เรียงชื่อนักแสดงนามสกุลก่อน", &format!("{r} แก้ {n} เรื่อง"));
    Ok(n)
}

#[cfg(test)]
#[path = "names_order_tests.rs"]
mod tests;
