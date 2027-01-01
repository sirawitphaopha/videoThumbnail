//! ระบบแมนนวลของหน้า OCR (แผน OCR ขั้น 11 · BUGS ข้อ 143) จัดการฐานตัวอักษร ฐานใหม่ เปลี่ยนชื่อ แก้ตัวอักษรในฐาน ลบตัวอักษร
//! ฐานที่แก้บันทึกลงโฟลเดอร์ของผู้ใช้เสมอ ฐานที่แนบมากับโปรแกรมไม่ถูกเขียนทับ (แก้แล้วได้สำเนาในโฟลเดอร์ของผู้ใช้ชื่อเดียวกัน)
//!
//! ทำตาม ShowNOcrSettings ShowBinaryOcrSettings ของ OcrViewModel NOcrSettingsViewModel NOcrDbNewViewModel
//! NOcrDbEditViewModel BinaryOcrSettingsViewModel BinaryOcrDbEditViewModel (src/ui/Features/Ocr) ของ Subtitle Edit สัญญา MIT
//! Copyright (c) 2001-2026 Nikolaj Lynge Olsson and contributors · ประกาศสัญญาเต็มอยู่หัวไฟล์ vobsub.rs

use crate::ocr::ocrjob::{
    Dirs, check_name, db_paths, ensure_parent, forget_db, load_bin, load_nocr, png_url,
};
use serde::Serialize;

/// ชนิดฐานที่หน้าจอส่งมา
fn kind_ok(kind: &str) -> Result<(), String> {
    if matches!(kind, "nocr" | "binary" | "own") {
        Ok(())
    } else {
        Err(format!("ไม่รู้จักชนิดฐาน {kind}"))
    }
}

/// มีฐานชื่อนี้แล้วไหม ทั้งของผู้ใช้และที่แนบมา
fn exists(d: &Dirs, kind: &str, name: &str) -> bool {
    let (from, user) = db_paths(d, kind, name);
    from.is_file() || user.is_file()
}

/// สร้างฐานว่างในโฟลเดอร์ของผู้ใช้ · ชื่อซ้ำไม่สร้าง แบบ NewPressed ของ Subtitle Edit
pub fn db_new(d: &Dirs, kind: &str, name: &str) -> Result<(), String> {
    kind_ok(kind)?;
    let name = name.trim();
    check_name(name)?;
    if exists(d, kind, name) {
        return Err(format!("มีฐานชื่อ {name} อยู่แล้ว ตั้งชื่ออื่น"));
    }
    let (_, user) = db_paths(d, kind, name);
    ensure_parent(&user)?;
    if kind == "binary" {
        crate::ocr::binocr::BinDb::empty(&user).save()?;
    } else {
        crate::ocr::nocr::NOcrDb::empty(&user).save()?;
    }
    forget_db(kind, name);
    Ok(())
}

/// เปลี่ยนชื่อฐานของผู้ใช้ · ฐานที่แนบมาเปลี่ยนไม่ได้ ชื่อใหม่ซ้ำไม่เปลี่ยน แบบ RenamePressed
pub fn db_rename(d: &Dirs, kind: &str, from: &str, to: &str) -> Result<(), String> {
    kind_ok(kind)?;
    let to = to.trim();
    check_name(from)?;
    check_name(to)?;
    if from == to {
        return Ok(());
    }
    let (_, old) = db_paths(d, kind, from);
    if !old.is_file() {
        return Err(format!("ฐาน {from} เป็นฐานที่แนบมากับโปรแกรม เปลี่ยนชื่อไม่ได้"));
    }
    if exists(d, kind, to) {
        return Err(format!("มีฐานชื่อ {to} อยู่แล้ว ตั้งชื่ออื่น"));
    }
    let (_, new) = db_paths(d, kind, to);
    // ย้ายแบบไม่ทับ · std::fs::rename บน Windows ทับไฟล์ปลายทางที่มีอยู่ (ผู้ช่วยตรวจทาน R14)
    crate::cover::rename::move_no_replace(&old, &new)
        .map_err(|p| format!("เปลี่ยนชื่อฐานไม่ได้ {}", p.title))?;
    // ชื่อใหม่อาจเปิดค้างเป็นฐานว่างอยู่ในงาน OCR (BUGS ข้อ 1525)
    forget_db(kind, from);
    forget_db(kind, to);
    Ok(())
}

