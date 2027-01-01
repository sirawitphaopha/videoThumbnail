//! รูปปกที่พี่กันโหลดไว้เองในโฟลเดอร์ (BUGS ข้อ 411 พี่กันเคาะ "ด้วย")
//!
//! อ่านชื่อไฟล์รูปในโฟลเดอร์ที่ตั้งไว้ (ค่าตั้ง jav_cover_folders เช่นโฟลเดอร์ดาวน์โหลด) ด้วยตัวแกะรหัสเดิม
//! ชื่อแบบ FANZA อย่าง 13dsvr02036pl.jpg ก็แกะได้ · รหัสตรงกับปกที่ดึงมาเรื่องไหน ขึ้นเป็นตัวเลือก รูปที่โหลดไว้ ในการ์ดเรื่องนั้น
//! อ่านแค่ชื่อไฟล์ ลึกหนึ่งชั้น ไม่เปิดรูปทุกไฟล์ · เทียบลายนิ้วมือภาพเฉพาะรูปที่รหัสตรง

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::covers::{CoverRec, chosen_path, read_all};
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::{Compare, compare, open};
use crate::media::javcode::parse_code;

const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalCover {
    pub path: String,
    /// เทียบกับปกที่ระบบเลือกใช้อยู่ · ว่างถ้าเปิดรูปไม่ได้
    pub vs_chosen: Option<Compare>,
}

fn images_in(dir: &Path, depth: u8, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        // ชนิดไฟล์จากรายการ ไม่ตามทางลัด ไม่ถามดิสก์ซ้ำ (Gemini ชี้ BUGS ข้อ 562)
        let Ok(ft) = e.file_type() else { continue };
        let p = e.path();
        if ft.is_dir() {
            if depth > 0 {
                images_in(&p, depth - 1, out);
            }
        } else if ft.is_file()
            && p.extension()
                .and_then(|x| x.to_str())
                .is_some_and(|x| IMAGE_EXTS.iter().any(|i| i.eq_ignore_ascii_case(x)))
        {
            out.push(p);
        }
    }
}

/// รูปในทุกโฟลเดอร์ ลึกหนึ่งชั้น เรียงแล้ว ไม่ซ้ำ (ตั้งโฟลเดอร์แม่กับลูกคู่กันก็ไม่นับสองรอบ · ตัวพิมพ์ไม่ต่างกันบน Windows · Gemini ชี้ BUGS ข้อ 562)
pub(crate) fn collect_images(folders: &[String]) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for f in folders.iter().map(|f| f.trim()).filter(|f| !f.is_empty()) {
        images_in(Path::new(f), 1, &mut files);
    }
    let mut seen = HashSet::new();
    files.retain(|p| seen.insert(p.to_string_lossy().to_lowercase().replace('/', "\\")));
    files.sort();
    files
}

/// รูปของแต่ละรหัส เฉพาะเรื่องที่มีปกในทะเบียน
fn by_code(
    files: Vec<PathBuf>,
    recs: &BTreeMap<String, CoverRec>,
) -> BTreeMap<String, Vec<String>> {
    let mut out: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for p in files {
        let Some(name) = p.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let code = parse_code(name).code;
        let Some(rec) = recs.get(&code) else { continue };
        let path = p.to_string_lossy().to_string();
        // รูปที่ระบบโหลดเองอยู่ในโฟลเดอร์ของโปรแกรม ไม่นับซ้ำ
        let ours = rec.digital.as_ref() == Some(&path)
            || rec.dvd.as_ref() == Some(&path)
            || rec.cands.iter().any(|c| c.path == path);
        if !ours {
            out.entry(code).or_default().push(path);
        }
    }
    out
}

/// เทียบรูปของแต่ละรหัสกับปกที่เลือก · ทำทีละรหัส เปิดปกที่เลือกครั้งเดียว จบรหัสแล้วทิ้ง
/// เดิมเก็บรูปเต็มของทุกรหัสไว้จนจบ 500 รหัสใช้แรมราว 5 GB (BUGS ข้อ 1526)
fn judge_all<T>(
    groups: BTreeMap<String, Vec<String>>,
    chosen: &dyn Fn(&str) -> Option<String>,
    open: &dyn Fn(&str) -> Option<T>,
    compare: &dyn Fn(&T, &T) -> Compare,
) -> BTreeMap<String, Vec<LocalCover>> {
    let judge = |(code, paths): (String, Vec<String>)| {
        let front = chosen(&code).and_then(|c| open(&c));
        let list = paths.into_iter().map(|path| LocalCover {
            vs_chosen: front.as_ref().and_then(|f| Some(compare(f, &open(&path)?))),
            path,
        });
        let list = list.collect();
        (code, list)
    };
    groups.into_iter().map(judge).collect()
}

/// รหัสเรื่องไปหารูปที่โหลดไว้ เฉพาะเรื่องที่มีปกในหน้าตรวจทาน
#[tauri::command]
pub async fn jav_local_covers(app: AppHandle) -> Result<BTreeMap<String, Vec<LocalCover>>, String> {
    let folders = app
        .state::<SettingsStore>()
        .current
        .lock_or_recover()
        .jav_cover_folders
        .clone();
    // ไม่ได้ตั้งโฟลเดอร์ ไม่อ่านทะเบียนปก · อ่านทะเบียนในเธรดงาน (Gemini ชี้ BUGS ข้อ 562)
    if folders.iter().all(|f| f.trim().is_empty()) {
        return Ok(BTreeMap::new());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let recs = read_all(&app);
        if recs.is_empty() {
            return Ok(BTreeMap::new());
        }
        let groups = by_code(collect_images(&folders), &recs);
        // เทียบกับปกที่เลือกอยู่จริง รวมปกจากเว็บอื่น cand:<id> (เดิมไม่ใช่ดีวีดีก็เทียบกับปกดาวน์โหลดเสมอ · Gemini ชี้ BUGS ข้อ 562)
        let chosen = |code: &str| recs.get(code).and_then(chosen_path);
        Ok::<_, String>(judge_all(groups, &chosen, &|p| open(p).ok(), &compare))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "localcovers_tests.rs"]
mod tests;
