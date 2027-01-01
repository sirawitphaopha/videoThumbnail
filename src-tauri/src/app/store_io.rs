//! อ่านกับเขียนไฟล์ตั้งค่าแบบปลอดภัย · แยกจาก store.rs 12 ธ.ค. 2569 ไฟล์นั้นเกิน 450 บรรทัดตอนเติมค่าตั้งลำดับเว็บต่อช่องข้อมูล
//! (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3) เนื้อโค้ดย้ายมาตรง ๆ ไม่ได้แก้ · ที่อยู่ crate::app::store::write_atomic เหมือนเดิม
use std::fs;
use std::io::Write;
use std::path::Path;

use serde_json::Value;

use super::Settings;
use crate::app::held;

/// เขียนไฟล์แบบปลอดภัย ไฟล์ชั่วคราว → ลงดิสก์ → เก็บของเดิมเป็น .bak → เปลี่ยนชื่อ
/// `backup_current` = ไฟล์ปัจจุบันอ่านได้ถูกต้องไหม · ไฟล์ปัจจุบันเสียอยู่ ห้ามคัดลอกไปทับ .bak ที่ดี
/// (เดิมคัดลอกเสมอ ไฟล์เสียครึ่งไฟล์แล้วโปรแกรมใช้ .bak พอบันทึกครั้งถัดไป .bak ที่ดีโดนไฟล์เสียทับ)
pub fn write_atomic(path: &Path, bytes: &[u8], backup_current: bool) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    if backup_current && path.exists() {
        let bak = path.with_extension("json.bak");
        // ไฟล์ของโปรแกรมเอง ทับ .bak เดิมได้ (คนละเรื่องกับไฟล์หนังของพี่กันที่ห้ามทับเด็ดขาด)
        fs::copy(path, &bak)?;
    }
    fs::rename(&tmp, path)
}

pub(super) fn read_settings(path: &Path) -> Option<Settings> {
    let bytes = held::bytes(path).ok()?;
    let v: Value = serde_json::from_slice(&bytes).ok()?;
    if !v.is_object() {
        return None;
    }
    serde_json::from_value::<Settings>(v)
        .ok()
        .map(Settings::sanitize)
}

/// อ่านทีละช่อง ช่องที่ผิดชนิดใช้ค่าตั้งต้นเฉพาะช่องนั้น ช่องอื่นอยู่ครบ (AUDIT ข้อ 129)
/// เดิมช่องเดียวผิดชนิด (เช่นเลขเกินที่ช่องรับ) ทั้งไฟล์ถูกทิ้ง ไฟล์สำรองที่เขียนจากรุ่นเดียวกันก็ผิดแบบเดียวกัน แล้วรายชื่อโฟลเดอร์หนังหายทั้งหมด
/// ช่องที่เป็นชุดย่อย (ค่ารูปกราฟ) ลองทีละช่องย่อยด้วย · คืน None เฉพาะไฟล์ที่อ่านเป็น JSON ไม่ได้เลย
pub(super) fn read_settings_lenient(path: &Path) -> Option<(Settings, Vec<String>)> {
    let bytes = held::bytes(path).ok()?;
    let Value::Object(file) = serde_json::from_slice::<Value>(&bytes).ok()? else {
        return None;
    };
    let mut cand = serde_json::to_value(Settings::default()).ok()?;
    let ok = |v: &Value| serde_json::from_value::<Settings>(v.clone()).is_ok();
    let mut bad = vec![];
    for (k, v) in file {
        let Some(dflt) = cand.get(&k).cloned() else {
            continue;
        }; // ช่องที่รุ่นนี้ไม่รู้จัก ข้ามไป
        cand[&k] = v.clone();
        if ok(&cand) {
            continue;
        }
        cand[&k] = dflt.clone();
        match (v, dflt) {
            (Value::Object(sub), Value::Object(_)) => {
                for (k2, v2) in sub {
                    let Some(d2) = cand[&k].get(&k2).cloned() else {
                        continue;
                    };
                    cand[&k][&k2] = v2;
                    if !ok(&cand) {
                        cand[&k][&k2] = d2;
                        bad.push(format!("{k}.{k2}"));
                    }
                }
            }
            _ => bad.push(k),
        }
    }
    let s = serde_json::from_value::<Settings>(cand).ok()?.sanitize();
    Some((s, bad))
}
