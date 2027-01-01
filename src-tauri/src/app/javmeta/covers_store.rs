//! ทะเบียนปก covers.json อ่าน บันทึก แก้ทั้งคลัง · แยกจาก covers.rs เนื้อเดิมไม่แก้ (BUGS ข้อ 1008)
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::AppHandle;

use super::covers::{CoverRec, dir_of};
use super::covers_keep::merge_prepared;
use super::covers_spine::Spine;
use crate::app::lock::LockExt;

static LOCK: Mutex<()> = Mutex::new(());

/// ถือไว้ระหว่างสลับที่เก็บ ทะเบียนปกไม่ถูกเขียนตอนโฟลเดอร์ไม่อยู่ที่เดิม (home.rs)
pub(super) fn hold() -> std::sync::MutexGuard<'static, ()> {
    LOCK.lock_or_recover()
}

/// ระหว่างย้ายที่เก็บ คนอ่านต้องรอให้สลับเสร็จก่อน ไม่งั้นเจอโฟลเดอร์ว่างชั่วครู่แล้วเห็นเป็นไม่มีปกสักเรื่อง (BUGS ข้อ 1526)
fn still() -> Option<std::sync::MutexGuard<'static, ()>> {
    super::home_cmd::moving().then(hold)
}

/// ทะเบียนทั้งหมด · เสียทั้งไฟล์หลักและสำรองเป็น Err ให้หน้าจอบอก
pub(super) fn load_all(app: &AppHandle) -> Result<BTreeMap<String, CoverRec>, String> {
    let _still = still();
    Ok(super::jsonfile::load(&list_file(app)?)?.data)
}

pub(super) fn list_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(dir_of(app)?.join("covers.json"))
}

/// อ่านทะเบียนปก · ไฟล์หลักเสียใช้ .bak · เสียทั้งคู่ได้ค่าว่าง (ใช้ตอนแสดงหรืออ่านรายการเดียว ไม่บันทึก)
pub fn read_all(app: &AppHandle) -> BTreeMap<String, CoverRec> {
    let _still = still();
    list_file(app)
        .map(|p| super::jsonfile::read_or_default(&p))
        .unwrap_or_default()
}

/// แก้แถวล่าสุดของรหัสนี้ใต้ล็อก · อ่านแถวไปก่อนแล้วเขียนทับทั้งแถวทีหลัง กรอบที่คนครอประหว่างนั้นหาย (BUGS ข้อ 1526)
pub(super) fn edit_rec(
    app: &AppHandle,
    code: &str,
    change: impl FnOnce(&mut CoverRec) -> Result<(), String>,
) -> Result<CoverRec, String> {
    let mut out = Err("ไม่เจอปกของรหัสนี้".to_string());
    edit_all(app, |all| {
        out = change_rec(all, code, change);
        out.is_ok()
    })?;
    out
}

/// แก้สำเนาของแถวก่อน แก้ไม่สำเร็จแถวเดิมไม่ถูกแตะ
fn change_rec(
    all: &mut BTreeMap<String, CoverRec>,
    code: &str,
    change: impl FnOnce(&mut CoverRec) -> Result<(), String>,
) -> Result<CoverRec, String> {
    let row = all
        .get_mut(&code.trim().to_ascii_uppercase())
        .ok_or("ไม่เจอปกของรหัสนี้")?;
    let mut new = row.clone();
    change(&mut new)?;
    row.clone_from(&new);
    Ok(new)
}

/// เก็บแถวที่เตรียมเสร็จ · seen แถวที่อ่านไปตอนเริ่ม ระหว่างโหลดรูปคนครอปหรือเลือกใบ ใช้ของคน
/// คืนแถวที่เก็บจริง
pub(super) fn save_prepared(
    app: &AppHandle,
    seen: Option<&CoverRec>,
    rec: CoverRec,
) -> Result<CoverRec, String> {
    let mut out = rec;
    edit_all(app, |all| {
        if let Some(now) = all.get(&out.code) {
            merge_prepared(seen, now, &mut out);
        }
        all.insert(out.code.clone(), out.clone());
        true
    })?;
    Ok(out)
}

/// แก้ทะเบียนปกทั้งคลังทีเดียว · change คืน false คือไม่มีอะไรเปลี่ยน ไม่เขียนไฟล์
/// อ่านทะเบียนเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
pub(super) fn edit_all(
    app: &AppHandle,
    change: impl FnOnce(&mut BTreeMap<String, CoverRec>) -> bool,
) -> Result<(), String> {
    let _one = LOCK.lock_or_recover();
    let path = list_file(app)?;
    super::jsonfile::update_if::<BTreeMap<String, CoverRec>>(&path, change)
}

/// เอาปกที่เตรียมไว้ตั้งแต่ since (วินาที) ออกจากทะเบียน ตอนยกเลิกการดึง · จับคู่หรือคนยืนยันแล้วคงไว้ · คืนว่ามีอะไรเปลี่ยนไหม
pub(super) fn drop_fresh(
    all: &mut BTreeMap<String, CoverRec>,
    codes: &[String],
    since: u64,
) -> bool {
    let before = all.len();
    for code in codes {
        let key = code.trim().to_ascii_uppercase();
        if all
            .get(&key)
            .is_some_and(|r| r.at >= since && !r.linked && !r.confirmed)
        {
            all.remove(&key);
        }
    }
    all.len() != before
}

/// เก็บสันกับผลของเครตต่อใบที่หาได้ · ระหว่างหาคนเปลี่ยนปกหรือกรอบไปแล้ว ไม่เก็บ
pub(super) fn set_spine(app: &AppHandle, seen: &CoverRec, spine: Option<Spine>) {
    let _one = LOCK.lock_or_recover();
    let Ok(path) = list_file(app) else { return };
    let _ = super::jsonfile::update::<BTreeMap<String, CoverRec>>(&path, |all| {
        if let Some(r) = all.get_mut(&seen.code)
            && r.chosen == seen.chosen
            && r.x == seen.x
            && r.geo == seen.geo
            && r.at == seen.at
        {
            r.spine = spine;
            r.spine_done = true;
            r.cands.clone_from(&seen.cands);
        }
    });
}

#[cfg(test)]
#[path = "covers_store_tests.rs"]
mod tests;
