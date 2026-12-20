//! ที่เก็บข้อมูลหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
//! เก็บใน AppData/jav_meta.json แบบ atomic + .bak ไม่แตะไฟล์หนัง · อ่าน/เขียน .nfo มาตรฐาน Kodi/Jellyfin ด้วย quick-xml

pub mod actors;
pub mod actress_photos;
pub mod actress_profile;
pub mod actress_profile_bulk;
pub mod actress_profile_cmd;
pub mod actress_rename;
pub mod autocrop;
pub mod browser;
pub mod browser_block;
pub mod covers;
pub mod covers_cands;
pub mod covers_img;
pub mod covers_keep;
pub mod covers_learn;
mod covers_link;
pub mod covers_over;
mod covers_prepare;
pub mod covers_spine;
pub mod covers_url;
pub mod face;
pub mod fetch;
pub mod fetch_avwiki;
pub mod fetch_cache;
pub mod fetch_extra;
pub mod fetch_files;
pub mod fetch_hires;
pub mod fetch_html;
pub mod fetch_jav321;
pub mod fetch_javbus;
pub mod fetch_javlibrary;
pub mod fetch_json;
pub mod fetch_more;
pub mod fetch_net;
pub mod fetch_sites;
mod fetch_sources;
pub mod fetch_uncensored;
pub mod fields;
pub mod jacket;
mod jacket_memo;
pub mod jsonfile;
pub mod latest;
pub mod localcovers;
pub mod merge;
pub mod names;
pub mod names_order;
pub mod names_seed;
mod names_split;
pub mod nfo;
pub mod pace;
pub mod prefix;
pub mod rename;
pub mod rename_history;
pub mod site_health;
pub mod tags;
pub mod uncensor;
pub mod webcookie;
pub mod webview;
pub mod webview_js;

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;
use crate::media::javcode::parse_code;

/// ข้อมูลนักแสดง (เก็บทั้งชื่อหลัก โรมันจิ ญี่ปุ่น และชื่อรอง)
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Actress {
    pub name: String,
    pub romaji: String,
    pub kanji: String,
    pub aliases: Vec<String>,
    /// ชื่ออักษรโรมันแบบคุนเร (Sato Siori) คู่กับ romaji ที่เป็นเฮปเบิร์น (Sato Shiori) · หน้าจอสลับตามค่าตั้ง javRomajiStyle (BUGS ข้อ 520)
    pub kunrei: String,
    /// ลิงก์รูปนักแสดงจากเว็บ เขียนลง .nfo `<actor><thumb>` ให้ Jellyfin ขึ้นรูป (AUDIT-2026-12-12 ข้อ 70)
    pub thumb: String,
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
    /// เรื่องย่อ ความยาวเป็นนาที คะแนนเต็ม 10 (เขียนลง .nfo `<plot>` `<runtime>` `<rating>` แบบ Javinizer AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1)
    pub plot: String,
    pub runtime: String,
    pub rating: String,
    /// "manual" | "nfo" | "r18dev" | "fanza" | "mgs" | "other"
    pub source: String,
    pub updated_at: String,
    /// ปกที่ทุกเว็บให้มา ไว้ให้กดเลือกในหน้าตรวจทานปก (BUGS ข้อ 476.1 พี่กันสั่ง "ตอนเราดึงข้อมูลมาตั้งแต่ต้น ให้ระบบมันดึงภาพมาให้เรากดเลือกได้ไหม")
    pub covers: Vec<CoverSrc>,
    /// เว็บที่ถามรอบนี้ครบทุกเว็บ ได้ปกไหม ไม่ได้เพราะอะไร (BUGS ข้อ 771) · ส่งต่อให้รายการปก ไม่เก็บกับข้อมูลเรื่อง
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub asked: Vec<AskedSite>,
}

/// ผลของเว็บหนึ่งในรอบดึง · err ว่างและไม่ได้ปกคือเว็บมีเรื่องนี้แต่ไม่ให้ปก
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AskedSite {
    pub site: String,
    pub cover: bool,
    pub err: String,
}

/// ปกหนึ่งรูปกับเว็บที่ให้มา · ลิงก์เดียวกันจากหลายเว็บรวมเป็นรายการเดียว ชื่อเว็บต่อกันด้วย " + "
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CoverSrc {
    pub site: String,
    pub url: String,
}

