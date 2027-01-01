//! ตั้งชื่ออื่นชื่อใดก็ได้เป็นชื่อหลักของนักแสดง (BUGS ข้อ 584.188 พี่กัน "เนื่องจากมันหลายชื่อ สร้างระบบงี้เลย เลือกชื่อนั้นๆเป็นชื่อหลักได้")
//! ประวัติกับรูปเก็บตามชื่อหลัก เปลี่ยนชื่อหลักแล้วย้ายตามไปด้วย ไม่อย่างนั้นข้อมูลเหมือนหาย
//! ตารางชื่ออื่น รูปที่เลือกใช้ และคนที่ชอบ อยู่ในค่าตั้ง หน้าจอเป็นคนแก้ (src/lib/actressMain.ts)
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use tauri::AppHandle;

use super::jsonfile;
use crate::app::actlog;

use super::actress_photos::is_photo_of;
use super::actress_profile::ActressProfile;
use super::fetch::{cache_dir, photo_key};
use super::fetch_net::loading;

/// ย้ายรูปของกุญแจเดิมไปกุญแจใหม่ ท้ายชื่อไฟล์คงเดิม · ปลายทางมีไฟล์อยู่แล้วไม่ทับ · คืนคู่ที่อยู่เดิมกับที่อยู่ใหม่
pub(crate) fn move_photos_in(dir: &Path, old_key: &str, new_key: &str) -> Vec<(String, String)> {
    if old_key == new_key {
        return vec![];
    }
    let mut out = vec![];
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let path = e.path();
        if !path.is_file() {
            continue;
        }
        let Some(stem) = path.file_stem().map(|s| s.to_string_lossy().to_string()) else {
            continue;
        };
        // ไฟล์ที่กำลังโหลดอยู่ไม่ย้าย ตัวโหลดจะย้ายชื่อไม่เจอ (Gemini รอบสอง BUGS ข้อ 584.239)
        if !is_photo_of(old_key, &stem) || stem.ends_with(".part") || loading(&path) {
            continue;
        }
        // รูปครอปแบบเดิมชื่อเท่ากุญแจ ได้ชื่อใหม่เท่ากุญแจใหม่ · รูปที่ดึงจากเว็บคงส่วนหลังตัวคั่น
        let rest = &stem[old_key.len()..];
        let ext = path
            .extension()
            .map(|x| format!(".{}", x.to_string_lossy()))
            .unwrap_or_default();
        let to = dir.join(format!("{new_key}{rest}{ext}"));
        if to.exists() || fs::rename(&path, &to).is_err() {
            continue;
        }
        out.push((
            path.to_string_lossy().to_string(),
            to.to_string_lossy().to_string(),
        ));
    }
    out
}

/// ย้ายประวัติจากชื่อเดิมไปชื่อใหม่ · ชื่อใหม่มีประวัติอยู่แล้วคงของชื่อใหม่ ไม่ทับ
pub(crate) fn move_profile(m: &mut BTreeMap<String, ActressProfile>, old: &str, new: &str) {
    if old == new || m.contains_key(new) {
        return;
    }
    if let Some(p) = m.remove(old) {
        m.insert(new.to_string(), p);
    }
}

/// เปลี่ยนชื่อหลักของนักแสดง ย้ายประวัติกับรูปตามไป · คืนคู่ที่อยู่รูปเดิมกับใหม่ ให้หน้าจอแก้รูปที่เลือกใช้ในค่าตั้ง
#[tauri::command]
pub fn jav_actress_set_main(
    app: AppHandle,
    old: &str,
    new: &str,
) -> Result<Vec<(String, String)>, String> {
    let (old, new) = (old.trim().to_string(), new.trim().to_string());
    if old.is_empty() || new.is_empty() {
        return Err("ชื่อว่าง".into());
    }
    let base = cache_dir(&app)?;
    jsonfile::update(
        &base.join(super::actress_profile_cmd::PROFILES),
        |m: &mut BTreeMap<String, ActressProfile>| {
            move_profile(m, &old, &new);
        },
    )?;
    let dir = base.join("actresses");
    let moved = if dir.is_dir() {
        move_photos_in(&dir, &photo_key(&old), &photo_key(&new))
    } else {
        vec![]
    };
    actlog::note(
        "ตั้งชื่อหลักนักแสดง",
        &format!("{old} เป็น {new} ย้ายรูป {} รูป", moved.len()),
    );
    Ok(moved)
}

/// เอาประวัติของคนนี้ออกจากตาราง · คืน true เมื่อมีอยู่แล้วเอาออก
pub(crate) fn remove_profile(m: &mut BTreeMap<String, ActressProfile>, name: &str) -> bool {
    m.remove(name.trim()).is_some()
}

/// ลบประวัติที่บันทึกไว้ของนักแสดงคนนี้ รูปไม่แตะ ดึงใหม่ได้ทุกเมื่อ (BUGS ข้อ 584.235 พี่กัน "ขอปุ่มลบข้อมูลได้")
#[tauri::command]
pub fn jav_actress_profile_remove(app: AppHandle, name: &str) -> Result<bool, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("ชื่อว่าง".into());
    }
    let mut gone = false;
    jsonfile::update(
        &super::actress_profile_cmd::file_of(&app)?,
        |m: &mut BTreeMap<String, ActressProfile>| {
            gone = remove_profile(m, &name);
        },
    )?;
    if gone {
        actlog::note("ลบประวัตินักแสดง", &name);
    }
    Ok(gone)
}

#[cfg(test)]
#[path = "actress_rename_tests.rs"]
mod tests;
