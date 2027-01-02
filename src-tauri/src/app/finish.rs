//! จบงานที่ทำไฟล์ใหม่ข้างไฟล์หนัง · ผลไม่สำเร็จที่หน้าจอแสดง ย้ายไฟล์ใหม่เข้าชื่อจริง จัดการไฟล์เดิม
//! 🔴 ไฟล์เดิมไม่ถูกลบจนกว่าไฟล์ใหม่ตรวจผ่าน · ไม่เขียนทับไฟล์ใด · ย้ายพลาดต้องบอกว่าไฟล์อยู่ไหน
//! แยกจาก outfile.rs ตอนแบ่งไฟล์ (BUGS ข้อ 840.5) · outfile.rs ส่งต่อชื่อเดิมให้ ผู้เรียกไม่ต้องแก้
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::app::lock::LockExt;
use crate::app::long_path::{named, same_place};
use crate::app::outfile::{drive_is_fixed, drive_letter};
use crate::app::reading;
use crate::app::trash::to_trash;

/// งานไม่สำเร็จเพราะเรื่องไหน หน้าจอเลือกแถบแจ้งกับปุ่มจากค่านี้ · เดิมเป็นข้อความลอย พิมพ์ผิดตัวเดียวไม่มีใครรู้ (BUGS ข้อ 1534)
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Trouble {
    Space,
    InUse,
    Exists,
    BadSource,
    Verify,
    Cancelled,
    Mp4,
    Tool,
    NoCover,
    /// ไฟล์หนังถูกแก้ระหว่างทำ
    Changed,
    Name,
    Missing,
    Settings,
    Score,
    Other,
}

impl Trouble {
    /// ชื่อเดียวกับที่หน้าจอได้ · คิวแปลงวิดีโอเก็บชื่อนี้ลงไฟล์ ปนกับเหตุของคิวเอง
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Space => "space",
            Self::InUse => "inuse",
            Self::Exists => "exists",
            Self::BadSource => "badsource",
            Self::Verify => "verify",
            Self::Cancelled => "cancelled",
            Self::Mp4 => "mp4",
            Self::Tool => "tool",
            Self::NoCover => "nocover",
            Self::Changed => "changed",
            Self::Name => "name",
            Self::Missing => "missing",
            Self::Settings => "settings",
            Self::Score => "score",
            Self::Other => "other",
        }
    }
}

/// ทำไฟล์ใหม่เสร็จแล้วให้จัดการไฟล์เดิมยังไง
#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Original {
    /// ย้ายไปโฟลเดอร์ไฟล์เดิม
    Keep,
    Trash,
}

/// ไฟล์เดิมไปอยู่ไหนแล้ว
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Fate {
    /// อยู่ที่เดิม
    None,
    Kept,
    Trash,
}

/// ชนิดไฟล์ใหม่ที่เลือก
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Output {
    Mkv,
    Mp4,
}

impl Output {
    /// จุดกับนามสกุล
    pub fn tail(self) -> &'static str {
        match self {
            Self::Mkv => ".mkv",
            Self::Mp4 => ".mp4",
        }
    }
}

/// ไฟล์ใหม่ชื่อชนกับไฟล์อื่นไหม · ชื่อเดียวกับไฟล์เดิมไม่นับ ไฟล์เดิมย้ายออกตอนจบ
pub fn name_taken(src: &Path, target: &Path) -> bool {
    !same_place(&src.to_string_lossy(), &target.to_string_lossy()) && target.exists()
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ApplyProblem {
    pub kind: Trouble,
    pub title: String,
    pub detail: Vec<String>,
}

pub fn fail(kind: Trouble, title: impl Into<String>, detail: Vec<String>) -> ApplyProblem {
    ApplyProblem {
        kind,
        title: title.into(),
        detail,
    }
}

pub fn cancelled(untouched: &str, partial: Option<&Path>) -> ApplyProblem {
    let mut d = vec![];
    if partial.is_some() {
        d.push("ไฟล์ใหม่ที่ทำค้างถูกลบแล้ว".to_string());
    }
    d.push(untouched.to_string());
    fail(Trouble::Cancelled, "หยุดแล้ว", d)
}

/// เหตุที่ไม่ส่งไฟล์เดิมลงถังขยะ บอกตามเหตุจริง · None ส่งลงถังได้
/// (AUDIT ข้อ 46 · เดิมที่อยู่ยาวเกิน 260 ตัวก็บอกว่าไดรฟ์นี้ไม่มีถังขยะ ทั้งที่ไดรฟ์มีถังขยะ)
pub(crate) fn trash_block(
    verified: bool,
    fixed_drive: impl FnOnce() -> bool,
    path_units: usize,
) -> Option<&'static str> {
    if !verified {
        Some("ไม่ได้ตรวจไฟล์ใหม่ จึงไม่ลบไฟล์เดิม ย้ายไปโฟลเดอร์ไฟล์เดิมแทน")
    } else if !fixed_drive() {
        Some("ไดรฟ์นี้ไม่มีถังขยะ ย้ายไฟล์เดิมไปโฟลเดอร์ไฟล์เดิมแทน")
    } else if path_units >= 260 {
        Some("ที่อยู่ไฟล์เดิมยาวเกินที่ถังขยะของ Windows รับได้ ย้ายไฟล์เดิมไปโฟลเดอร์ไฟล์เดิมแทน")
    } else {
        None
    }
}