/// ที่เก็บข้อมูลใน AppData/jav_meta.json
pub struct JavMetaStore {
    path: PathBuf,
    items: Mutex<Items>,
}

/// ข้อมูลในหน่วยความจำกับสถานะไฟล์ · main_ok = ไฟล์หลักอ่านได้ (เท็จ = กู้จาก .bak อย่าคัดลอกไฟล์หลักที่เสียทับ .bak)
/// load_err = อ่านไม่ได้ทั้งไฟล์หลักและ .bak ห้ามบันทึกทับ (Gemini ชี้ BUGS ข้อ 567)
struct Items {
    map: BTreeMap<String, JavMeta>,
    main_ok: bool,
    load_err: Option<String>,
}

pub fn meta_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("jav_meta.json"))
        .map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลไม่ได้ {e}"))
}

impl JavMetaStore {
    pub fn load(path: PathBuf) -> Self {
        // อ่านแบบเดียวกับทะเบียนอื่น ไฟล์เสียทั้งคู่ไม่ถือว่าคลังว่าง (เดิมได้คลังว่าง แล้วบันทึกเรื่องถัดไปทับทั้งไฟล์ ข้อมูลทั้งคลังหาย · Gemini ชี้ BUGS ข้อ 567)
        let (map, main_ok, load_err) = match jsonfile::load::<BTreeMap<String, JavMeta>>(&path) {
            Ok(l) => (l.data, l.ok, None),
            Err(e) => {
                actlog::note("อ่านคลังข้อมูลหนังผู้ใหญ่ไม่ได้", &e);
                (BTreeMap::new(), false, Some(e))
            }
        };
        // ชื่อค่ายสองภาษาที่ดึงไว้ก่อนมีตัวล้าง เช่น PRESTIGE,プレステージ เหลือชื่อแรก (BUGS ข้อ 394.1 ข้อ 399)
        let mut map = map;
        for m in map.values_mut() {
            m.studio = names::clean_studio(&m.studio);
            m.label = names::clean_studio(&m.label);
            // เรื่องที่ดึงไว้ก่อนมีช่องคุนเร เติมให้ตอนเปิด (BUGS ข้อ 520)
            for a in &mut m.actresses {
                if a.kunrei.is_empty() {
                    a.kunrei = names_split::kunrei(&a.romaji);
                }
            }
        }
        Self {
            path,
            items: Mutex::new(Items {
                map,
                main_ok,
                load_err,
            }),
        }
    }

    pub fn list(&self) -> Vec<JavMeta> {
        self.items.lock_or_recover().map.values().cloned().collect()
    }

    pub fn get(&self, movie_id: &str) -> Option<JavMeta> {
        self.items.lock_or_recover().map.get(movie_id).cloned()
    }

    /// เขียนทั้งคลังลงดิสก์ · ไฟล์เสียตอนเปิดไม่เขียน · กู้จาก .bak รอบแรกไม่คัดลอกไฟล์หลักที่เสียทับ .bak
    fn save(&self, g: &mut Items) -> Result<(), String> {
        if let Some(e) = &g.load_err {
            return Err(format!("{e} · ยังไม่บันทึก กันข้อมูลทั้งคลังหาย"));
        }
        let bytes =
            serde_json::to_vec_pretty(&g.map).map_err(|e| format!("แปลงข้อมูลไม่สำเร็จ {e}"))?;
        // ไดรฟ์เต็มส่งรหัส DISK_FULL ให้หน้าจอขึ้นแถบไดรฟ์เต็มแบบชั้นวางหนัง (Gemini รอบสอง BUGS ข้อ 584.239)
        write_atomic(&self.path, &bytes, g.main_ok).map_err(|e| {
            if crate::app::drives::is_disk_full(&e) {
                format!(
                    "DISK_FULL:{}",
                    crate::app::outfile::drive_letter(&self.path)
                )
            } else {
                format!("บันทึกข้อมูลหนังไม่สำเร็จ {e}")
            }
        })?;
        g.main_ok = true;
        Ok(())
    }

