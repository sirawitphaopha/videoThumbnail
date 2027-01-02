//! ข้อมูลของแต่ละเว็บเก็บแยกกันไม่รวมทับ พร้อมหน้าเว็บที่เว็บส่งมาตอนดึง (BUGS ข้อ 987.5 · แผน 941 ขั้น 3)
//! คลังหลัก (jav_meta.json) เก็บผลที่รวมแล้วอย่างเดียว ไม่รู้ว่าเว็บไหนให้ค่าอะไร หน้าเทียบข้อมูลจากเว็บอ่านจากที่นี่
//! เรื่องละไฟล์ `jav_sites/<รหัส>.json` · หน้าเว็บบีบด้วย gzip `jav_sites/pages/<รหัส>_<เว็บ>.gz` ลบได้โดยข้อมูลที่แกะไว้ไม่หาย
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::fetch::safe_key;
use super::fields::by_language;
use super::page_tap::Page;
use super::{AskedSite, JavMeta, entity, jsonfile, names, uncensor};
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::write_atomic;

/// หน้าเว็บหลังคลายบีบใหญ่สุดที่ยอมเก็บและอ่าน เกินคืนข้อผิดพลาด ไม่ตัดเงียบ · เพดานเดียวกับตัวดึง
const MAX_PAGE: u64 = super::fetch_net::PAGE_CAP;
/// อ่านแล้วเขียนไฟล์ของเรื่องเดียวกันทีละงาน ตัวดึงกับหน้าต่างเว็บเก็บพร้อมกันได้
static LOCK: Mutex<()> = Mutex::new(());

/// ถือไว้ระหว่างสลับที่เก็บ (home.rs)
pub(super) fn hold() -> std::sync::MutexGuard<'static, ()> {
    LOCK.lock_or_recover()
}

/// สิ่งที่เว็บหนึ่งให้มาของเรื่องหนึ่ง
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SiteRec {
    pub meta: JavMeta,
    /// เวลาที่เก็บ มิลลิวินาทีนับจาก 1970
    pub at: String,
    /// ที่อยู่ของหน้าที่เก็บไว้
    pub url: String,
    /// ขนาดหน้าเว็บที่เก็บไว้หลังบีบ · 0 คือไม่มีหน้าเก็บไว้
    pub page_bytes: u64,
}

/// ทุกเว็บของรหัสหนึ่ง · errs คือเว็บที่ถามรอบล่าสุดแล้วไม่ได้ พร้อมเหตุผล
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SiteBook {
    pub code: String,
    pub sites: BTreeMap<String, SiteRec>,
    pub errs: BTreeMap<String, String>,
}

/// หน้าเว็บที่เก็บไว้ คลายบีบและถอดรหัสตัวอักษรแล้ว
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct SitePage {
    pub url: String,
    pub text: String,
}

/// หน้าเว็บที่จะเก็บ · Gz คือหน้าต่างเว็บบีบมาให้แล้ว
pub(super) enum Body {
    Plain(Vec<u8>),
    Gz(Vec<u8>),
}

pub(super) fn dir_of(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("jav_sites"))
        .map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลแยกเว็บไม่ได้ {e}"))
}

fn book_path(dir: &Path, code: &str) -> PathBuf {
    dir.join(format!("{}.json", safe_key(code)))
}

fn page_path(dir: &Path, code: &str, site: &str) -> PathBuf {
    dir.join("pages")
        .join(format!("{}_{}.gz", safe_key(code), safe_key(site)))
}

fn gzip(bytes: &[u8]) -> std::io::Result<Vec<u8>> {
    let mut enc = flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::default());
    enc.write_all(bytes)?;
    enc.finish()
}

fn gunzip(raw: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    flate2::read::GzDecoder::new(raw)
        .take(MAX_PAGE + 1)
        .read_to_end(&mut out)
        .map_err(|e| format!("คลายหน้าเว็บที่เก็บไว้ไม่ได้ {e}"))?;
    if out.len() as u64 > MAX_PAGE {
        return Err(too_big());
    }
    Ok(out)
}

fn too_big() -> String {
    format!("หน้าเว็บใหญ่เกิน {MAX_PAGE} ไบต์")
}

