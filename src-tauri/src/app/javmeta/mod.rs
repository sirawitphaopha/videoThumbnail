//! ที่เก็บข้อมูลหนังผู้ใหญ่ตามรหัส (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
//! เก็บใน AppData/jav_meta.json แบบ atomic + .bak ไม่แตะไฟล์หนัง · อ่าน/เขียน .nfo มาตรฐาน Kodi/Jellyfin ด้วย quick-xml

pub mod actors;
pub mod actress_fix;
pub mod actress_photos;
pub mod actress_profile;
pub mod actress_profile_bulk;
pub mod actress_profile_cmd;
pub mod actress_rename;
pub mod autocrop;
pub mod browser;
pub mod browser_block;
pub mod browser_cmd;
pub mod browser_tab;
pub mod cover_tone;
pub mod covers;
pub mod covers_cands;
pub mod covers_img;
pub mod covers_keep;
pub mod covers_learn;
mod covers_link;
pub mod covers_local;
pub mod covers_many;
pub mod covers_over;
mod covers_prepare;
mod covers_same;
pub mod covers_spine;
mod covers_store;
pub mod covers_url;
mod entity;
pub mod face;
pub mod fetch;
pub mod fetch_avwiki;
pub mod fetch_cache;
pub mod fetch_dlgetchu;
pub mod fetch_extra;
pub mod fetch_fanza;
pub mod fetch_files;
pub mod fetch_heydouga;
pub mod fetch_hires;
pub mod fetch_html;
pub mod fetch_jav321;
pub mod fetch_javbus;
pub mod fetch_javlibrary;
pub mod fetch_json;
pub mod fetch_mgstage;
pub mod fetch_more;
pub mod fetch_net;
pub mod fetch_sites;
mod fetch_sources;
pub mod fetch_uncensored;
pub mod fields;
pub(crate) mod follow;
pub(crate) mod home;
pub mod home_cmd;
mod home_left;
pub mod jacket;
mod jacket_memo;
pub mod jsonfile;
pub mod latest;
pub mod localcovers;
pub mod merge;
pub mod meta_cmd;
pub mod namekit;
pub mod names;
mod names_old;
pub mod names_order;
pub mod names_seed;
mod names_split;
pub mod net_country;
mod net_seen;
pub mod nfo;
mod nfo_backup;
pub mod nfo_import;
pub mod pace;
mod page_tap;
pub mod prefix;
mod quota;
pub mod rename;
pub mod rename_history;
pub mod site_cmd;
pub mod site_health;
mod site_list;
mod site_rest;
mod site_store;
pub mod spine_pics;
pub mod studios;
pub mod sweep;
pub mod tags;
pub mod uncensor;
pub mod webcookie;
pub mod webview;
pub mod webview_html;
pub mod webview_js;
mod webview_pack;
pub mod webview_title;

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;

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
    /// คำอ่านคานะของชื่อ (FANZA ให้มา nameRuby) เก็บไว้ให้ตัวแปลงชื่อใช้ทีหลัง (BUGS ข้อ 941)
    pub kana: String,
    /// เลขประจำตัวนักแสดงของ DMM (r18.dev libredmm Jav321 ให้มา) คนเดียวกันได้เลขเดียวกันทุกเว็บ ใช้จับคู่ข้ามเว็บ
    /// เปลี่ยนชื่อแล้ว DMM ออกเลขใหม่ · 0 คือเว็บไม่ได้ให้ (BUGS ข้อ 965 966)
    pub dmm_id: u64,
    /// ผู้ใช้แก้ชื่อเองแล้ว ตัวแปลงชื่อไม่แก้ทับ (BUGS ข้อ 1437 actress_fix.rs)
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub fixed: bool,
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
    /// ชื่ออังกฤษของค่าย ป้าย ซีรีส์ที่ r18.dev ให้มา เก็บคู่กับชื่อญี่ปุ่น ยังไม่แสดงบนจอ (BUGS ข้อ 941 พี่กัน "เก็บมาก่อน" · 1417.5)
    #[serde(skip_serializing_if = "String::is_empty")]
    pub studio_en: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub label_en: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub series_en: String,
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
    /// แถวที่แกะไม่ออก เก็บดิบไว้เขียนกลับตามเดิม (BUGS ข้อ 1526)
    torn: BTreeMap<String, serde_json::Value>,
    main_ok: bool,
    load_err: Option<String>,
}

/// แถวในไฟล์ · แกะเป็นข้อมูลหนังไม่ได้เก็บดิบไว้ แถวเดียวเสียไม่ทำให้อ่านทั้งคลังไม่ได้
#[derive(Serialize, Deserialize)]
#[serde(untagged)]
enum Row {
    Good(Box<JavMeta>),
    Torn(serde_json::Value),
}

