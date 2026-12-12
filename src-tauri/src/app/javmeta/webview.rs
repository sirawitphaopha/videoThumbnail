//! หน้าต่าง WebView2 สำหรับให้ผู้ใช้เปิดเว็บหนังผู้ใหญ่และกดยืนยันด้วยตัวเอง (บล็อกป๊อปอัป/โฆษณา + ล็อกโดเมน + จำคุกกี้)
//! ห้ามใช้ unsafe / unwrap / expect

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::app::actlog;
use crate::app::lock::LockExt;

use super::{names, Actress, JavMeta, JavMetaStore};

const WIN_LABEL: &str = "jav-web";
// สคริปต์ที่ฝังในหน้าเว็บ (ลากกรอบ บล็อกโฆษณา อ่านทั้งหน้า) แยกไป webview_js.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 430)
use super::webview_js::{AD_BLOCK_JS, GRAB_JS, REGION_JS, REGION_PREFIX, TITLE_PREFIX};

#[derive(Default)]
struct WebTarget {
    movie_id: String,
    code: String,
    base_host: String,
}

static WEB_TARGET: Mutex<Option<WebTarget>> = Mutex::new(None);
/// ชื่อหน้าเว็บล่าสุด (document.title) ทางส่งข้อมูลจากสคริปต์ในหน้าเว็บกลับมา
/// เดิมอ่านด้วย w.title() ซึ่งคืนชื่อหน้าต่าง Medikammer · รหัส ไม่ใช่ชื่อหน้าเว็บ อ่านทั้งหน้ากับลากกรอบจึงไม่เคยได้ผล (BUGS ข้อ 394.2)
static DOC_TITLE: Mutex<String> = Mutex::new(String::new());

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct GrabPayload {
    blocked: String,
    code: String,
    title_orig: String,
    release_date: String,
    studio: String,
    label: String,
    series: String,
    director: String,
    actresses: Vec<String>,
    tags: Vec<String>,
    cover_url: String,
    source: String,
}

fn site_url(site: &str, code: &str) -> Result<(String, &'static str), String> {
    let c = code.trim().to_ascii_uppercase();
    if c.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนเปิดเว็บ".into());
    }
    match site {
        "javbus" => Ok((format!("https://www.javbus.com/{c}"), "javbus.com")),
        "javlibrary" => Ok((format!("https://www.javlibrary.com/en/vl_searchbyid.php?keyword={c}"), "javlibrary.com")),
        "javdb" => Ok((format!("https://javdb.com/search?q={c}&f=all&locale=en"), "javdb.com")),
        _ => Err("ไม่รู้จักเว็บที่เลือก".into()),
    }
}

fn allowed_nav(url: &tauri::Url, base_host: &str) -> bool {
    let Some(host) = url.host_str() else {
        return url.as_str() == "about:blank";
    };
    let h = host.to_ascii_lowercase();
    h == base_host
        || h.ends_with(&format!(".{base_host}"))
        || h == "challenges.cloudflare.com"
        || h.ends_with(".cloudflare.com")
}

/// เปิดหน้าต่าง WebView2 ของโปรแกรม (บล็อกป๊อปอัป/โฆษณา + ล็อกโดเมน + จำคุกกี้)
#[tauri::command]
pub async fn jav_web_open(
    app: AppHandle,
    site: String,
    code: String,
    movie_id: String,
) -> Result<(), String> {
    let (url_str, base_host) = site_url(&site, &code)?;
    let parsed_url: tauri::Url = url_str
        .parse()
        .map_err(|e| format!("ลิงก์เว็บไม่ถูกต้อง {e}"))?;

    {
        let mut g = WEB_TARGET.lock_or_recover();
        *g = Some(WebTarget {
            movie_id,
            code: code.trim().to_ascii_uppercase(),
            base_host: base_host.to_string(),
        });
    }

    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.show();
        let _ = w.set_focus();
        let js = format!("location.href = {};", serde_json::to_string(&url_str).unwrap_or_default());
        return w.eval(&js).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"));
    }

    let profile_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เก็บเซสชันไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta")
        .join("webview_profile");

    WebviewWindowBuilder::new(&app, WIN_LABEL, WebviewUrl::External(parsed_url))
        .title(format!("Medikammer · {code}"))
        .inner_size(1040.0, 740.0)
        .data_directory(profile_dir)
        .initialization_script(AD_BLOCK_JS)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_document_title_changed(|_, t| *DOC_TITLE.lock_or_recover() = t)
        .on_navigation(|u| {
            let host = WEB_TARGET
                .lock_or_recover()
                .as_ref()
                .map(|t| t.base_host.clone())
                .unwrap_or_default();
            host.is_empty() || allowed_nav(u, &host)
        })
        .build()
        .map_err(|e| format!("สร้างหน้าต่างเว็บไม่ได้ {e}"))?;

    Ok(())
}