    pub fn upsert(&self, mut meta: JavMeta) -> Result<JavMeta, String> {
        meta.movie_id = meta.movie_id.trim().to_string();
        if meta.movie_id.is_empty() {
            return Err("ไม่มีรหัสอ้างอิงเรื่อง (movieId)".into());
        }
        meta.code = meta.code.trim().to_ascii_uppercase();
        meta.studio = names::clean_studio(&meta.studio);
        meta.label = names::clean_studio(&meta.label);
        // ชื่อแบบคุนเรตามชื่อโรมันทุกครั้งที่บันทึก แก้ชื่อเองในหน้าจอแล้วคุนเรไม่ค้างชื่อเก่า (Gemini รอบสอง BUGS ข้อ 584.239)
        for a in &mut meta.actresses {
            a.kunrei = names_split::kunrei(&a.romaji);
        }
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
        let prev = g.map.insert(meta.movie_id.clone(), meta.clone());
        // เขียนไม่สำเร็จ คืนของเดิมในหน่วยความจำ หน้าจอไม่เห็นของที่ไม่ได้ลงดิสก์ (Gemini ชี้ BUGS ข้อ 567)
        if let Err(e) = self.save(&mut g) {
            match prev {
                Some(p) => {
                    g.map.insert(meta.movie_id.clone(), p);
                }
                None => {
                    g.map.remove(&meta.movie_id);
                }
            }
            return Err(e);
        }
        Ok(meta)
    }

    /// แก้ทุกเรื่องในคลังทีเดียว f คืน true เมื่อเรื่องนั้นเปลี่ยน · บันทึกไม่สำเร็จคืนของเดิมทั้งคลัง · คืนจำนวนเรื่องที่เปลี่ยน
    /// ใช้แก้ลำดับชื่อนักแสดงทั้งคลัง (BUGS ข้อ 584.189 names_order.rs)
    pub fn edit_all(&self, mut f: impl FnMut(&mut JavMeta) -> bool) -> Result<usize, String> {
        let mut g = self.items.lock_or_recover();
        let before = g.map.clone();
        let n = g.map.values_mut().map(&mut f).filter(|c| *c).count();
        if n == 0 {
            return Ok(0);
        }
        if let Err(e) = self.save(&mut g) {
            g.map = before;
            return Err(e);
        }
        Ok(n)
    }

    pub fn remove(&self, movie_id: &str) -> Result<bool, String> {
        let mut g = self.items.lock_or_recover();
        let Some(prev) = g.map.remove(movie_id) else {
            return Ok(false);
        };
        if let Err(e) = self.save(&mut g) {
            g.map.insert(movie_id.to_string(), prev);
            return Err(e);
        }
        Ok(true)
    }
}

/// แกะรหัสพร้อมป้ายเวอร์ชันกับเลขแผ่น (BUGS ข้อ 374) · ชื่อรูปปก FANZA สอนเลขค่ายให้ตารางเลขค่ายด้วย (ข้อ 373.1)
#[tauri::command]
pub fn jav_parse_code(app: AppHandle, filename: String) -> crate::media::javname::ParsedName {
    prefix::learn_from_name(&app, &filename, "ชื่อไฟล์");
    crate::media::javname::parse_name(&filename)
}

#[tauri::command]
pub fn jav_meta_list(store: State<'_, Arc<JavMetaStore>>) -> Vec<JavMeta> {
    store.list()
}

#[tauri::command]
pub fn jav_meta_save(
    store: State<'_, Arc<JavMetaStore>>,
    mut meta: JavMeta,
) -> Result<JavMeta, String> {
    meta.asked.clear();
    let saved = store.upsert(meta)?;
    actlog::note(
        "บันทึกข้อมูลหนังผู้ใหญ่",
        &format!("{} ({})", saved.code, saved.source),
    );
    Ok(saved)
}

#[tauri::command]
pub fn jav_meta_remove(
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: String,
) -> Result<bool, String> {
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
    if movie_path.trim().is_empty() {
        return Err("ไม่มีที่อยู่ไฟล์หนัง".into());
    }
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
    actlog::note(
        "นำเข้า .nfo",
        &format!("{} ← {}", saved.code, nfo_path.display()),
    );
    Ok(Some(saved))
}

