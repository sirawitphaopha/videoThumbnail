//! ทะเบียน JSON ของคลังหนังผู้ใหญ่ (ปก ที่จำการครอปตามค่าย คำตอบครอป) อ่านกับบันทึกแบบไม่ทับของดี
//! เดิมอ่านไม่ได้ถือว่าว่าง แล้วบันทึกครั้งถัดไปเขียนทับทั้งไฟล์ด้วย fs::write ไฟดับกลางทางครั้งเดียว ปกที่ครอปและยืนยันไว้หายทั้งคลัง
//! (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
use std::fs;
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::app::store::write_atomic;

/// ผลอ่านทะเบียน · ok = ไฟล์หลักอ่านได้ (หรือยังไม่มีไฟล์) · false = ใช้ไฟล์สำรอง .bak แทน
pub struct Loaded<T> {
    pub data: T,
    pub ok: bool,
}

fn parse<T: DeserializeOwned>(p: &Path) -> Option<T> {
    fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok())
}

/// อ่านทะเบียน · ยังไม่มีทั้งไฟล์หลักและสำรอง = ค่าว่าง · ไฟล์หลักเสีย ใช้ .bak · เสียทั้งคู่ = Err (ห้ามบันทึกทับ)
pub fn load<T: DeserializeOwned + Default>(path: &Path) -> Result<Loaded<T>, String> {
    let bak = path.with_extension("json.bak");
    if let Some(d) = parse(path) { return Ok(Loaded { data: d, ok: true }); }
    if !path.exists() && !bak.exists() { return Ok(Loaded { data: T::default(), ok: true }); }
    if let Some(d) = parse(&bak) { return Ok(Loaded { data: d, ok: false }); }
    if !path.exists() { return Ok(Loaded { data: T::default(), ok: true }); }
    Err(format!(
        "อ่านไฟล์ {} ไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง จึงยังไม่บันทึกทับ เพื่อไม่ให้ข้อมูลเดิมหาย",
        path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
    ))
}

/// อ่านเพื่อแสดงอย่างเดียว · อ่านไม่ได้คืนค่าว่าง (ไม่บันทึกอะไร)
pub fn read_or_default<T: DeserializeOwned + Default>(path: &Path) -> T {
    load(path).map(|l| l.data).unwrap_or_default()
}

/// อ่าน แก้ แล้วบันทึกแบบปลอดภัย (ไฟล์ชั่วคราว ลงดิสก์ แล้วเปลี่ยนชื่อ) · อ่านไม่ได้ทั้งคู่ไม่บันทึก คืน Err
/// ไฟล์หลักเสียอยู่ ไม่คัดลอกไปทับ .bak ที่ดี
pub fn update<T: DeserializeOwned + Serialize + Default>(path: &Path, change: impl FnOnce(&mut T)) -> Result<(), String> {
    let Loaded { mut data, ok } = load::<T>(path)?;
    change(&mut data);
    let bytes = serde_json::to_vec_pretty(&data).map_err(|e| e.to_string())?;
    write_atomic(path, &bytes, ok).map_err(|e| format!("บันทึก {} ไม่ได้ {e}", path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()))
}

#[cfg(test)]
#[path = "jsonfile_tests.rs"]
mod tests;