/// ไฟล์ใหม่ที่ทำเสร็จ (.partial) เป็นชื่อจริง แล้วจัดการไฟล์เดิม · คืน (ไฟล์เดิมไปไหน, ที่ย้ายไป)
/// ย้ายไปโฟลเดอร์ไฟล์เดิม หรือลงถังขยะเฉพาะหลังตรวจผ่าน บนไดรฟ์ที่มีถังขยะ · ไฟล์เดิมถูกเปิดอยู่ ไม่ย้าย ไม่ลบ
/// ชื่อเดียวกัน (MKV เป็น MKV · MP4 เป็น MP4) ต้องย้ายไฟล์เดิมออกก่อน แล้วค่อยเปลี่ยน .partial เป็นชื่อจริง · เปลี่ยนไม่สำเร็จ ย้ายไฟล์เดิมกลับที่เดิม
/// ย้ายมาจาก poster.rs apply() ทั้งก้อนตอนทำหน้าเสียงและซับ (แผนเสียงและซับ ขั้น 1) ไม่ได้แก้พฤติกรรม
pub fn finish_output(
    app: &AppHandle,
    src: &Path,
    target: &Path,
    partial: &Path,
    (original_mode, verified): (Original, bool),
    untouched: &str,
    notes: &mut Vec<String>,
) -> Result<(Fate, Option<String>), ApplyProblem> {
    let keep_dir = originals_dir(app, src.parent().unwrap_or(Path::new("")));
    let done = place_output(
        &keep_dir,
        src,
        target,
        partial,
        (original_mode, verified),
        untouched,
        notes,
    )?;
    // ไฟล์เดิมออกจากที่เดิมแล้ว ไฟล์ใหม่คือเรื่องนั้นต่อ (BUGS ข้อ 1105)
    if done.0 != Fate::None {
        let text = |p: &Path| p.to_string_lossy().to_string();
        crate::app::moved::files_moved(app, &[(text(src), text(target))]);
    }
    Ok(done)
}

