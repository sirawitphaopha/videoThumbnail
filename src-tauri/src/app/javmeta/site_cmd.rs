//! คำสั่งของหน้าเทียบข้อมูลจากเว็บ กับทางที่ตัวดึงส่งข้อมูลมาเก็บแยกเว็บ (BUGS ข้อ 987.5) · ตัวเก็บไฟล์อยู่ site_store.rs
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::sync::Arc;

use tauri::{AppHandle, State};

use super::page_tap::Page;
use super::site_store::{self, Body, SiteBook, SitePage, dir_of};
use super::{AskedSite, JavMeta, JavMetaStore, merge, names, uncensor};
use crate::app::actlog;

/// เก็บผลของทุกเว็บในรอบดึง · เก็บไม่ได้ไม่ทำให้การดึงล้ม จดเหตุผลลงบันทึกการใช้งาน
pub(super) fn keep_round(
    app: &AppHandle,
    code: &str,
    got: &[JavMeta],
    pages: BTreeMap<String, Page>,
    asked: &[AskedSite],
) {
    let kept = dir_of(app).and_then(|d| site_store::put_round(&d, code, got, pages, asked));
    if let Err(e) = kept {
        actlog::note("เก็บข้อมูลแยกเว็บไม่ได้", &format!("{code} {e}"));
    }
}

/// เก็บเรื่องที่อ่านจากหน้าต่างเว็บ · gz คือที่อยู่กับหน้าเว็บที่บีบมาแล้ว
pub(super) fn keep_web(app: &AppHandle, meta: &JavMeta, gz: Option<(String, Vec<u8>)>) {
    let page = gz.map(|(url, b)| (url, Body::Gz(b)));
    let kept = dir_of(app).and_then(|d| site_store::put(&d, &meta.code, meta.clone(), page));
    if let Err(e) = kept {
        actlog::note("เก็บข้อมูลแยกเว็บไม่ได้", &format!("{} {e}", meta.code));
    }
}

/// งานที่แตะดิสก์ทำบนเธรดแยก หน้าจอไม่ค้าง
async fn on_disk<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}

/// ทุกเรื่องที่เก็บแยกเว็บไว้ · เรื่องย่อตัดออก ตารางไม่ใช้
#[tauri::command]
pub async fn jav_site_list(app: AppHandle) -> Result<Vec<SiteBook>, String> {
    let dir = dir_of(&app)?;
    on_disk(move || {
        let mut all = site_store::list(&dir);
        for r in all.iter_mut().flat_map(|b| b.sites.values_mut()) {
            r.meta.plot.clear();
        }
        Ok(all)
    })
    .await
}

/// ทุกเว็บของรหัสเดียว ใช้หลังดึงใหม่
#[tauri::command]
pub async fn jav_site_one(app: AppHandle, code: String) -> Result<SiteBook, String> {
    let dir = dir_of(&app)?;
    on_disk(move || site_store::load(&dir, &code)).await
}

/// หน้าเว็บที่เก็บไว้ของเว็บหนึ่ง
#[tauri::command]
pub async fn jav_site_page(app: AppHandle, code: String, site: String) -> Result<SitePage, String> {
    let dir = dir_of(&app)?;
    on_disk(move || site_store::page(&dir, &code, &site)).await
}

/// ใส่ข้อมูลที่ดึงเก็บไว้ก่อนมีตัวเก็บนี้ ให้ผลเหมือนดึงผ่านโปรแกรม (scripts/import-jav-sites.mjs)
#[tauri::command]
pub async fn jav_site_put(
    app: AppHandle,
    meta: JavMeta,
    url: String,
    page: Option<String>,
) -> Result<(), String> {
    let dir = dir_of(&app)?;
    on_disk(move || {
        let code = meta.code.trim().to_ascii_uppercase();
        let page = page.map(|p| (url, Body::Plain(p.into_bytes())));
        site_store::put(&dir, &code, meta, page).map(|_| ())
    })
    .await
}