/// เว็บญี่ปุ่นบางเว็บ (DLgetchu Caribbeancom) ส่ง EUC-JP ที่เหลือเป็น UTF-8
fn decode(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes)
        .unwrap_or_else(|e| encoding_rs::EUC_JP.decode(e.as_bytes()).0.into_owned())
}

/// จัดค่าให้เทียบกับคลังหลักได้ ล้างชื่อค่ายกับคำเซ็นเซอร์แบบเดียวกัน · ชื่อเรื่องอังกฤษที่ JavLibrary วางไว้ช่องชื่อต้นฉบับ ย้ายไปช่องชื่ออังกฤษ
/// ชื่อนักแสดงเก็บตามที่เว็บเขียน ไม่ผ่านตัวแปลงชื่อ
fn tidy(m: &mut JavMeta) {
    entity::fix(m);
    m.studio = names::clean_studio(&m.studio);
    m.label = names::clean_studio(&m.label);
    if m.title_en.trim().is_empty() {
        (m.title_orig, m.title_en) = by_language(std::mem::take(&mut m.title_orig));
    }
    uncensor::fix(m);
    m.movie_id.clear();
    m.covers.clear();
    m.asked.clear();
}

fn now_ms() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_default()
}

/// เก็บหน้าเว็บ คืนขนาดหลังบีบ
fn put_page(dir: &Path, code: &str, site: &str, body: Body) -> Result<u64, String> {
    let gz = match body {
        // เก็บได้แต่เปิดดูไม่ได้ ไม่เก็บตั้งแต่แรก (BUGS ข้อ 1534)
        Body::Plain(b) if b.len() as u64 > MAX_PAGE => return Err(too_big()),
        Body::Plain(b) => gzip(&b).map_err(|e| format!("บีบหน้าเว็บไม่ได้ {e}"))?,
        // หน้าต่างเว็บส่งมาไม่ครบ คลายไม่ออก ไม่เก็บ
        Body::Gz(b) => gunzip(&b).map(|_| b)?,
    };
    write_atomic(&page_path(dir, code, site), &gz, false)
        .map_err(|e| format!("เก็บหน้าเว็บของ {site} ไม่ได้ {e}"))?;
    Ok(gz.len() as u64)
}

/// แก้ไฟล์ของรหัสหนึ่งทีละงาน · ไฟล์เดิมอ่านไม่ได้ไม่เขียนทับ
fn edit(dir: &Path, code: &str, f: impl FnOnce(&mut SiteBook)) -> Result<SiteBook, String> {
    let _one = LOCK.lock_or_recover();
    let path = book_path(dir, code);
    let mut book = jsonfile::load::<SiteBook>(&path)?.data;
    book.code = code.to_string();
    f(&mut book);
    let bytes = serde_json::to_vec(&book).map_err(|e| format!("แปลงข้อมูลแยกเว็บไม่ได้ {e}"))?;
    write_atomic(&path, &bytes, false).map_err(|e| format!("เก็บข้อมูลแยกเว็บของ {code} ไม่ได้ {e}"))?;
    Ok(book)
}

/// ใส่ข้อมูลของเว็บเดียว ทับของเว็บนั้นรอบก่อน เว็บอื่นไม่แตะ · รอบนี้ไม่ได้หน้าเว็บมา หน้าเดิมยังอยู่
pub(super) fn put(
    dir: &Path,
    code: &str,
    mut meta: JavMeta,
    page: Option<(String, Body)>,
) -> Result<SiteBook, String> {
    let site = meta.source.trim().to_string();
    if site.is_empty() {
        return Err(format!("ข้อมูลของ {code} ไม่บอกว่ามาจากเว็บไหน"));
    }
    tidy(&mut meta);
    // เก็บหน้าเว็บไม่ได้ ข้อมูลที่แกะแล้วยังเก็บ จดเหตุผลลงบันทึกการใช้งาน
    let kept = page.and_then(|(url, body)| match put_page(dir, code, &site, body) {
        Ok(n) => Some((url, n)),
        Err(e) => {
            actlog::note("เก็บหน้าเว็บไม่ได้", &format!("{code} {e}"));
            None
        }
    });
    edit(dir, code, |book| {
        book.errs.remove(&site);
        let rec = book.sites.entry(site).or_default();
        rec.meta = meta;
        rec.at = now_ms();
        if let Some((url, bytes)) = kept {
            rec.url = url;
            rec.page_bytes = bytes;
        }
    })
}