/// อ่านข้อมูลหนังจากหน้าที่เปิดอยู่ในหน้าต่าง WebView2 แล้วบันทึกลงคลัง
#[tauri::command]
pub async fn jav_web_grab(
    app: AppHandle,
    store: State<'_, std::sync::Arc<JavMetaStore>>,
) -> Result<JavMeta, String> {
    let w = app
        .get_webview_window(WIN_LABEL)
        .ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ กด “เปิดหน้าต่างเว็บ” ก่อน".to_string())?;

    DOC_TITLE.lock_or_recover().clear();
    w.eval(GRAB_JS)
        .map_err(|e| format!("อ่านข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;

    let deadline = Instant::now() + Duration::from_secs(3);
    let mut raw_json: Option<String> = None;
    while Instant::now() < deadline {
        let t = DOC_TITLE.lock_or_recover().clone();
        if let Some(rest) = t.strip_prefix(TITLE_PREFIX) {
            raw_json = Some(rest.to_string());
            break;
        }
        std::thread::sleep(Duration::from_millis(80));
    }

    let json_str = raw_json.ok_or_else(|| "อ่านข้อมูลไม่ทัน รอหน้าเว็บโหลดเสร็จแล้วกดอีกครั้ง".to_string())?;
    let p: GrabPayload =
        serde_json::from_str(&json_str).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;

    if !p.blocked.is_empty() {
        return Err(p.blocked);
    }

    let target = {
        let g = WEB_TARGET.lock_or_recover();
        g.as_ref()
            .map(|t| (t.movie_id.clone(), t.code.clone()))
            .unwrap_or_default()
    };
    if target.0.is_empty() {
        return Err("ไม่พบรหัสเรื่องอ้างอิง".into());
    }

    let code = if p.code.trim().is_empty() {
        target.1
    } else {
        p.code.trim().to_ascii_uppercase()
    };
    let mut title_orig = p.title_orig.trim().to_string();
    if !code.is_empty() && title_orig.to_ascii_uppercase().starts_with(&code) {
        title_orig = title_orig[code.len()..].trim().to_string();
    }

    if title_orig.is_empty() && p.studio.is_empty() && p.actresses.is_empty() {
        return Err("ยังไม่พบข้อมูลหนังบนหน้านี้ (ลองกดเข้าไปหน้ารายละเอียดหนังก่อน)".into());
    }

    let actresses = p
        .actresses
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .map(|name| {
            let is_ascii = name.is_ascii();
            Actress {
                name: name.clone(),
                romaji: if is_ascii { name.clone() } else { String::new() },
                kanji: if is_ascii { String::new() } else { name },
                aliases: vec![],
            }
        })
        .collect();

    let meta = JavMeta {
        movie_id: target.0,
        code: code.clone(),
        title_orig,
        title_en: String::new(),
        release_date: p.release_date,
        studio: p.studio,
        label: p.label,
        series: p.series,
        director: p.director,
        actresses,
        tags: p.tags,
        cover_url: p.cover_url,
        source: if p.source.is_empty() { "WebView".into() } else { p.source },
        updated_at: String::new(),
    };

    // เรื่องที่มีข้อมูลอยู่แล้ว เติมเฉพาะช่องที่ว่าง ไม่เขียนทับทั้งเรื่อง เช่น r18.dev ไม่บอกนักแสดง อ่านจาก JavLibrary ได้แค่รายชื่อเพิ่ม (BUGS ข้อ 394.1)
    let mut meta = match store.get(&meta.movie_id) {
        Some(old) => fill_empty(old, meta),
        None => meta,
    };
    names::fix(&app, &mut meta);
    let saved = store.upsert(meta)?;
    actlog::note("ดึงข้อมูลจากหน้าต่างเว็บ", &format!("{code} ← {}", saved.source));
    let _ = w.hide();
    Ok(saved)
}

/// ข้อมูลเดิมเป็นหลัก ช่องไหนว่างเอาจากหน้าเว็บ
fn fill_empty(old: JavMeta, web: JavMeta) -> JavMeta {
    let pick = |a: String, b: String| if a.trim().is_empty() { b } else { a };
    JavMeta {
        title_orig: pick(old.title_orig, web.title_orig),
        title_en: pick(old.title_en, web.title_en),
        release_date: pick(old.release_date, web.release_date),
        studio: pick(old.studio, web.studio),
        label: pick(old.label, web.label),
        series: pick(old.series, web.series),
        director: pick(old.director, web.director),
        actresses: if old.actresses.is_empty() { web.actresses } else { old.actresses },
        tags: if old.tags.is_empty() { web.tags } else { old.tags },
        cover_url: pick(old.cover_url, web.cover_url),
        source: if old.source.trim().is_empty() { web.source } else { format!("{} + {}", old.source, web.source) },
        ..old
    }
}

/// เริ่มโหมดลากกรอบเลือกส่วนบนหน้าต่าง WebView2 (เหมือนแคปภาพ)
#[tauri::command]
pub async fn jav_web_region_start(app: AppHandle) -> Result<(), String> {
    let w = app
        .get_webview_window(WIN_LABEL)
        .ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ กด “เปิดหน้าต่างเว็บ” ก่อน".to_string())?;
    let _ = w.show();
    let _ = w.set_focus();
    w.eval(REGION_JS)
        .map_err(|e| format!("เริ่มโหมดลากกรอบไม่ได้ {e}"))
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RegionPick {
    pub text: String,
    pub links: Vec<String>,
    pub image_url: String,
}

/// ตรวจว่าผู้ใช้ลากกรอบเลือกส่วนบนหน้าต่าง WebView2 เสร็จหรือยัง
#[tauri::command]
pub fn jav_web_region_poll(app: AppHandle) -> Result<Option<RegionPick>, String> {
    if app.get_webview_window(WIN_LABEL).is_none() {
        return Ok(None);
    }
    let t = {
        let mut g = DOC_TITLE.lock_or_recover();
        if !g.starts_with(REGION_PREFIX) {
            return Ok(None);
        }
        std::mem::take(&mut *g)
    };
    let rest = t.strip_prefix(REGION_PREFIX).unwrap_or_default();
    let pick: RegionPick = serde_json::from_str(rest).map_err(|e| format!("อ่านผลลากกรอบไม่ได้ {e}"))?;
    Ok(Some(pick))
}

/// ซ่อน/ปิดหน้าต่าง WebView2
#[tauri::command]
pub fn jav_web_close(app: AppHandle) {
    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.hide();
    }
}

/// ล้างคุกกี้/เซสชันของหน้าต่าง WebView2
/// ปิดหน้าต่างแล้วรอให้โปรแกรมเว็บปล่อยไฟล์ ลองลบซ้ำทุก 250 ms นานสุด 6 วินาที ลบไม่ได้บอกผู้ใช้ ไม่จดว่าล้างแล้ว
/// (BUGS ข้อ 365.4 · เดิมปิดหน้าต่างแล้วลบทันที WebView2 ยังจับไฟล์ ลบไม่สำเร็จแต่คืนสำเร็จและจดว่าล้างแล้ว)
/// เป็นคำสั่ง async รอบนเธรดแยก หน้าต่างจะปิดได้ระหว่างรอ (คำสั่งแบบ sync รันบนเธรดหลัก รอแล้วหน้าต่างปิดไม่ได้)
#[tauri::command]
pub async fn jav_web_clear_profile(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.close();
    }
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เซสชันไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta")
        .join("webview_profile");
    let res = tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(6);
        loop {
            if !dir.exists() {
                return Ok(());
            }
            let err = match std::fs::remove_dir_all(&dir) {
                Ok(()) => return Ok(()),
                Err(e) => e,
            };
            if Instant::now() >= deadline {
                return Err(format!("ล้างคุกกี้ไม่สำเร็จ โปรแกรมเว็บยังใช้ไฟล์อยู่ ปิดโปรแกรมแล้วเปิดใหม่ แล้วกดล้างอีกครั้ง ({err})"));
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    match &res {
        Ok(()) => actlog::note("ล้างเซสชัน WebView2", "คลังหนังผู้ใหญ่"),
        Err(e) => actlog::note("ล้างเซสชัน WebView2 ไม่สำเร็จ", e),
    }
    res
}
