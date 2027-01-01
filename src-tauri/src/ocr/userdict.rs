//! คำที่ผู้ใช้เพิ่มลงพจนานุกรมของตัวแก้คำ OCR ดู แก้ ลบได้จากหน้าตั้งค่า (BUGS ข้อ 242.2 ค่าตั้งซับไตเติลข้อ 9)
//! ไฟล์อยู่โฟลเดอร์ของผู้ใช้ dict · <ภาษา>_user.xml เก็บ <word> · <ภาษา>_names_user.xml เก็บ <name> (รูปแบบเดียวกับ Subtitle Edit ocrfix_words.rs)
//! แก้ได้เฉพาะไฟล์ชื่อลงท้าย _user.xml ในโฟลเดอร์นี้ · เขียนผ่านไฟล์ชั่วคราวแล้วแทนที่ แบบตัวแก้คำ

use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::ocr::ocrfix_words::{xml_escape, xml_tags};

#[derive(Serialize, Debug, PartialEq)]
pub struct UserDictFile {
    /// ชื่อไฟล์ เช่น th_TH_user.xml
    pub file: String,
    /// words หรือ names
    pub kind: String,
    /// ภาษาจากชื่อไฟล์ เช่น th_TH th en_US
    pub lang: String,
    pub entries: Vec<String>,
}

fn tag_of(file: &str) -> &'static str {
    if file.ends_with("_names_user.xml") {
        "name"
    } else {
        "word"
    }
}

/// ชื่อไฟล์ที่แก้ได้ · ลงท้าย _user.xml ไม่มีตัวคั่นโฟลเดอร์
pub fn valid_file(file: &str) -> bool {
    file.ends_with("_user.xml")
        && file.len() > 9
        && !file.contains(['/', '\\', ':'])
        && !file.contains("..")
}

/// อ่านทุกไฟล์ของผู้ใช้ในโฟลเดอร์ เรียงตามชื่อไฟล์ คำเรียงตามตัวอักษร
pub fn list_in(dir: &Path) -> Vec<UserDictFile> {
    let mut out: Vec<UserDictFile> = std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| {
            let file = e.file_name().to_string_lossy().to_string();
            if !valid_file(&file) {
                return None;
            }
            let doc = std::fs::read_to_string(e.path())
                .ok()?
                .trim_start_matches('\u{feff}')
                .to_string();
            let tag = tag_of(&file);
            let mut entries = xml_tags(&doc, tag);
            entries.sort();
            entries.dedup();
            let lang = file
                .trim_end_matches("_user.xml")
                .trim_end_matches("_names")
                .to_string();
            Some(UserDictFile {
                kind: if tag == "name" {
                    "names".into()
                } else {
                    "words".into()
                },
                lang,
                file,
                entries,
            })
        })
        .collect();
    out.sort_by(|a, b| a.file.cmp(&b.file));
    out
}

/// คำและชื่อในไฟล์ภาษาไทยของผู้ใช้ (ชื่อไฟล์ขึ้นต้น th) ยาวก่อนสั้น ให้ตัดคำยาวออกจากข้อความก่อน
pub fn thai_entries(dir: &Path) -> Vec<String> {
    let mut out: Vec<String> = list_in(dir)
        .into_iter()
        .filter(|f| f.lang.starts_with("th"))
        .flat_map(|f| f.entries)
        .collect();
    out.sort_by_key(|w| std::cmp::Reverse(w.chars().count()));
    out.dedup();
    out
}

