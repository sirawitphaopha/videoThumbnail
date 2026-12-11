//! ที่เก็บข้อมูลหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
//! เก็บใน AppData/jav_meta.json แบบ atomic + .bak ไม่แตะไฟล์หนัง · อ่าน/เขียน .nfo มาตรฐาน Kodi/Jellyfin ด้วย quick-xml

pub mod nfo;
pub mod fetch;
pub mod fetch_html;
pub mod rename;
pub mod webview;

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::media::javcode::{parse_code, ParsedCode};

/// ข้อมูลนักแสดง (เก็บทั้งชื่อหลัก โรมันจิ ญี่ปุ่น และชื่อรอง)
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Actress {
    pub name: String,
    pub romaji: String,
    pub kanji: String,
    pub aliases: Vec<String>,
}

/// ข้อมูลหนังผู้ใหญ่ต่อเรื่อง ผูกกับ movie.id ของคลังหนัง
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct JavMeta {
    pub movie_id: String,
    pub code: String,
    pub title_orig: String,
    pub title_en: String,
    pub release_date: String,
    pub studio: String,
    pub label: String,
    pub series: String,
    pub director: String,
    pub actresses: Vec<Actress>,
    pub tags: Vec<String>,
    pub cover_url: String,
    /// "manual" | "nfo" | "r18dev" | "fanza" | "mgs" | "other"
    pub source: String,
    pub updated_at: String,
}

/// ที่เก็บข้อมูลใน AppData/jav_meta.json
pub struct JavMetaStore {
    path: PathBuf,
    items: Mutex<BTreeMap<String, JavMeta>>,
}

pub fn meta_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("jav_meta.json"))
        .map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลไม่ได้ {e}"))
}

fn read_map(path: &Path) -> Option<BTreeMap<String, JavMeta>> {
    let bytes = fs::read(path).ok()?;
    serde_json::from_slice::<BTreeMap<String, JavMeta>>(&bytes).ok()
}

impl JavMetaStore {
    pub fn load(path: PathBuf) -> Self {
        let bak = path.with_extension("json.bak");
        let map = read_map(&path)
            .or_else(|| read_map(&bak))
            .unwrap_or_default();
        Self { path, items: Mutex::new(map) }
    }

    pub fn list(&self) -> Vec<JavMeta> {
        self.items.lock_or_recover().values().cloned().collect()
    }

    pub fn get(&self, movie_id: &str) -> Option<JavMeta> {
        self.items.lock_or_recover().get(movie_id).cloned()
    }

    pub fn upsert(&self, mut meta: JavMeta) -> Result<JavMeta, String> {
        meta.movie_id = meta.movie_id.trim().to_string();
        if meta.movie_id.is_empty() {
            return Err("ไม่มีรหัสอ้างอิงเรื่อง (movieId)".into());
        }
        meta.code = meta.code.trim().to_ascii_uppercase();
        if meta.source.is_empty() {
            meta.source = "manual".into();
        }
        if meta.updated_at.trim().is_empty() {
            meta.updated_at = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis().to_string())
                .unwrap_or_default();
        }
        let mut g = self.items.lock_or_recover();
        g.insert(meta.movie_id.clone(), meta.clone());
        let bytes = serde_json::to_vec_pretty(&*g).map_err(|e| format!("แปลงข้อมูลไม่สำเร็จ {e}"))?;
        write_atomic(&self.path, &bytes, true).map_err(|e| format!("บันทึกข้อมูลหนังไม่สำเร็จ {e}"))?;
        Ok(meta)
    }

    pub fn remove(&self, movie_id: &str) -> Result<bool, String> {
        let mut g = self.items.lock_or_recover();
        let existed = g.remove(movie_id).is_some();
        if existed {
            let bytes = serde_json::to_vec_pretty(&*g).map_err(|e| format!("แปลงข้อมูลไม่สำเร็จ {e}"))?;
            write_atomic(&self.path, &bytes, true).map_err(|e| format!("บันทึกข้อมูลหนังไม่สำเร็จ {e}"))?;
        }
        Ok(existed)
    }
}

#[tauri::command]
pub fn jav_parse_code(filename: String) -> ParsedCode {
    parse_code(&filename)
}

#[tauri::command]
pub fn jav_meta_list(store: State<'_, Arc<JavMetaStore>>) -> Vec<JavMeta> {
    store.list()
}

#[tauri::command]
pub fn jav_meta_save(store: State<'_, Arc<JavMetaStore>>, meta: JavMeta) -> Result<JavMeta, String> {
    let saved = store.upsert(meta)?;
    actlog::note("บันทึกข้อมูลหนังผู้ใหญ่", &format!("{} ({})", saved.code, saved.source));
    Ok(saved)
}

#[tauri::command]
pub fn jav_meta_remove(store: State<'_, Arc<JavMetaStore>>, movie_id: String) -> Result<bool, String> {
    let ok = store.remove(&movie_id)?;
    if ok {
        actlog::note("ลบข้อมูลหนังผู้ใหญ่", &movie_id);
    }
    Ok(ok)
}

/// อ่านไฟล์ .nfo ข้างไฟล์หนัง (ออฟไลน์ 100%) แล้วบันทึกลงคลัง
#[tauri::command]
pub fn jav_nfo_import(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: String,
    movie_path: String,
) -> Result<Option<JavMeta>, String> {
    let nfo_path = nfo::nfo_path_for(Path::new(&movie_path));
    if !nfo_path.is_file() {
        return Ok(None);
    }
    let text = fs::read_to_string(&nfo_path)
        .map_err(|e| format!("อ่านไฟล์ {} ไม่ได้ {e}", nfo_path.display()))?;
    let mut meta = nfo::parse_nfo(&text, &movie_id)?;
    if meta.code.is_empty() {
        let p = parse_code(&movie_path);
        if !p.code.is_empty() {
            meta.code = p.code;
        }
    }
    let saved = store.upsert(meta)?;
    actlog::note("นำเข้า .nfo", &format!("{} ← {}", saved.code, nfo_path.display()));
    Ok(Some(saved))
}

/// ส่งออกข้อมูลของเรื่องเป็นไฟล์ .nfo ข้างไฟล์หนัง (เขียนผ่านไฟล์ชั่วคราวแล้วค่อยแทนที่)
#[tauri::command]
pub fn jav_nfo_export(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: String,
    movie_path: String,
) -> Result<String, String> {
    let meta = store
        .get(&movie_id)
        .ok_or_else(|| "ยังไม่มีข้อมูลของเรื่องนี้ในคลัง".to_string())?;
    let nfo_path = nfo::nfo_path_for(Path::new(&movie_path));
    let xml = nfo::render_nfo(&meta);
    let part = PathBuf::from(format!("{}.partial", nfo_path.display()));
    fs::write(&part, xml.as_bytes())
        .map_err(|e| format!("เขียนไฟล์ {} ไม่ได้ {e}", part.display()))?;
    crate::app::outfile::replace_often(&part, &nfo_path)?;
    actlog::note("ส่งออก .nfo", &format!("{} → {}", meta.code, nfo_path.display()));
    Ok(nfo_path.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;
