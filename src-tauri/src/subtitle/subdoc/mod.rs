//! ตัวอ่านเขียนซับของหน้าแก้ซับ (แผนหน้าแก้ซับ ขั้น 1 · BUGS ข้อ 109)
//! อ่าน ASS SSA SRT VTT เป็นเอกสารที่แก้ได้ แล้วเขียนกลับ · เปิดแล้วบันทึกโดยไม่แก้ ได้ไฟล์เหมือนเดิมทุกไบต์
//!
//! หลักการ เก็บทุกบรรทัดของไฟล์พร้อมตัวจบบรรทัดเดิมของแต่ละบรรทัด (โครงไฟล์) · สไตล์กับบรรทัดซับแยกเป็นช่องให้แก้
//! แต่ละรายการจำข้อความเดิมไว้ ตอนเขียนถ้าค่าในช่องยังตรงกับข้อความเดิม เขียนข้อความเดิมกลับทุกตัวอักษร
//! ต่างจาก Aegisub ที่เขียนไฟล์ใหม่ทั้งไฟล์ (เปลี่ยนรหัสเป็น UTF-8 ตัดบรรทัดความเห็นในหัวไฟล์ เติมส่วนของตัวเอง)
//!
//! วิธีแยกช่องของบรรทัด ASS เวลา สไตล์ ตัวอ่าน SRT กับตัวแปลงแท็ก SRT กับ ASS ไปกลับ แปลจากซอร์ส Aegisub
//! (github.com/TypesettingTools/Aegisub commit f90e5d4) ไฟล์ src/ass_dialogue.cpp src/ass_style.cpp src/ass_parser.cpp
//! src/subtitle_format_srt.cpp libaegisub/ass/time.cpp ตามสัญญาอนุญาตของไฟล์เหล่านั้น
//!
//! Copyright (c) 2005-2006, Rodrigo Braz Monteiro
//! Copyright (c) 2012-2014, Thomas Goyne <plorkyeran@aegisub.org>
//! All rights reserved.
//!
//! Redistribution and use in source and binary forms, with or without
//! modification, are permitted provided that the following conditions are met:
//!
//!   * Redistributions of source code must retain the above copyright notice,
//!     this list of conditions and the following disclaimer.
//!   * Redistributions in binary form must reproduce the above copyright notice,
//!     this list of conditions and the following disclaimer in the documentation
//!     and/or other materials provided with the distribution.
//!   * Neither the name of the Aegisub Group nor the names of its contributors
//!     may be used to endorse or promote products derived from this software
//!     without specific prior written permission.
//!
//! THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
//! AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
//! IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
//! ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
//! LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
//! CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
//! SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
//! INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
//! CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
//! ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
//! POSSIBILITY OF SUCH DAMAGE.
//!
//! Permission to use, copy, modify, and distribute this software for any
//! purpose with or without fee is hereby granted, provided that the above
//! copyright notice and this permission notice appear in all copies.
//! (ไฟล์ ass_parser.cpp กับ time.cpp ของ Thomas Goyne ใช้สัญญาแบบ ISC ข้างบนนี้)

use crate::app::lock::LockExt;
use crate::subtitle::subs::{cp874, cp1252, guess_charset};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

// ---------------------------------------------------------------- อ่าน

fn detect_kind(text: &str, hint: &str) -> String {
    let head = text.trim_start_matches('\u{FEFF}').trim_start();
    if head.starts_with("WEBVTT") || hint == "vtt" {
        return "vtt".into();
    }
    let lower = text.to_ascii_lowercase();
    if lower.contains("[events]")
        || lower.contains("[script info]")
        || matches!(hint, "ass" | "ssa")
    {
        let v4 = lower.lines().find_map(|l| {
            l.trim()
                .strip_prefix("scripttype:")
                .map(|v| v.trim().to_string())
        });
        return if v4.as_deref() == Some("v4.00") || (hint == "ssa" && v4.is_none()) {
            "ssa".into()
        } else {
            "ass".into()
        };
    }
    "srt".into()
}