/// ลบหน้าเว็บที่เก็บไว้ทั้งหมด ข้อมูลที่แกะแล้วยังอยู่ · คืนจำนวนหน้าที่ลบ
#[tauri::command]
pub async fn jav_site_pages_clear(app: AppHandle) -> Result<usize, String> {
    let dir = dir_of(&app)?;
    let (gone, stuck) = on_disk(move || Ok(site_store::clear_pages(&dir))).await?;
    actlog::note(
        "ลบหน้าเว็บที่เก็บไว้",
        &format!("ลบ {gone} หน้า ลบไม่ได้ {stuck} หน้า"),
    );
    if stuck > 0 {
        return Err(format!(
            "ลบแล้ว {gone} หน้า อีก {stuck} หน้าลบไม่ได้ อาจถูกเปิดค้างอยู่"
        ));
    }
    Ok(gone)
}

/// ช่องที่เลือกกับเว็บที่ให้ค่า รวมเป็นเรื่องที่มีแค่ช่องพวกนั้น · นักแสดงเติมชื่ออื่น คานะ และเลข DMM จากเว็บอื่นให้คนเดียวกัน แบบตัวรวมผล
fn picked(book: &SiteBook, picks: &BTreeMap<String, String>) -> Result<JavMeta, String> {
    let mut out = JavMeta {
        code: book.code.clone(),
        ..Default::default()
    };
    for (field, site) in picks {
        let src = &book
            .sites
            .get(site)
            .ok_or_else(|| format!("ไม่มีข้อมูลของ {site} เก็บไว้สำหรับ {}", book.code))?
            .meta;
        match field.as_str() {
            "titleOrig" => out.title_orig.clone_from(&src.title_orig),
            "titleEn" => out.title_en.clone_from(&src.title_en),
            f if merge::FIELDS.contains(&f) => merge::take(&mut out, src, f),
            f => return Err(format!("ไม่รู้จักช่อง {f}")),
        }
    }
    if !out.actresses.is_empty() {
        for r in book.sites.values() {
            out.actresses =
                merge::merge_actresses(std::mem::take(&mut out.actresses), &r.meta.actresses);
        }
    }
    Ok(out)
}

/// ย้ายเฉพาะช่องที่เลือกลงเรื่องเดิม ช่องอื่นไม่แตะ
fn overlay(cur: &mut JavMeta, new: &JavMeta, picks: &BTreeMap<String, String>) {
    for (field, site) in picks {
        match field.as_str() {
            "titleOrig" => cur.title_orig.clone_from(&new.title_orig),
            "titleEn" => cur.title_en.clone_from(&new.title_en),
            f => merge::take(cur, new, f),
        }
        if !cur.source.split(" + ").any(|s| s == site) {
            cur.source = format!("{} + {site}", cur.source);
        }
    }
    cur.updated_at.clear();
}

/// ค่าของเรื่องเดิมหลังใช้ค่าจากเว็บที่เลือกทีละช่อง ยังไม่บันทึก หน้าจอจัดชื่อนักแสดงตามรุ่นที่ตั้งไว้แล้วบันทึกเอง
/// picks คือ ช่อง → เว็บ ช่องใช้ชื่อเดียวกับ merge::FIELDS แต่ชื่อเรื่องแยกเป็น titleOrig กับ titleEn
#[tauri::command]
pub async fn jav_site_pick(
    app: AppHandle,
    store: State<'_, Arc<JavMetaStore>>,
    movie_id: String,
    code: String,
    picks: BTreeMap<String, String>,
) -> Result<JavMeta, String> {
    let mut cur = store
        .get(&movie_id)
        .ok_or_else(|| "ยังไม่มีข้อมูลของเรื่องนี้ในคลัง".to_string())?;
    let dir = dir_of(&app)?;
    on_disk(move || {
        let book = site_store::load(&dir, &code)?;
        let mut new = picked(&book, &picks)?;
        names::fix(&app, &mut new);
        uncensor::fix(&mut new);
        overlay(&mut cur, &new, &picks);
        Ok(cur)
    })
    .await
}

#[cfg(test)]
#[path = "site_cmd_tests.rs"]
mod tests;