fn write(file: &Path, doc: &str) -> Result<(), String> {
    if let Some(d) = file.parent() {
        std::fs::create_dir_all(d).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    let part = PathBuf::from(format!("{}.partial", file.display()));
    std::fs::write(&part, doc).map_err(|e| format!("เขียนไฟล์ {} ไม่ได้ {e}", file.display()))?;
    crate::app::outfile::replace_often(&part, file)
}

/// ลบคำออกจากไฟล์ · คืนว่าเจอและลบไหม
pub fn remove_in(dir: &Path, file: &str, entry: &str) -> Result<bool, String> {
    if !valid_file(file) {
        return Err("ชื่อไฟล์พจนานุกรมไม่ถูกต้อง".into());
    }
    let p = dir.join(file);
    let doc = std::fs::read_to_string(&p).map_err(|e| format!("อ่านไฟล์ไม่ได้ {e}"))?;
    let tag = tag_of(file);
    let mut out = doc.clone();
    for form in entry_forms(entry) {
        out = out.replace(&format!("<{tag}>{form}</{tag}>"), "");
    }
    if out == doc {
        return Ok(false);
    }
    write(&p, &out)?;
    Ok(true)
}

/// รูปที่คำหนึ่งคำอาจถูกเขียนไว้ในไฟล์ · แบบปัจจุบัน (quick-xml แปลง ' กับ " ด้วย) และแบบก่อนรุ่น 0.12.2 กับของ Subtitle Edit ที่แปลงแค่ & < >
/// เดิมเทียบแบบเดียว คำเก่าอย่าง don't ลบไม่ได้ กดแก้คำแล้วได้คำซ้อนสองคำ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 3)
pub(crate) fn entry_forms(entry: &str) -> Vec<String> {
    let now = xml_escape(entry);
    let old = entry
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    if now == old {
        vec![now]
    } else {
        vec![now, old]
    }
}

/// อ่านไฟล์ของผู้ใช้ก่อนเพิ่มคำ · ไฟล์ยังไม่มีได้เอกสารเปล่า · อ่านไม่ได้ด้วยเหตุอื่น (ไฟล์ถูกโปรแกรมอื่นจับ ไม่ใช่ UTF-8) หยุดและบอก
/// เดิมอ่านไม่ได้ทุกแบบถือว่าไฟล์ว่าง แล้วเขียนทับเหลือคำเดียว คำที่สะสมไว้หาย (AUDIT-2026-12-12 ข้อ 27 · BUGS ข้อ 438.3)
pub(crate) fn read_or_new(p: &Path, blank: &str) -> Result<String, String> {
    match std::fs::read_to_string(p) {
        // ไฟล์ว่างจากไฟดับตอนเขียน ไม่มีคำเดิมให้เสีย เริ่มเป็นไฟล์ใหม่ (BUGS ข้อ 1526)
        Ok(s) if s.trim_start_matches('\u{feff}').trim().is_empty() => Ok(blank.to_string()),
        Ok(s) => Ok(s),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(blank.to_string()),
        Err(e) => Err(format!(
            "อ่านไฟล์ {} ไม่ได้ จึงยังไม่เพิ่มคำ เพื่อไม่ให้คำเดิมในไฟล์หาย ปิดโปรแกรมที่เปิดไฟล์นี้อยู่แล้วลองใหม่ ({e})",
            p.file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        )),
    }
}

/// แทรก item ก่อนแท็กปิดของ root · เขียนแบบปิดในตัว <names/> ก็กางให้ · ไม่มีที่แทรกต้องบอก ไม่เขียนไฟล์เดิมกลับแล้วตอบว่าจำแล้ว (BUGS ข้อ 1526)
pub(crate) fn insert_in(doc: &mut String, root: &str, item: &str) -> Result<(), String> {
    let (open, close) = (format!("<{root}>"), format!("</{root}>"));
    for short in [format!("<{root}/>"), format!("<{root} />")] {
        if let Some(at) = doc.find(&short) {
            doc.replace_range(at..at + short.len(), &format!("{open}{close}"));
        }
    }
    let at = doc.rfind(&close).ok_or_else(|| {
        format!("ไฟล์คำของผู้ใช้ผิดรูปแบบ หา {close} ไม่เจอ จึงยังไม่เพิ่มคำ แก้หรือลบไฟล์นี้แล้วลองใหม่")
    })?;
    doc.insert_str(at, item);
    Ok(())
}

/// เพิ่มคำลงไฟล์ (สร้างไฟล์ใหม่ถ้ายังไม่มี) · มีอยู่แล้วไม่เพิ่มซ้ำ
pub fn add_in(dir: &Path, file: &str, entry: &str) -> Result<(), String> {
    if !valid_file(file) {
        return Err("ชื่อไฟล์พจนานุกรมไม่ถูกต้อง".into());
    }
    let entry = entry.trim();
    if entry.is_empty() {
        return Err("คำว่างเพิ่มไม่ได้".into());
    }
    let p = dir.join(file);
    let tag = tag_of(file);
    let root = if tag == "name" { "names" } else { "words" };
    let mut doc = read_or_new(
        &p,
        if tag == "name" {
            "<names><blacklist></blacklist></names>"
        } else {
            "<words></words>"
        },
    )?;
    if xml_tags(&doc, tag).iter().any(|x| x == entry) {
        return Ok(());
    }
    insert_in(
        &mut doc,
        root,
        &format!("<{tag}>{}</{tag}>", xml_escape(entry)),
    )?;
    write(&p, &doc)
}

fn dir_of(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(crate::ocr::ocrjob::Dirs::of(app)?.user.join("dict"))
}

#[tauri::command]
pub fn user_dict_list(app: tauri::AppHandle) -> Result<Vec<UserDictFile>, String> {
    Ok(list_in(&dir_of(&app)?))
}

#[tauri::command]
pub fn user_dict_remove(app: tauri::AppHandle, file: &str, entry: &str) -> Result<bool, String> {
    let r = remove_in(&dir_of(&app)?, file, entry)?;
    // งาน OCR ที่เปิดอยู่โหลดพจนานุกรมใหม่ (AUDIT-2026-12-12 ข้อ 26)
    crate::ocr::ocrjob::forget_fix();
    Ok(r)
}

/// แก้คำ = ลบคำเดิมแล้วเพิ่มคำใหม่ · from ว่างคือเพิ่มอย่างเดียว
#[tauri::command]
pub fn user_dict_set(
    app: tauri::AppHandle,
    file: &str,
    from: &str,
    to: &str,
) -> Result<(), String> {
    let d = dir_of(&app)?;
    if !from.is_empty() {
        remove_in(&d, file, from)?;
    }
    let r = add_in(&d, file, to);
    crate::ocr::ocrjob::forget_fix();
    r
}

#[cfg(test)]
#[path = "userdict_tests.rs"]
mod tests;