/// ไบต์ของไฟล์เป็นเอกสาร · charset ว่าง = เดาเอง
pub fn parse_doc(bytes: &[u8], hint: &str, charset: Option<&str>) -> SubDoc {
    let (text, enc) = match charset {
        Some(c) => decode_as(bytes, c),
        None => decode(bytes),
    };
    let exact = encode(&text, &enc).is_ok_and(|b| b == bytes);
    let kind = detect_kind(&text, hint);
    let lines = split_lines(&text);
    let eol = main_eol(&lines);
    let mut doc = SubDoc {
        kind: kind.clone(),
        enc,
        eol,
        exact,
        bad: 0,
        renumber: true,
        skeleton: vec![],
        style_format: vec![],
        event_format: vec![],
        styles: vec![],
        events: vec![],
        source: None,
        note: String::new(),
    };
    if kind == "ass" || kind == "ssa" {
        let (sk, sf, ef, st, ev, bad) = parse_ass(lines, &kind);
        doc.skeleton = sk;
        doc.style_format = sf;
        doc.event_format = ef;
        doc.styles = st;
        doc.events = ev;
        doc.bad = bad;
    } else {
        let (sk, ev, bad) = parse_timed(&lines, &kind);
        doc.renumber = kind != "srt" || numbers_in_order(&ev);
        doc.skeleton = sk;
        doc.events = ev;
        doc.bad = bad;
    }
    doc
}

// ---------------------------------------------------------------- คำสั่ง

fn work_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("tmp");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

/// เปิดซับเป็นเอกสาร · ไฟล์ซับ หรือแทร็กในหนัง (tid ของ mkvmerge ff ของ ffprobe) · charset ว่าง = เดาเอง
/// ขนาดกับเวลาแก้ของไฟล์ (หน้าแก้ซับเทียบหนังก่อนใส่ซับกลับเข้าหนัง · R3) · หาไฟล์ไม่เจอ = (0, 0)
#[tauri::command]
pub fn subdoc_stamp(path: &str) -> (u64, u64) {
    stamp(Path::new(&path))
}

#[tauri::command]
pub async fn subdoc_open(
    app: AppHandle,
    path: String,
    in_movie: bool,
    tid: u64,
    ff: u64,
    charset: Option<String>,
) -> Result<SubDoc, String> {
    let tools = crate::app::tools::tools_dir(&app)?;
    let work = work_dir(&app)?;
    let on = crate::subtitle::subs::progress_to(&app, &path, ff);
    tauri::async_runtime::spawn_blocking(move || {
        let p = PathBuf::from(&path);
        if !p.exists() {
            return Err("หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่".into());
        }
        // จดขนาดกับเวลาแก้ก่อนอ่าน ไฟล์ถูกเขียนระหว่างอ่าน ค่าที่จดเป็นของเก่า เช็กตอนบันทึกจึงเตือน (ผู้ช่วยตรวจทาน R14)
        // ซับในหนังจดของไฟล์หนังไว้ด้วย ก่อนใส่กลับเข้าหนังเทียบว่าหนังยังเป็นไฟล์เดิม ไม่ถูกรวมไฟล์ใหม่ระหว่างแก้ แทร็กเลขเดิมจึงยังเป็นแทร็กเดิม (R3)
        let (size, mtime) = stamp(&p);
        let (bytes, hint) =
            crate::subtitle::subs::bytes_with(&tools, &work, &p, in_movie, tid, ff, &on)?;
        let mut doc = parse_doc(&bytes, &hint, charset.as_deref());
        doc.note = (!in_movie)
            .then(|| std::fs::read(&p).ok())
            .flatten()
            .and_then(|raw| crate::subtitle::subs::note_for(&tools, &p, &raw))
            .unwrap_or_default();
        // .smi .ttml .sbv เป็นไฟล์ซับเหมือนกัน แค่ต้องบันทึกเป็นไฟล์ใหม่ (save กันทับไว้แล้ว)
        // เดิมติดธงว่าอยู่ในหนัง กดบันทึกแล้วได้หน้าต่างใส่กลับเข้าหนัง (BUGS ข้อ 1534)
        doc.source = Some(Source {
            path,
            in_movie,
            size,
            mtime,
            tid: in_movie.then_some(tid),
        });
        Ok(doc)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn subdoc_save(
    doc: SubDoc,
    target: String,
    mode: String,
    force: Option<bool>,
) -> Result<Saved, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // บันทึกทีละงาน กดบันทึกสองครั้งเร็ว ๆ หรือตัวกันปิดเรียกพร้อมคนกด สองงานผ่านเช็กพร้อมกันแล้วงานหนึ่งส่งไฟล์ที่อีกงานเพิ่งเขียนลงถังขยะได้ (ผู้ช่วยตรวจทาน R14)
        let _one = SAVE_LOCK
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        save(&doc, Path::new(&target), &mode, force.unwrap_or(false))
    })
    .await
    .map_err(|e| e.to_string())?
}
static SAVE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Converted {
    pub doc: SubDoc,
    pub lost: Vec<Lost>,
}

