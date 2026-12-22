//! เขียนทะเบียนหมายเหตุ (กล่อง ⓘ) กลับไฟล์ JSON ตัวจริงในโฟลเดอร์โปรเจกต์ src/lib/tips (BUGS ข้อ 490 แผน docs/PLAN-2026-12-13-จัดการหมายเหตุ.md)
//! ใช้เฉพาะโหมดพัฒนา ตัวติดตั้งของจริงไม่มีคำสั่งนี้ หน้าตั้งค่าหัวข้อหมายเหตุดูได้อย่างเดียว
//! (พี่กันเคาะ "ถ้าติดตั้งเเล้ว แก้ไม่ได้ เหมือนหน้าคลิกขวา มันเอาไว้ดูเท่านั้น เเละหน้านี้มีไว้เพื่อให้เราพัฒนาได้เร็วขึ้น")
//! vite เฝ้าไฟล์ JSON อยู่ เขียนแล้วหน้าโหลดข้อความใหม่เอง กล่องจริงทุกหน้าเปลี่ยนตาม
use std::path::{Path, PathBuf};

/// ชื่อไฟล์ทะเบียนรับเฉพาะตัวอักษรอังกฤษ ตัวเลข ขีด กันเขียนออกนอกโฟลเดอร์
pub(crate) fn valid_name(file: &str) -> bool {
    !file.is_empty()
        && file.len() <= 40
        && file
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn tips_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("src")
        .join("lib")
        .join("tips")
}

/// ตรวจว่าเป็นทะเบียนที่ใช้ได้ ทุกรายการต้องมี page where w เป็นข้อความ
pub(crate) fn check_json(json: &str) -> Result<(), String> {
    let v: serde_json::Value =
        serde_json::from_str(json).map_err(|e| format!("ข้อความทะเบียนอ่านไม่ได้ {e}"))?;
    let obj = v.as_object().ok_or("ทะเบียนต้องเป็นรายการรหัสกับกล่อง")?;
    for (id, e) in obj {
        for k in ["page", "where", "w"] {
            if !e.get(k).is_some_and(serde_json::Value::is_string) {
                return Err(format!("กล่อง {id} ไม่มีช่อง {k}"));
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn tips_save(file: &str, json: &str) -> Result<(), String> {
    if !valid_name(file) {
        return Err(format!("ชื่อไฟล์ทะเบียน {file} ใช้ไม่ได้"));
    }
    check_json(json)?;
    let path = tips_dir().join(format!("{file}.json"));
    if !path.is_file() {
        return Err(format!("ไม่เจอไฟล์ทะเบียน {}", path.display()));
    }
    // เขียนไฟล์ชั่วคราวข้างกันก่อนแล้วสลับ ไฟล์จริงไม่เหลือครึ่งไฟล์ถ้าเขียนไม่จบ
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, json.as_bytes()).map_err(|e| format!("เขียนไฟล์ทะเบียนไม่ได้ {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("สลับไฟล์ทะเบียนไม่ได้ {e}"))?;
    Ok(())
}

/// ชื่อข้อเมนูคลิกขวา ต้องเป็นรายการรหัสกับข้อความที่ไม่ว่าง (BUGS ข้อ 491.4)
pub(crate) fn check_labels(json: &str) -> Result<(), String> {
    let v: serde_json::Value =
        serde_json::from_str(json).map_err(|e| format!("ข้อความชื่อข้ออ่านไม่ได้ {e}"))?;
    let obj = v.as_object().ok_or("ชื่อข้อต้องเป็นรายการรหัสกับชื่อ")?;
    if obj.is_empty() {
        return Err("ไม่มีชื่อข้อเลย".into());
    }
    for (k, x) in obj {
        if !x.as_str().is_some_and(|t| !t.trim().is_empty()) {
            return Err(format!("ชื่อข้อ {k} ว่างหรือไม่ใช่ข้อความ"));
        }
    }
    Ok(())
}

/// เขียนชื่อข้อเมนูคลิกขวาทั้งไฟล์กลับ src/lib/ctxLabels.json · หน้าตั้งค่าเมนูคลิกขวา แท็บชื่อข้อ
#[tauri::command]
pub fn ctx_labels_save(json: &str) -> Result<(), String> {
    check_labels(json)?;
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("src")
        .join("lib")
        .join("ctxLabels.json");
    if !path.is_file() {
        return Err(format!("ไม่เจอไฟล์ชื่อข้อ {}", path.display()));
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, json.as_bytes()).map_err(|e| format!("เขียนไฟล์ชื่อข้อไม่ได้ {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| format!("สลับไฟล์ชื่อข้อไม่ได้ {e}"))?;
    Ok(())
}

#[cfg(test)]
#[path = "tips_tests.rs"]
mod tests;
