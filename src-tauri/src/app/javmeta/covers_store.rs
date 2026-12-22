//! ทะเบียนปก covers.json อ่าน บันทึก แก้ทั้งคลัง · แยกจาก covers.rs เนื้อเดิมไม่แก้ (BUGS ข้อ 1008)
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::AppHandle;

use super::covers::{CoverRec, dir_of};
use super::covers_spine::Spine;
use crate::app::lock::LockExt;

static LOCK: Mutex<()> = Mutex::new(());

/// ถือไว้ระหว่างสลับที่เก็บ ทะเบียนปกไม่ถูกเขียนตอนโฟลเดอร์ไม่อยู่ที่เดิม (home.rs)
pub(super) fn hold() -> std::sync::MutexGuard<'static, ()> {
    LOCK.lock_or_recover()
}

pub(super) fn list_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(dir_of(app)?.join("covers.json"))
}

/// อ่านทะเบียนปก · ไฟล์หลักเสียใช้ .bak · เสียทั้งคู่ได้ค่าว่าง (ใช้ตอนแสดงหรืออ่านรายการเดียว ไม่บันทึก)
pub fn read_all(app: &AppHandle) -> BTreeMap<String, CoverRec> {
    list_file(app)
        .map(|p| super::jsonfile::read_or_default(&p))
        .unwrap_or_default()
}

/// บันทึกแบบปลอดภัย · อ่านทะเบียนเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
pub(super) fn save_rec(app: &AppHandle, rec: &CoverRec) -> Result<(), String> {
    let _one = LOCK.lock_or_recover();
    super::jsonfile::update::<BTreeMap<String, CoverRec>>(&list_file(app)?, |all| {
        all.insert(rec.code.clone(), rec.clone());
    })
}

/// แก้ทะเบียนปกทั้งคลังทีเดียว · change คืน false คือไม่มีอะไรเปลี่ยน ไม่เขียนไฟล์
pub(super) fn edit_all(
    app: &AppHandle,
    change: impl FnOnce(&mut BTreeMap<String, CoverRec>) -> bool,
) -> Result<(), String> {
    let path = list_file(app)?;
    let _one = LOCK.lock_or_recover();
    let mut all = super::jsonfile::load::<BTreeMap<String, CoverRec>>(&path)?.data;
    if !change(&mut all) {
        return Ok(());
    }
    super::jsonfile::update::<BTreeMap<String, CoverRec>>(&path, |now| *now = all)
}

/// เก็บสันกับผลของเครตต่อใบที่หาได้ · ระหว่างหาคนเปลี่ยนปกหรือกรอบไปแล้ว ไม่เก็บ
pub(super) fn set_spine(app: &AppHandle, seen: &CoverRec, spine: Option<Spine>) {
    let Ok(path) = list_file(app) else { return };
    let _one = LOCK.lock_or_recover();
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