/// ส่งออกข้อมูลของเรื่องเป็นไฟล์ .nfo ข้างไฟล์หนัง (เขียนผ่านไฟล์ชั่วคราวแล้วค่อยแทนที่)
#[tauri::command]
pub fn jav_nfo_export(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: String,
    movie_path: String,
) -> Result<String, String> {
    let meta = store
        .get(&movie_id)
        .ok_or_else(|| "ยังไม่มีข้อมูลของเรื่องนี้ในคลัง".to_string())?;
    if movie_path.trim().is_empty() {
        return Err("ไม่มีที่อยู่ไฟล์หนัง".into());
    }
    let nfo_path = nfo::nfo_path_for(Path::new(&movie_path));
    // แท็กในไฟล์ใช้ชื่อกลุ่มที่รวมไว้กับแท็กที่ใส่เอง ข้อมูลในคลังไม่เปลี่ยน (BUGS ข้อ 584.145)
    let mut meta = meta;
    {
        let s = app.state::<crate::app::store::SettingsStore>();
        let g = s.current.lock_or_recover();
        meta.tags = tags::canon(&meta.tags, &meta.code, &g.jav_tags);
    }
    let mut xml = nfo::render_nfo(&meta);
    // มีไฟล์ .nfo อยู่แล้ว เก็บสำเนา .nfo.bak ครั้งแรก (ไม่ทับสำเนาเดิม) แล้วคงแท็กที่โปรแกรมไม่ได้ดูแลไว้
    // เดิมเขียนทับทันที แท็กที่โปรแกรมอื่นเขียนไว้หายหมด (AUDIT-2026-12-12 ข้อ 12 · BUGS ข้อ 441.3)
    if nfo_path.exists() {
        let old =
            fs::read(&nfo_path).map_err(|e| format!("อ่านไฟล์ .nfo เดิมไม่ได้ จึงยังไม่ส่งออกทับ {e}"))?;
        let bak = PathBuf::from(format!("{}.bak", nfo_path.display()));
        if !bak.exists() {
            // เขียนสำเนาพังกลางทาง ลบไฟล์ครึ่งเดียวทิ้ง รอบหน้าจะได้เขียนใหม่ (Gemini รอบสอง BUGS ข้อ 584.239)
            fs::write(&bak, &old).map_err(|e| {
                let _ = fs::remove_file(&bak);
                format!("เก็บสำเนา .nfo เดิมไม่ได้ จึงยังไม่ส่งออกทับ {e}")
            })?;
        }
        xml = nfo::merge_nfo(&String::from_utf8_lossy(&old), &xml);
    }
    let part = PathBuf::from(format!("{}.partial", nfo_path.display()));
    fs::write(&part, xml.as_bytes()).map_err(|e| {
        let _ = fs::remove_file(&part);
        format!("เขียนไฟล์ {} ไม่ได้ {e}", part.display())
    })?;
    // ย้ายทับไม่สำเร็จ ลบไฟล์ .partial ไม่ทิ้งค้าง (Gemini ชี้ BUGS ข้อ 567)
    if let Err(e) = crate::app::outfile::replace_often(&part, &nfo_path) {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    actlog::note(
        "ส่งออก .nfo",
        &format!("{} → {}", meta.code, nfo_path.display()),
    );
    // รูปนักแสดงลง .actors ข้างหนังแบบ Javinizer บนเธรดแยก ปุ่มส่งออกไม่ต้องรอ (BUGS ข้อ 471.2 · actors.rs)
    actors::spawn(&app, meta, PathBuf::from(&movie_path));
    Ok(nfo_path.to_string_lossy().to_string())
}

#[cfg(test)]
#[path = "tests.rs"]
mod tests;

#[cfg(test)]
mod covers_keep_tests;

#[cfg(test)]
mod covers_url_tests;

#[cfg(test)]
mod fetch_parse_tests;

#[cfg(test)]
mod nfo_tests;

#[cfg(test)]
mod rename_tests;

#[cfg(test)]
#[path = "fields_sites_tests.rs"]
mod fields_sites_tests;

#[cfg(test)]
#[path = "actress_photos_tests.rs"]
mod actress_photos_tests;

#[cfg(test)]
#[path = "tags_tests.rs"]
mod tags_tests;

#[cfg(test)]
#[path = "fetch_avwiki_tests.rs"]
mod fetch_avwiki_tests;

#[cfg(test)]
#[path = "actress_profile_bulk_tests.rs"]
mod actress_profile_bulk_tests;