// คำสั่งข้างล่างเป็น command(async) ทำนอกเธรดหน้าจอ · เอกสารทั้งก้อนมากับคำสั่ง แปลงและเขียนไฟล์ระหว่างพิมพ์ หน้าต่างต้องไม่สะดุด (BUGS ข้อ 1534)

/// เปลี่ยนชนิดในหน่วยความจำ (ยังไม่เขียนไฟล์) · to = srt หรือ ass · play_res ขนาดภาพของหนังสำหรับหัวไฟล์ ASS
#[tauri::command(async)]
pub fn subdoc_convert(
    doc: SubDoc,
    to: &str,
    play_res: Option<(u32, u32)>,
) -> Result<Converted, String> {
    match to {
        "srt" => {
            let (d, lost) = to_srt(&doc);
            Ok(Converted { doc: d, lost })
        }
        "ass" => {
            let (d, lost) = to_ass_lost(&doc, play_res.unwrap_or((1920, 1080)));
            Ok(Converted { doc: d, lost })
        }
        _ => Err("ชนิดนี้ยังเปลี่ยนไม่ได้".into()),
    }
}

/// ชื่อไฟล์ที่ยังไม่มีในโฟลเดอร์ ต่อท้าย (2) (3) แบบไฟล์เดิมในโปรแกรม
#[tauri::command(async)]
pub fn subdoc_free_name(path: &str) -> String {
    let p = PathBuf::from(&path);
    let dir = p.parent().map(Path::to_path_buf).unwrap_or_default();
    crate::app::outfile::free_name(&dir, Path::new(p.file_name().unwrap_or_default()))
        .display()
        .to_string()
}

/// ข้อความทั้งไฟล์ตามที่จะบันทึก (แบบ notepad กับตัวตรวจ)
#[tauri::command(async)]
pub fn subdoc_render(doc: SubDoc) -> String {
    render(&doc)
}

