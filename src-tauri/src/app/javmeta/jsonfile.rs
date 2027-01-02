//! ทะเบียน JSON ของคลังหนังผู้ใหญ่ (ปก ที่จำการครอปตามค่าย คำตอบครอป) อ่านกับบันทึกแบบไม่ทับของดี
//! เดิมอ่านไม่ได้ถือว่าว่าง แล้วบันทึกครั้งถัดไปเขียนทับทั้งไฟล์ด้วย fs::write ไฟดับกลางทางครั้งเดียว ปกที่ครอปและยืนยันไว้หายทั้งคลัง
//! (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
use std::path::Path;

use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::app::held::{self, Kept};
use crate::app::store::write_atomic;

/// ไฟล์ที่อ่านไม่ได้กับไฟล์สำรองของมันไปอยู่ชื่ออื่น วันหลังยังแกะได้ แล้วเริ่มไฟล์ใหม่ได้ · ไม่มีไฟล์ไม่ใช่เรื่องผิด
pub fn set_aside(path: &Path) -> Result<(), String> {
    let at = crate::grab::now_ms();
    for (from, tail) in [
        (path.to_path_buf(), "json"),
        (path.with_extension("json.bak"), "bak"),
    ] {
        let to = path.with_extension(format!("broken-{at}.{tail}.txt"));
        match std::fs::rename(&from, to) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                return Err(format!("เก็บไฟล์เดิมไว้ชื่ออื่นไม่ได้ {e}"));
            }
            _ => {}
        }
    }
    Ok(())
}

/// ผลอ่านทะเบียน · ok = ไฟล์หลักอ่านได้ (หรือยังไม่มีไฟล์) · false = ใช้ไฟล์สำรอง .bak แทน
pub struct Loaded<T> {
    pub data: T,
    pub ok: bool,
}

/// อ่านทะเบียน · ไม่มีไฟล์ต่างจากอ่านไม่ได้ (Gemini ชี้ BUGS ข้อ 560) · ยังไม่มีทั้งไฟล์หลักและสำรอง = ค่าว่าง · ไฟล์หลักเสีย ใช้ .bak · เสียทั้งคู่ = Err (ห้ามบันทึกทับ)
pub fn load<T: DeserializeOwned + Default>(path: &Path) -> Result<Loaded<T>, String> {
    let bak = path.with_extension("json.bak");
    let main_why = match held::json(path) {
        Kept::Good(d) => return Ok(Loaded { data: d, ok: true }),
        Kept::Gone => None,
        // ไฟล์ดีแต่ถูกจับอยู่ ไฟล์สำรองเก่ากว่าหนึ่งครั้ง ใช้แล้วบันทึกต่อการแก้ล่าสุดหาย (BUGS ข้อ 1526)
        Kept::Unread(e) => {
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            return Err(format!(
                "โปรแกรมอื่นจับไฟล์ {name} อยู่ ลองใหม่อีกครั้ง ของเดิมยังอยู่ครบ ({e})"
            ));
        }
        Kept::Broken(e) => Some(e),
    };
    // ค่าว่างได้เฉพาะตอนไม่มีทั้งสองไฟล์ · ไฟล์หลักหายแต่ไฟล์สำรองเสีย ไม่ถือว่าคลังใหม่ (เดิมคืนค่าว่างแล้วบันทึกทับ · Gemini ชี้ BUGS ข้อ 560)
    let bak_why = match held::json(&bak) {
        Kept::Good(d) => return Ok(Loaded { data: d, ok: false }),
        Kept::Gone if main_why.is_none() => {
            return Ok(Loaded {
                data: T::default(),
                ok: true,
            });
        }
        Kept::Gone => "ไม่มีไฟล์".to_string(),
        Kept::Unread(e) | Kept::Broken(e) => e,
    };
    Err(format!(
        "อ่านไฟล์ {} ไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง จึงยังไม่บันทึกทับ เพื่อไม่ให้ข้อมูลเดิมหาย (ไฟล์หลัก {} · ไฟล์สำรอง {})",
        path.file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        main_why.as_deref().unwrap_or("ไม่มีไฟล์"),
        bak_why
    ))
}

/// ใช้ไฟล์สำรองอยู่ ต้องบอกบนจอ ของที่แก้ครั้งล่าสุดอาจไม่อยู่ในนั้น
pub fn say_old(what: &str, folder: &Path) -> String {
    format!(
        "ไฟล์ที่จำ{what}ไว้เสีย จึงใช้ฉบับสำรองซึ่งเก่ากว่าหนึ่งครั้ง การแก้ครั้งล่าสุดอาจหายไป ไฟล์ที่เสียยังอยู่ใน {}",
        folder.display()
    )
}

/// อ่านเพื่อแสดงอย่างเดียว · อ่านไม่ได้คืนค่าว่าง (ไม่บันทึกอะไร)
pub fn read_or_default<T: DeserializeOwned + Default>(path: &Path) -> T {
    let read = |file: &Path| held::json(file).good();
    read(path)
        .or_else(|| read(&path.with_extension("json.bak")))
        .unwrap_or_default()
}

/// อ่าน แก้ แล้วบันทึกแบบปลอดภัย (ไฟล์ชั่วคราว ลงดิสก์ แล้วเปลี่ยนชื่อ) · อ่านไม่ได้ทั้งคู่ไม่บันทึก คืน Err
/// ไฟล์หลักเสียอยู่ ไม่คัดลอกไปทับ .bak ที่ดี
pub fn update<T: DeserializeOwned + Serialize + Default>(
    path: &Path,
    change: impl FnOnce(&mut T),
) -> Result<(), String> {
    update_if(path, |data| {
        change(data);
        true
    })
}

/// แบบเดียวกับ update · change คืน false คือไม่มีอะไรเปลี่ยน ไม่เขียนไฟล์
pub fn update_if<T: DeserializeOwned + Serialize + Default>(
    path: &Path,
    change: impl FnOnce(&mut T) -> bool,
) -> Result<(), String> {
    let Loaded { mut data, ok } = load::<T>(path)?;
    if !ok {
        // ไฟล์หลักอ่านไม่ได้ ใช้ไฟล์สำรอง จดไว้ให้รู้ (Gemini ชี้ BUGS ข้อ 560)
        crate::app::actlog::note("กู้ทะเบียนจากไฟล์สำรอง", &path.display().to_string());
    }
    if !change(&mut data) {
        return Ok(());
    }
    let bytes = serde_json::to_vec_pretty(&data).map_err(|e| e.to_string())?;
    write_atomic(path, &bytes, ok).map_err(|e| {
        format!(
            "บันทึก {} ไม่ได้ {e}",
            path.file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        )
    })
}

/// ทิ้งไฟล์ที่เนื้อเสีย ใช้กับของที่คำนวณใหม่ได้เท่านั้น รอบหน้าเริ่มสมุดใหม่ ไม่ใช่จำไม่ได้ตลอดไป
/// ไฟล์ที่ถูกโปรแกรมอื่นจับอยู่ไม่ใช่ไฟล์เสีย ไม่แตะ (BUGS ข้อ 1534)
pub fn drop_broken<T: DeserializeOwned>(path: &Path) {
    for file in [path.to_path_buf(), path.with_extension("json.bak")] {
        if matches!(held::json::<T>(&file), Kept::Broken(_)) {
            let _ = std::fs::remove_file(file);
        }
    }
}

#[cfg(test)]
#[path = "jsonfile_tests.rs"]
mod tests;