/// ขั้นจริงของ finish_output · keep_dir โฟลเดอร์ไฟล์เดิม ผู้เรียกถามจากค่าตั้งมาให้ เทสลองกับไฟล์จริงได้ (BUGS ข้อ 840.5)
pub(crate) fn place_output(
    keep_dir: &Path,
    src: &Path,
    target: &Path,
    partial: &Path,
    (original_mode, verified): (Original, bool),
    untouched: &str,
    notes: &mut Vec<String>,
) -> Result<(Fate, Option<String>), ApplyProblem> {
    use crate::cover::rename::move_no_replace;
    let dir = src.parent().map(Path::to_path_buf).unwrap_or_default();
    let same_name = same_place(&target.to_string_lossy(), &src.to_string_lossy());
    let mut original = Fate::None;
    let mut original_to = None;
    let finish_partial = || -> Result<(), ApplyProblem> {
        move_no_replace(partial, target).map_err(|p| {
            fail(
                Trouble::Other,
                "เปลี่ยนไฟล์ใหม่เป็นชื่อจริงไม่สำเร็จ",
                vec![p.title, format!("ไฟล์ใหม่อยู่ที่ {}", partial.display())],
            )
        })
    };
    if !same_name {
        finish_partial()?;
    }
    let block = if original_mode == Original::Trash {
        trash_block(
            verified,
            || drive_is_fixed(&dir),
            src.to_string_lossy().encode_utf16().count(),
        )
    } else {
        None
    };
    let trash = original_mode == Original::Trash && block.is_none();
    if let Some(b) = block {
        notes.push(b.into());
    }
    // ไฟล์เดิมถูกเปิดระหว่างทำ · ไม่ย้าย ไม่ลบ ทิ้งไว้ที่เดิม (เช็กซ้ำตรงจังหวะที่ย้ายจริง)
    let moved = if !reading::is_free(src) {
        Err(reading::by_us(src).map_or_else(
            || "ไฟล์เดิมถูกเปิดอยู่ในโปรแกรมอื่น".to_string(),
            |work| format!("โปรแกรมกำลังใช้ไฟล์เดิมอยู่เอง {work}"),
        ))
    } else if trash {
        to_trash(src).map(|_| {
            original = Fate::Trash;
        })
    } else {
        std::fs::create_dir_all(keep_dir)
            .map_err(|e| e.to_string())
            .and_then(|_| {
                let to = free_name(keep_dir, src);
                move_no_replace(src, &to).map_err(|p| p.title).map(|_| to)
            })
            .map(|to| {
                original = Fate::Kept;
                original_to = Some(to.to_string_lossy().to_string());
            })
    };
    if let Err(e) = moved {
        if same_name {
            // ชื่อเดียวกัน ย้ายไฟล์เดิมไม่ได้ ไฟล์ใหม่จึงยังเป็น .partial · ไฟล์เดิมอยู่ที่เดิมครบ
            return Err(fail(
                Trouble::Other,
                "ย้ายไฟล์เดิมไม่สำเร็จ",
                vec![
                    e,
                    format!("ไฟล์ใหม่ที่ตรวจผ่านแล้วอยู่ที่ {}", partial.display()),
                    untouched.to_string(),
                ],
            ));
        }
        notes.push(format!("ย้ายไฟล์เดิมไม่สำเร็จ {e}  ไฟล์เดิมยังอยู่ที่เดิม"));
    } else if same_name {
        // ย้ายไฟล์เดิมออกไปแล้ว ถ้าเปลี่ยน .partial เป็นชื่อจริงไม่สำเร็จ ย้ายไฟล์เดิมกลับที่เดิม ไม่ให้ที่เดิมว่าง (ผู้ช่วยตรวจโค้ดเจอ)
        if let Err(mut p) = finish_partial() {
            if let Some(to) = &original_to {
                if move_no_replace(Path::new(to), src).is_ok() {
                    p.detail.push("ไฟล์เดิมย้ายกลับที่เดิมแล้ว".into());
                }
                // ย้ายกลับไม่สำเร็จ บอกที่อยู่ไฟล์เดิมในโฟลเดอร์ไฟล์เดิม คนใช้ไม่ต้องไปหาเอง (BUGS ข้อ 194.1 จากรายงาน Copilot ข้อ 2)
                else {
                    p.detail
                        .push(format!("ย้ายไฟล์เดิมกลับที่เดิมไม่สำเร็จ ไฟล์เดิมอยู่ที่ {to}"));
                }
            } else if original == Fate::Trash {
                // ส่งลงถังขยะแล้วย้ายกลับเองไม่ได้ · บอกให้รู้ว่าไฟล์เดิมอยู่ไหน (ผู้ช่วยตรวจขั้น 10 ข้อ 23)
                p.detail.push("ไฟล์เดิมอยู่ในถังขยะของ Windows อย่าเพิ่งล้างถังขยะ  กู้คืนจากถังขยะ หรือเปลี่ยนชื่อไฟล์ .partial ที่ตรวจผ่านแล้วเป็นชื่อจริงเอง".into());
            }
            return Err(p);
        }
    }
    Ok((original, original_to))
}

/// โฟลเดอร์เก็บไฟล์เดิม · ตั้งไว้ในหน้าตั้งค่า (ต้องอยู่ไดรฟ์เดียวกัน ย้ายข้ามไดรฟ์ = คัดลอกแล้วลบ พังกลางทางได้) · ไม่ตั้ง = ไฟล์เดิม ข้างไฟล์หนัง
pub fn originals_dir(app: &AppHandle, dir: &Path) -> PathBuf {
    let set = app
        .state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .originals_folder
        .clone();
    if !set.trim().is_empty() && drive_letter(Path::new(&set)) == drive_letter(dir) {
        PathBuf::from(set)
    } else {
        dir.join("ไฟล์เดิม")
    }
}

/// ที่เก็บไฟล์เดิมที่ชื่อไม่ชนใคร · ชื่อซ้ำต่อท้าย (2) (3) ไม่เขียนทับ
pub fn free_name(dir: &Path, file: &Path) -> PathBuf {
    let stem = file
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let ext = file
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let mut to = named(dir, &stem, &ext);
    let mut n = 2;
    while to.exists() {
        to = named(dir, &stem, &format!(" ({n}){ext}"));
        n += 1;
    }
    to
}

#[cfg(test)]
#[path = "finish_tests.rs"]
mod tests;