/// ตอนเขียนใช้ตัวอ้างถึง ไม่คัดลอกทั้งคลัง
#[derive(Serialize)]
#[serde(untagged)]
enum RowOut<'a> {
    Good(&'a JavMeta),
    Torn(&'a serde_json::Value),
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
        let (rows, main_ok, load_err) = match jsonfile::load::<BTreeMap<String, Row>>(&path) {
            Ok(l) => (l.data, l.ok, None),
            Err(e) => {
                actlog::note("อ่านคลังข้อมูลหนังผู้ใหญ่ไม่ได้", &e);
                (BTreeMap::new(), false, Some(e))
            }
        };
        let (mut map, mut torn) = (BTreeMap::new(), BTreeMap::new());
        for (id, row) in rows {
            match row {
                Row::Good(m) => {
                    map.insert(id, *m);
                }
                Row::Torn(raw) => {
                    torn.insert(id, raw);
                }
            }
        }
        if !torn.is_empty() {
            let ids: Vec<&str> = torn.keys().map(String::as_str).collect();
            actlog::note(
                "ข้อมูลหนังผู้ใหญ่บางเรื่องอ่านไม่ได้",
                &format!("{} เรื่อง เก็บของเดิมไว้ในไฟล์ {}", ids.len(), ids.join(" ")),
            );
        }
        // ชื่อค่ายสองภาษาที่ดึงไว้ก่อนมีตัวล้าง เช่น PRESTIGE,プレステージ เหลือชื่อแรก (BUGS ข้อ 394.1 ข้อ 399)
        for m in map.values_mut() {
            // เรื่องที่เก็บไว้ก่อนมีตัวถอดรหัส HTML (BUGS ข้อ 1327)
            entity::fix(m);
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
                torn,
                main_ok,
                load_err,
            }),
        }
    }

    pub fn list(&self) -> Vec<JavMeta> {
        self.items.lock_or_recover().map.values().cloned().collect()
    }

    /// ให้หน้าจอ · ไฟล์เสียตอนเปิดบอกตรง ๆ ไม่ขึ้นเหมือนยังไม่เคยดึงสักเรื่อง แล้วคนกดดึงใหม่ทั้งหมด (BUGS ข้อ 1526)
    pub fn list_or_why(&self) -> Result<Vec<JavMeta>, String> {
        let why = self.items.lock_or_recover().load_err.clone();
        why.map_or_else(|| Ok(self.list()), Err)
    }

    /// ในคลังมีเรื่องของคำนำหน้านี้แล้วไหม MIDE-472 ดูจาก MIDE (BUGS ข้อ 1396.8)
    pub fn knows_label(&self, code: &str) -> bool {
        let label = |c: &str| c.rsplit_once('-').map(|(l, _)| l.to_ascii_uppercase());
        let Some(want) = label(code) else {
            return false;
        };
        self.items
            .lock_or_recover()
            .map
            .values()
            .any(|m| label(&m.code).as_ref() == Some(&want))
    }

    pub fn get(&self, movie_id: &str) -> Option<JavMeta> {
        self.items.lock_or_recover().map.get(movie_id).cloned()
    }

    /// เขียนทั้งคลังลงดิสก์ · ไฟล์เสียตอนเปิดไม่เขียน · กู้จาก .bak รอบแรกไม่คัดลอกไฟล์หลักที่เสียทับ .bak
    fn save(&self, g: &mut Items) -> Result<(), String> {
        if let Some(e) = &g.load_err {
            return Err(format!("{e} · ยังไม่บันทึก กันข้อมูลทั้งคลังหาย"));
        }
        let good = g.map.iter().map(|(id, m)| (id, RowOut::Good(m)));
        let torn = g.torn.iter().filter(|(id, _)| !g.map.contains_key(*id));
        let rows: BTreeMap<&String, RowOut> = good
            .chain(torn.map(|(id, raw)| (id, RowOut::Torn(raw))))
            .collect();
        let bytes = serde_json::to_vec_pretty(&rows).map_err(|e| format!("แปลงข้อมูลไม่สำเร็จ {e}"))?;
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

    /// จัดข้อมูลหนึ่งเรื่องให้พร้อมเก็บ รหัสตัวใหญ่ ชื่อค่ายสะอาด ชื่อคุนเรตรงกับโรมัน
    fn tidy(mut meta: JavMeta) -> Result<JavMeta, String> {
        meta.movie_id = meta.movie_id.trim().to_string();
        if meta.movie_id.is_empty() {
            return Err("ไม่มีรหัสอ้างอิงเรื่อง (movieId)".into());
        }
        meta.code = meta.code.trim().to_ascii_uppercase();
        entity::fix(&mut meta);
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
        Ok(meta)
    }

    /// บันทึกหลายเรื่อง เขียนลงดิสก์ครั้งเดียว · เขียนไม่สำเร็จคืนของเดิมทั้งคลัง (BUGS ข้อ 1441.4)
    pub fn upsert_many(&self, metas: Vec<JavMeta>) -> Result<Vec<JavMeta>, String> {
        self.edit_many(|_| metas)
    }

    /// คิดของใหม่จากแถวที่อยู่ในคลังตอนนั้น ไม่มีใครแก้แทรกได้ · อ่านไฟล์ให้เสร็จก่อนเรียก
    /// เดิมนำเข้า .nfo อ่านของเดิมไว้ตั้งแต่ต้น ที่แก้เองระหว่างงานเดินถูกของเก่าทับ (BUGS ข้อ 1526)
    pub fn edit_many(
        &self,
        work: impl FnOnce(&BTreeMap<String, JavMeta>) -> Vec<JavMeta>,
    ) -> Result<Vec<JavMeta>, String> {
        let mut g = self.items.lock_or_recover();
        let metas = work(&g.map)
            .into_iter()
            .map(Self::tidy)
            .collect::<Result<Vec<_>, _>>()?;
        if metas.is_empty() {
            return Ok(metas);
        }
        let before = g.map.clone();
        for m in &metas {
            g.map.insert(m.movie_id.clone(), m.clone());
        }
        if let Err(e) = self.save(&mut g) {
            g.map = before;
            return Err(e);
        }
        Ok(metas)
    }

    pub fn upsert(&self, meta: JavMeta) -> Result<JavMeta, String> {
        let meta = Self::tidy(meta)?;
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
        let mut n = 0;
        for m in g.map.values_mut() {
            if f(m) {
                entity::fix(m);
                n += 1;
            }
        }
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