/// ซับที่แก้เป็นไฟล์ชั่วคราวในโฟลเดอร์ tmp ของโปรแกรม ใช้ใส่กลับเข้าหนัง (แผนหน้าแก้ซับ ขั้น 9)
/// ชื่อขึ้นต้น sub- โปรแกรมกวาดทิ้งเองตอนเปิดครั้งหน้า (lib.rs) · เขียนด้วยรหัสอักษรเดิมของเอกสาร เก็บไม่ได้ใช้ UTF-8 (to_bytes)
#[tauri::command(async)]
pub fn subdoc_temp(app: AppHandle, doc: SubDoc) -> Result<String, String> {
    let dir = work_dir(&app)?;
    let ext = match doc.kind.as_str() {
        "ass" => "ass",
        "ssa" => "ssa",
        "vtt" => "vtt",
        _ => "srt",
    };
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let path = dir.join(format!("sub-remux-{stamp}.{ext}"));
    let (bytes, _, _) = to_bytes(&doc);
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

/// ข้อความทั้งไฟล์ที่พิมพ์ในแบบ notepad เป็นเอกสาร · ใช้รหัสอักษร ตัวจบบรรทัด และที่มาเดิม
#[tauri::command(async)]
pub fn subdoc_parse_text(text: &str, kind: &str, enc: Enc, source: Option<Source>) -> SubDoc {
    let lines = split_lines(text);
    let eol = main_eol(&lines);
    let mut doc = SubDoc {
        kind: kind.to_string(),
        enc,
        eol,
        exact: true,
        bad: 0,
        renumber: true,
        skeleton: vec![],
        style_format: vec![],
        event_format: vec![],
        styles: vec![],
        events: vec![],
        source,
        note: String::new(),
    };
    if kind == "ass" || kind == "ssa" {
        let (sk, sf, ef, st, ev, bad) = parse_ass(lines, kind);
        doc.skeleton = sk;
        doc.style_format = sf;
        doc.event_format = ef;
        doc.styles = st;
        doc.events = ev;
        doc.bad = bad;
    } else {
        let (sk, ev, bad) = parse_timed(&lines, kind);
        doc.renumber = kind != "srt" || numbers_in_order(&ev);
        doc.skeleton = sk;
        doc.events = ev;
        doc.bad = bad;
    }
    doc
}

// ---------------------------------------------------------------- บันทึกอัตโนมัติ กันปิด (แผนหน้าแก้ซับ ขั้น 2)

/// ชื่อซับที่แก้แล้วยังไม่บันทึก · ตัวกันปิด (jobs::guard_close) ถามก่อนปิดโปรแกรม · หน้าจอบอกทุกครั้งที่สถานะเปลี่ยน
pub static DIRTY: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

#[tauri::command]
pub fn subdoc_set_dirty(name: Option<String>) {
    *DIRTY.lock_or_recover() = name;
}

fn autosave_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("autosave");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

// ฉบับบันทึกอัตโนมัติ (เขียน ตัดฉบับเก่า เปิดคืน) อยู่ autosave.rs · คำสั่งของหน้าจออยู่ที่นี่
#[tauri::command(async)]
pub fn subdoc_autosave(
    app: AppHandle,
    doc: SubDoc,
    name: &str,
    keep: Option<usize>,
) -> Result<AutoItem, String> {
    // จำนวนฉบับที่เก็บต่อไฟล์ตามค่าตั้ง (BUGS ข้อ 242.2) · หน้าจอเก่าไม่ส่งมาใช้ค่าเดิม
    if let Some(k) = keep {
        autosave::set_keep(k);
    }
    // ทีละฉบับ สองฉบับในวินาทีเดียวกันไม่ได้ชื่อเดียวกัน
    static ONE: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _one = ONE.lock_or_recover();
    autosave_to(&autosave_dir(&app)?, &doc, name)
}

#[tauri::command(async)]
pub fn subdoc_autosaves(app: AppHandle) -> Result<Vec<AutoItem>, String> {
    Ok(list_autosaves(&autosave_dir(&app)?))
}

#[tauri::command(async)]
pub fn subdoc_open_autosave(app: AppHandle, path: &str) -> Result<SubDoc, String> {
    open_autosave(&autosave_dir(&app)?, Path::new(&path))
}

// ---------------------------------------------------------------- เทส

mod autosave;
// ซับเปล่าของปุ่มเปิดหน้าแก้ซับ (BUGS ข้อ 251)
pub mod newdoc;
pub use autosave::*;

mod convert;
mod vtt_tags;
pub use convert::*;

mod writer;
pub use writer::*;

mod formats;
pub(crate) use formats::*;

mod model;
pub use model::*;

#[cfg(test)]
#[path = "audit_tests.rs"]
mod audit_tests;
#[cfg(test)]
mod tests;

/// รหัสอักษร (แยกไฟล์ BUGS ข้อ 977.6)
mod enc;
pub use enc::*;
/// บันทึกไฟล์ (แยกไฟล์ BUGS ข้อ 977.6)
mod file;
pub use file::*;