/// ตัวอักษรหนึ่งรูปแบบในฐาน · key คือลำดับในรายการรวม (ตัวเดี่ยวก่อน ตัวขยายจับตามหลัง แบบ OcrCharactersCombined)
/// fg bg เส้นเทียบของ nOCR ในพิกัดของตัวอักษร · png ภาพของ Binary OCR
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DbItem {
    pub key: usize,
    pub text: String,
    pub w: i32,
    pub h: i32,
    pub top: i32,
    pub italic: bool,
    pub expand: i32,
    pub fg: Vec<[i32; 4]>,
    pub bg: Vec<[i32; 4]>,
    pub png: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DbChars {
    pub name: String,
    pub total: usize,
    /// ฐานที่แนบมา ยังไม่มีสำเนาของผู้ใช้ (แก้แล้วจะได้สำเนาในโฟลเดอร์ของผู้ใช้)
    pub bundled: bool,
    /// มีไฟล์ของผู้ใช้แล้ว (เปลี่ยนชื่อและลบได้) · ฐานที่ยังไม่เคยสอนไม่มีไฟล์
    pub saved: bool,
    pub items: Vec<DbItem>,
}

fn lines(v: &[crate::ocr::nocr::NLine]) -> Vec<[i32; 4]> {
    v.iter()
        .map(|l| [l.start.x, l.start.y, l.end.x, l.end.y])
        .collect()
}

/// ภาพสองสีของ Binary OCR เป็น PNG หมึกขาวบนพื้นดำ · ตัวขยายจับวาดทุกชิ้นตามตำแหน่ง x y ของแต่ละชิ้น แบบ ToOldBitmap ของ Subtitle Edit
fn bbmp_png(b: &crate::ocr::binocr::BBmp) -> (String, i32, i32) {
    let all: Vec<&crate::ocr::binocr::BBmp> = std::iter::once(b).chain(&b.expanded).collect();
    let (x0, y0) = (
        all.iter().map(|p| p.x).min().unwrap_or(0),
        all.iter().map(|p| p.y).min().unwrap_or(0),
    );
    let x1 = all.iter().map(|p| p.x + p.w).max().unwrap_or(1);
    let y1 = all.iter().map(|p| p.y + p.h).max().unwrap_or(1);
    let (w, h) = ((x1 - x0).max(1), (y1 - y0).max(1));
    let mut img = image::RgbaImage::from_pixel(w as u32, h as u32, image::Rgba([0, 0, 0, 255]));
    for p in &all {
        for y in 0..p.h.max(0) {
            for x in 0..p.w.max(0) {
                if p.colors.get((y * p.w + x) as usize).is_some_and(|c| *c > 0) {
                    img.put_pixel(
                        (p.x - x0 + x) as u32,
                        (p.y - y0 + y) as u32,
                        image::Rgba([255, 255, 255, 255]),
                    );
                }
            }
        }
    }
    (png_url(&img), w, h)
}

/// ทุกรูปแบบในฐาน เรียงตามข้อความ · หน้าต่างแก้ฐานเลือกตัวอักษรแล้วเห็นทุกรูปแบบของตัวนั้น แบบ NOcrDbEditViewModel
pub fn db_chars(d: &Dirs, kind: &str, name: &str) -> Result<DbChars, String> {
    kind_ok(kind)?;
    let (from, user) = db_paths(d, kind, name);
    let saved = user.is_file();
    let bundled = !saved && from.is_file();
    let items: Vec<DbItem> = if kind == "binary" {
        let db = load_bin(d, name)?;
        db.images
            .iter()
            .chain(&db.expanded)
            .enumerate()
            .map(|(key, b)| {
                let (png, w, h) = bbmp_png(b);
                DbItem {
                    key,
                    text: b.text.clone().unwrap_or_default(),
                    w,
                    h,
                    top: b.y,
                    italic: b.italic,
                    expand: b.expand,
                    fg: vec![],
                    bg: vec![],
                    png: Some(png),
                }
            })
            .collect()
    } else {
        let db = load_nocr(d, kind, name)?;
        db.chars
            .iter()
            .chain(&db.expanded)
            .enumerate()
            .map(|(key, c)| DbItem {
                key,
                text: c.text.clone(),
                w: c.width,
                h: c.height,
                top: c.margin_top,
                italic: c.italic,
                expand: c.expand_count,
                fg: lines(&c.fg),
                bg: lines(&c.bg),
                png: None,
            })
            .collect()
    };
    Ok(DbChars {
        name: name.into(),
        total: items.len(),
        bundled,
        saved,
        items,
    })
}

/// แก้ข้อความกับตัวเอียงของรูปแบบที่ key · ข้อความว่างไม่บันทึก แบบ Update ของ NOcrDbEditViewModel
/// text_was ต้องตรงกับข้อความเดิม กันฐานเปลี่ยนไประหว่างเปิดหน้าต่าง
pub fn db_char_update(
    d: &Dirs,
    kind: &str,
    name: &str,
    key: usize,
    text_was: &str,
    text: &str,
    italic: bool,
) -> Result<(), String> {
    kind_ok(kind)?;
    if text.trim().is_empty() {
        return Err("ข้อความของตัวอักษรว่างไม่ได้".into());
    }
    if kind == "binary" {
        let mut db = load_bin(d, name)?;
        let n = db.images.len();
        let b = if key < n {
            db.images.get_mut(key)
        } else {
            db.expanded.get_mut(key - n)
        }
        .ok_or("หาตัวนี้ในฐานไม่เจอ เปิดหน้าต่างใหม่")?;
        if b.text.as_deref().unwrap_or("") != text_was {
            return Err("ฐานเปลี่ยนไประหว่างเปิดหน้าต่าง เปิดหน้าต่างใหม่".into());
        }
        b.text = Some(text.into());
        b.italic = italic;
        ensure_parent(&db.file)?;
        db.save()?;
    } else {
        let mut db = load_nocr(d, kind, name)?;
        let n = db.chars.len();
        let c = if key < n {
            db.chars.get_mut(key)
        } else {
            db.expanded.get_mut(key - n)
        }
        .ok_or("หาตัวนี้ในฐานไม่เจอ เปิดหน้าต่างใหม่")?;
        if c.text != text_was {
            return Err("ฐานเปลี่ยนไประหว่างเปิดหน้าต่าง เปิดหน้าต่างใหม่".into());
        }
        c.text = text.into();
        c.italic = italic;
        ensure_parent(&db.file)?;
        db.save()?;
    }
    forget_db(kind, name);
    Ok(())
}

/// ลบรูปแบบที่ key ออกจากฐาน แบบ Delete ของ NOcrDbEditViewModel
pub fn db_char_delete(
    d: &Dirs,
    kind: &str,
    name: &str,
    key: usize,
    text_was: &str,
) -> Result<(), String> {
    kind_ok(kind)?;
    if kind == "binary" {
        let mut db = load_bin(d, name)?;
        let n = db.images.len();
        let k = if key < n {
            db.images.get(key)
        } else {
            db.expanded.get(key - n)
        }
        .ok_or("หาตัวนี้ในฐานไม่เจอ เปิดหน้าต่างใหม่")?;
        if k.text.as_deref().unwrap_or("") != text_was {
            return Err("ฐานเปลี่ยนไประหว่างเปิดหน้าต่าง เปิดหน้าต่างใหม่".into());
        }
        db.remove(&k.key());
        ensure_parent(&db.file)?;
        db.save()?;
    } else {
        let mut db = load_nocr(d, kind, name)?;
        let n = db.chars.len();
        let c = if key < n {
            db.chars.get(key)
        } else {
            db.expanded.get(key - n)
        }
        .ok_or("หาตัวนี้ในฐานไม่เจอ เปิดหน้าต่างใหม่")?;
        if c.text != text_was {
            return Err("ฐานเปลี่ยนไประหว่างเปิดหน้าต่าง เปิดหน้าต่างใหม่".into());
        }
        if key < n {
            db.chars.remove(key);
        } else {
            db.expanded.remove(key - n);
        }
        db.clear_cache();
        ensure_parent(&db.file)?;
        db.save()?;
    }
    forget_db(kind, name);
    Ok(())
}

// ---------------------------------------------------------------- คำสั่งของหน้าจอ

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_db_new(app: tauri::AppHandle, kind: &str, name: &str) -> Result<(), String> {
    db_new(&Dirs::of(&app)?, kind, name)
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_db_rename(
    app: tauri::AppHandle,
    kind: &str,
    from: &str,
    to: &str,
) -> Result<(), String> {
    db_rename(&Dirs::of(&app)?, kind, from, to)
}

#[tauri::command]
pub async fn ocr_db_chars(
    app: tauri::AppHandle,
    kind: String,
    name: String,
) -> Result<DbChars, String> {
    let d = Dirs::of(&app)?;
    tauri::async_runtime::spawn_blocking(move || db_chars(&d, &kind, &name))
        .await
        .map_err(|e| e.to_string())?
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_db_char_update(
    app: tauri::AppHandle,
    kind: &str,
    name: &str,
    key: usize,
    was: &str,
    text: &str,
    italic: bool,
) -> Result<(), String> {
    db_char_update(&Dirs::of(&app)?, kind, name, key, was, text, italic)
}

// รันนอกเธรดหลักของหน้าต่าง · คำสั่งนี้รอล็อกของงานอ่านได้ระหว่างอ่านภาพ บนเธรดหลักหน้าต่างค้าง (ผู้ช่วยตรวจทาน R5)
#[tauri::command(async)]
pub fn ocr_db_char_delete(
    app: tauri::AppHandle,
    kind: &str,
    name: &str,
    key: usize,
    was: &str,
) -> Result<(), String> {
    db_char_delete(&Dirs::of(&app)?, kind, name, key, was)
}

#[tauri::command]
pub async fn ocr_train(app: tauri::AppHandle, req: TrainReq) -> Result<TrainDone, String> {
    use tauri::Emitter;
    let d = Dirs::of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        train(&d, &req, &|t| {
            let _ = app.emit("ocr-train-progress", t);
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn ocr_train_cancel() {
    STOP.store(true, std::sync::atomic::Ordering::SeqCst);
}

#[tauri::command]
pub async fn ocr_train_preview(
    app: tauri::AppHandle,
    font: String,
    size: f32,
    bold: bool,
    italic: bool,
    text: String,
) -> Result<String, String> {
    let d = Dirs::of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        train_preview(&d, &font, size, bold, italic, &text)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OptimizeDone {
    pub lines_before: usize,
    pub lines_after: usize,
    pub entries: usize,
    pub backup: String,
}

#[tauri::command]
pub async fn ocr_db_optimize(
    app: tauri::AppHandle,
    name: String,
    max_wrong: i32,
) -> Result<OptimizeDone, String> {
    use tauri::Emitter;
    let d = Dirs::of(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let (r, backup) = optimize(&d, &name, max_wrong, &|done, total| {
            if done % 50 == 0 || done == total {
                let _ = app.emit("ocr-optimize-progress", (done, total));
            }
        })?;
        Ok(OptimizeDone {
            lines_before: r.lines_before,
            lines_after: r.lines_after,
            entries: r.entries,
            backup,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "ocrmanual_tests.rs"]
mod tests;

/// ฝึกจากฟอนต์กับย่อฐาน (แยกไฟล์ BUGS ข้อ 977.2)
#[path = "ocrmanual_train.rs"]
mod train;
pub use train::*;