/// เก็บผลดึงทั้งรอบ · เว็บที่ไม่ได้รอบนี้จดเหตุผลไว้ ของที่เคยได้จากเว็บนั้นไม่ลบ
/// เว็บไหนเก็บไม่ได้ เว็บที่เหลือยังเก็บต่อ แล้วค่อยบอกเหตุแรก (BUGS ข้อ 1534)
pub(super) fn put_round(
    dir: &Path,
    code: &str,
    got: &[JavMeta],
    mut pages: BTreeMap<String, Page>,
    asked: &[AskedSite],
) -> Result<(), String> {
    let mut failed = None;
    for m in got {
        let page = pages
            .remove(&m.source)
            .map(|p| (p.url, Body::Plain(p.bytes)));
        if let Err(e) = put(dir, code, m.clone(), page) {
            failed.get_or_insert(e);
        }
    }
    edit(dir, code, |book| {
        for a in asked.iter().filter(|a| !a.err.is_empty()) {
            book.errs.insert(a.site.clone(), a.err.clone());
        }
    })?;
    failed.map_or(Ok(()), Err)
}

/// ทุกเรื่องที่เก็บไว้ เรียงตามชื่อไฟล์ · ไฟล์ที่อ่านไม่ได้ข้าม ตารางยังขึ้นเรื่องอื่น
fn list(dir: &Path) -> Vec<SiteBook> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "json"))
        .collect();
    files.sort();
    files
        .iter()
        .filter_map(|p| jsonfile::load::<SiteBook>(p).ok())
        .map(|l| l.data)
        .filter(|b| !b.code.is_empty())
        .collect()
}

pub(super) fn load(dir: &Path, code: &str) -> Result<SiteBook, String> {
    jsonfile::load::<SiteBook>(&book_path(dir, code)).map(|l| l.data)
}

pub(super) fn page(dir: &Path, code: &str, site: &str) -> Result<SitePage, String> {
    let raw = fs::read(page_path(dir, code, site)).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            format!("ไม่ได้เก็บหน้าเว็บของ {site} ไว้ กดดึงใหม่ทุกเว็บเพื่อเก็บ")
        } else {
            format!("เปิดหน้าเว็บที่เก็บไว้ไม่ได้ {e}")
        }
    })?;
    let url = load(dir, code)?
        .sites
        .remove(site)
        .map(|r| r.url)
        .unwrap_or_default();
    Ok(SitePage {
        url,
        text: decode(gunzip(&raw)?),
    })
}

/// ลบหน้าเว็บที่เก็บไว้ทั้งหมด ข้อมูลที่แกะแล้วยังอยู่ · คืน (ลบได้, ลบไม่ได้)
pub(super) fn clear_pages(dir: &Path) -> (usize, usize) {
    let (mut gone, mut stuck) = (0, 0);
    for e in fs::read_dir(dir.join("pages"))
        .into_iter()
        .flatten()
        .flatten()
    {
        if fs::remove_file(e.path()).is_ok() {
            gone += 1;
        } else {
            stuck += 1;
        }
    }
    let _one = LOCK.lock_or_recover();
    for mut book in list(dir) {
        let mut changed = false;
        for (site, rec) in &mut book.sites {
            if rec.page_bytes > 0 && !page_path(dir, &book.code, site).exists() {
                rec.page_bytes = 0;
                changed = true;
            }
        }
        if changed && let Ok(bytes) = serde_json::to_vec(&book) {
            // เขียนไม่ได้ เปิดหน้าเว็บของเรื่องนั้นจะบอกเองว่าไม่ได้เก็บไว้
            write_atomic(&book_path(dir, &book.code), &bytes, false).ok();
        }
    }
    (gone, stuck)
}

#[cfg(test)]
#[path = "site_store_tests.rs"]
mod tests;
