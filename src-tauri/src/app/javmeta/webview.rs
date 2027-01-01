//! หน้าต่าง WebView2 สำหรับให้ผู้ใช้เปิดเว็บหนังผู้ใหญ่และกดยืนยันด้วยตัวเอง (บล็อกป๊อปอัป/โฆษณา + ล็อกโดเมน + จำคุกกี้)
//! ห้ามใช้ unsafe / unwrap / expect

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::AppHandle;

use crate::app::actlog;
use crate::app::lock::LockExt;

use super::fields::{by_language, without_code};
use super::{Actress, JavMeta, names};

// หน้าต่างเว็บเป็นแบบเบราว์เซอร์ แถบบนกับหลายแท็บ อยู่ browser.rs (BUGS ข้อ 394.6)
use super::browser;
// สคริปต์ที่ฝังในหน้าเว็บ (ลากกรอบ บล็อกโฆษณา อ่านทั้งหน้า) แยกไป webview_js.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 430)
use super::webview_js::{GRAB_JS, REGION_JS, REGION_PREFIX, TITLE_PREFIX};
use super::webview_title as titles;

#[derive(Default)]
struct WebTarget {
    movie_id: String,
    code: String,
    base_host: String,
}

static WEB_TARGET: Mutex<Option<WebTarget>> = Mutex::new(None);
/// แท็บที่กำลังลากกรอบ ผลลากกรอบอ่านจากแท็บนี้แม้ผู้ใช้สลับแท็บระหว่างลาก (BUGS ข้อ 968)
static REGION_TAB: Mutex<String> = Mutex::new(String::new());

/// เว็บที่เปิดจากรหัสล่าสุด ใช้ล็อกโดเมนของหน้าต่างเว็บ
pub(super) fn base_host() -> String {
    WEB_TARGET
        .lock_or_recover()
        .as_ref()
        .map(|t| t.base_host.clone())
        .unwrap_or_default()
}

/// รันสคริปต์ในแท็บที่เลือกของหน้าต่างเว็บ สคริปต์ตั้ง document.title เป็น TITLE_PREFIX ตามด้วยผล แล้วรอผลไม่เกิน 3 วินาที
/// ใช้ทางเดียวกับปุ่มอ่านทั้งหน้า (ประวัตินักแสดงจาก minnano-av BUGS ข้อ 584.94)
pub(super) async fn eval_for_title(
    app: &AppHandle,
    tab: Option<&str>,
    js: &str,
) -> Result<String, String> {
    eval_in(&tab_of(app, tab)?, js).await
}

/// แท็บของงานที่ขออ่าน ไม่บอกงานคือแท็บที่เลือกอยู่ (BUGS ข้อ 968)
pub(super) fn tab_of(app: &AppHandle, tab: Option<&str>) -> Result<tauri::Webview, String> {
    browser::tab_for(app, tab).ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ".to_string())
}

/// แบบเดียวกับ eval_for_title กับแท็บที่ถืออยู่ · อ่านหลายท่อนต้องเป็นแท็บเดิมตลอด
pub(super) async fn eval_in(w: &tauri::Webview, js: &str) -> Result<String, String> {
    let label = w.label().to_string();
    titles::clear(&label);
    w.eval(js)
        .map_err(|e| format!("อ่านข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;
    let got: Option<String> = tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(3);
        while Instant::now() < deadline {
            if let Some(t) = titles::take(&label, TITLE_PREFIX) {
                return Some(t);
            }
            std::thread::sleep(Duration::from_millis(80));
        }
        None
    })
    .await
    .map_err(|e| e.to_string())?;
    got.ok_or_else(|| "อ่านข้อมูลไม่ทัน รอหน้าเว็บโหลดเสร็จแล้วกดอีกครั้ง".to_string())
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct GrabPayload {
    blocked: String,
    code: String,
    title_orig: String,
    release_date: String,
    /// ข้อความตามหน้าเว็บ เช่น 120分鐘 แปลงเป็นนาทีตอนรับ (BUGS ข้อ 987.8)
    runtime: String,
    studio: String,
    label: String,
    series: String,
    director: String,
    actresses: Vec<String>,
    /// ชื่ออื่นของนักแสดงแต่ละคน ชื่อหลัก -> ชื่ออื่น (BUGS ข้อ 395 JavLibrary)
    actress_aliases: std::collections::BTreeMap<String, Vec<String>>,
    tags: Vec<String>,
    cover_url: String,
    source: String,
}

pub(super) fn site_url(site: &str, code: &str) -> Result<(String, &'static str), String> {
    // minnano-av ค้นด้วยชื่อนักแสดง ไม่ใช่รหัสหนัง ไม่แปลงเป็นตัวใหญ่ ผ่านด่าน Cloudflare ครั้งหนึ่งตัวดึงประวัติใช้คุกกี้ต่อ (BUGS ข้อ 584.94)
    if site == "minnano" {
        let n = code.trim();
        if n.is_empty() {
            return Err("กรุณาระบุชื่อนักแสดงก่อนเปิดเว็บ".into());
        }
        return Ok((
            format!(
                "https://www.minnano-av.com/search_result.php?search_scope=actress&search_word={}",
                super::fetch::url_part(n)
            ),
            "minnano-av.com",
        ));
    }
    let c = code.trim().to_ascii_uppercase();
    if c.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนเปิดเว็บ".into());
    }
    // เข้ารหัสก่อนต่อลิงก์ รหัสมีวรรคไม่ทำลิงก์พัง (Gemini ชี้ BUGS ข้อ 538)
    let c = super::fetch::url_part(&c);
    match site {
        "javbus" => Ok((format!("https://www.javbus.com/{c}"), "javbus.com")),
        "javlibrary" => Ok((
            format!("https://www.javlibrary.com/en/vl_searchbyid.php?keyword={c}"),
            "javlibrary.com",
        )),
        "javdb" => Ok((
            format!("https://javdb.com/search?q={c}&f=all&locale=en"),
            "javdb.com",
        )),
        _ => Err("ไม่รู้จักเว็บที่เลือก".into()),
    }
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
    let parsed_url: tauri::Url = url_str.parse().map_err(|e| format!("ลิงก์เว็บไม่ถูกต้อง {e}"))?;

    {
        let mut g = WEB_TARGET.lock_or_recover();
        *g = Some(WebTarget {
            movie_id,
            code: code.trim().to_ascii_uppercase(),
            base_host: base_host.to_string(),
        });
    }
    browser::allow_host(base_host);

    // หน้าต่างเบราว์เซอร์ แท็บที่เลือกไปหน้านี้ ยังไม่เปิดก็สร้างพร้อมแถบบน (BUGS ข้อ 394.6)
    // งานของเว็บนี้ใช้แท็บของตัวเองเมื่อเปิดค่าตั้งแยกแท็บ (BUGS ข้อ 968)
    browser::open(
        &app,
        parsed_url,
        &format!("Medikammer {}", code.trim().to_ascii_uppercase()),
        &site,
    )
    .await
}

/// อ่านข้อมูลหนังจากหน้าที่เปิดอยู่ในหน้าต่าง WebView2 แล้วส่งกลับให้หน้าจอตรวจก่อนบันทึก (BUGS ข้อ 638)
#[tauri::command]
pub async fn jav_web_grab(
    app: AppHandle,
    movie_id: Option<String>,
    code: Option<String>,
    tab: Option<String>,
) -> Result<JavMeta, String> {
    let w = tab_of(&app, tab.as_deref()).map_err(|e| format!("{e} กด “เปิดหน้าต่างเว็บ” ก่อน"))?;
    // ทางเดียวกับอ่านประวัติและอ่านทั้งหน้า รอผลบนเธรดแยก อ่านเฉพาะแท็บของงานนี้ (BUGS ข้อ 968)
    let head = eval_in(&w, GRAB_JS).await?;
    let got = super::webview_html::left_in_page(&w, &head).await?;
    let p: GrabPayload =
        serde_json::from_str(&got.html).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;

    if !p.blocked.is_empty() {
        return Err(p.blocked);
    }

    // เรื่องที่จะบันทึกมาจากกล่องที่กดปุ่ม ไม่ใช่ค่ากลางเรื่องล่าสุดที่กดเปิดเว็บ (AUDIT-2026-12-12 ข้อ 2 · BUGS ข้อ 436.2)
    // ไม่ส่งมาค่อยใช้ค่ากลางแบบเดิม
    let target = match movie_id.filter(|m| !m.trim().is_empty()) {
        Some(m) => {
            let c = code
                .map(|c| c.trim().to_ascii_uppercase())
                .filter(|c| !c.is_empty());
            // ใช้รหัสของหน้าต่างเว็บเฉพาะตอนเป็นเรื่องเดียวกัน ไม่เอารหัสของเรื่องที่เปิดไว้ก่อนมาเทียบ (Gemini ชี้ BUGS ข้อ 538)
            let fallback = WEB_TARGET
                .lock_or_recover()
                .as_ref()
                .filter(|t| t.movie_id == m)
                .map(|t| t.code.clone())
                .unwrap_or_default();
            (m, c.unwrap_or(fallback))
        }
        None => {
            let g = WEB_TARGET.lock_or_recover();
            g.as_ref()
                .map(|t| (t.movie_id.clone(), t.code.clone()))
                .unwrap_or_default()
        }
    };
    if target.0.is_empty() {
        return Err("ไม่พบรหัสเรื่องอ้างอิง".into());
    }
    // หน้าเว็บเป็นคนละเรื่องกับที่ขอ ไม่บันทึก หน้าต่างเว็บมีแท็บกับช่องลิงก์ เดินไปหน้าของเรื่องอื่นได้ง่าย
    if let Some(e) = code_mismatch(&p.code, &target.1) {
        return Err(e);
    }

    let code = if p.code.trim().is_empty() {
        target.1
    } else {
        p.code.trim().to_ascii_uppercase()
    };
    let (title_orig, title_en) = by_language(without_code(&p.title_orig, &code));

    if title_orig.is_empty() && title_en.is_empty() && p.studio.is_empty() && p.actresses.is_empty()
    {
        return Err("ยังไม่พบข้อมูลหนังบนหน้านี้ (ลองกดเข้าไปหน้ารายละเอียดหนังก่อน)".into());
    }

    let actresses = p
        .actresses
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .map(|raw| {
            // ชื่อตัดช่องว่าง ชื่ออื่นหาด้วยชื่อเดิมก่อนตัด (Gemini ชี้ BUGS ข้อ 538)
            let aliases = p
                .actress_aliases
                .get(&raw)
                .or_else(|| p.actress_aliases.get(raw.trim()))
                .cloned()
                .unwrap_or_default();
            let name = raw.trim().to_string();
            // ชื่อมีขีดเสียงยาว Satō Shiori ยังเป็นอักษรโรมัน (Gemini ชุดแรก BUGS ข้อ 588.2)
            let is_ascii = super::names_split::fold_macrons(&name).is_ascii();
            Actress {
                name: name.clone(),
                romaji: if is_ascii {
                    name.clone()
                } else {
                    String::new()
                },
                kanji: if is_ascii { String::new() } else { name },
                aliases,
                ..Default::default()
            }
        })
        .collect();

    let mut meta = JavMeta {
        movie_id: target.0,
        code: code.clone(),
        title_orig,
        title_en,
        release_date: p.release_date,
        runtime: super::fields::minutes_of(&p.runtime),
        studio: p.studio,
        label: p.label,
        series: p.series,
        director: p.director,
        actresses,
        tags: p.tags,
        cover_url: p.cover_url,
        source: if p.source.is_empty() {
            "WebView".into()
        } else {
            p.source
        },
        updated_at: String::new(),
        ..Default::default()
    };

    // เก็บของเว็บนี้แยกไว้เทียบกับเว็บอื่น พร้อมหน้าเว็บ ก่อนจัดชื่อ · เก็บหน้าไม่ได้ยังเก็บข้อมูลที่อ่านแล้ว (BUGS ข้อ 987.5)
    if !code.is_empty() && meta.source != "WebView" {
        let gz = super::webview_pack::page_gz(&app, tab.as_deref()).await;
        if let Err(e) = &gz {
            actlog::note("เก็บหน้าเว็บไม่ได้", &format!("{code} {e}"));
        }
        super::site_cmd::keep_web(&app, &meta, gz.ok());
    }

    // ส่งค่าดิบจากหน้าเว็บกลับไปก่อน หน้าจอจะเทียบกับข้อมูลเดิมแล้วเตือนถ้าจะเขียนทับ (BUGS ข้อ 638)
    // เดิม fill_empty กับข้อมูลเดิมแล้วบันทึกทันที ทำให้หน้าจอเทียบค่าที่เว็บให้จริงไม่ได้
    names::fix(&app, &mut meta);
    // แทนคำเซ็นเซอร์แบบเดียวกับฝั่งดึงอัตโนมัติ (Gemini ชี้ BUGS ข้อ 538)
    super::uncensor::fix(&mut meta);
    actlog::note("อ่านข้อมูลจากหน้าต่างเว็บ", &format!("{code} ← {}", meta.source));
    // อ่านเสร็จไม่ซ่อนหน้าต่าง ดึงทีละหลายเรื่องหน้าต่างจะได้ไม่เปิดปิดทุกเรื่อง หน้าจอที่อยากซ่อนเรียก jav_web_close เอง (BUGS ข้อ 934)
    Ok(meta)
}

/// รหัสบนหน้าเว็บไม่ตรงกับรหัสที่ขอ คืนข้อความบอกผู้ใช้ · หน้าที่ไม่บอกรหัส หรือไม่รู้รหัสที่ขอ ปล่อยผ่าน (AUDIT-2026-12-12 ข้อ 2)
pub(super) fn code_mismatch(page: &str, want: &str) -> Option<String> {
    let (page, want) = (page.trim(), want.trim());
    if page.is_empty() || want.is_empty() || crate::media::javcode::same_code(page, want) {
        return None;
    }
    Some(format!(
        "หน้าเว็บนี้เป็นเรื่อง {} ไม่ใช่ {} จึงไม่ได้บันทึก เปิดหน้าของ {} ก่อนแล้วกดอ่านทั้งหน้าอีกครั้ง",
        page.to_ascii_uppercase(),
        want.to_ascii_uppercase(),
        want.to_ascii_uppercase()
    ))
}

/// เริ่มโหมดลากกรอบเลือกส่วนบนหน้าต่าง WebView2 (เหมือนแคปภาพ)
#[tauri::command]
pub async fn jav_web_region_start(app: AppHandle) -> Result<(), String> {
    let w = browser::active(&app)
        .ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ กด “เปิดหน้าต่างเว็บ” ก่อน".to_string())?;
    browser::show(&app);
    let _ = w.set_focus();
    // ล้างค่าที่ค้างจากรอบก่อน ตัวตรวจผลลากกรอบจะได้ไม่อ่านค่าเก่า (Gemini ชี้ BUGS ข้อ 538)
    titles::clear(w.label());
    *REGION_TAB.lock_or_recover() = w.label().to_string();
    w.eval(REGION_JS)
        .map_err(|e| format!("เริ่มโหมดลากกรอบไม่ได้ {e}"))
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RegionPick {
    pub text: String,
    pub links: Vec<String>,
    pub image_url: String,
    /// ผู้ใช้กด Esc หรือลากกรอบเล็กเกิน · หน้าจอหยุดรอ (AUDIT-2026-12-12 ข้อ 31 · BUGS ข้อ 450.4)
    pub cancel: bool,
}

/// ตรวจว่าผู้ใช้ลากกรอบเลือกส่วนบนหน้าต่าง WebView2 เสร็จหรือยัง
#[tauri::command]
pub async fn jav_web_region_poll(app: AppHandle) -> Result<Option<RegionPick>, String> {
    // ปิดหน้าต่างเว็บระหว่างลากกรอบ บอกหน้าจอให้เลิกรอ เดิมรอไม่จบ (Gemini ชุดแรก BUGS ข้อ 588.2)
    if !browser::is_open(&app) {
        return Ok(Some(RegionPick {
            cancel: true,
            ..Default::default()
        }));
    }
    let label = REGION_TAB.lock_or_recover().clone();
    let Some(rest) = titles::take(&label, REGION_PREFIX) else {
        return Ok(None);
    };
    if serde_json::from_str::<RegionPick>(&rest).is_ok_and(|p| p.cancel) {
        return Ok(Some(RegionPick {
            cancel: true,
            ..Default::default()
        }));
    }
    let w = tauri::Manager::get_webview(&app, &label).ok_or("แท็บที่ลากกรอบถูกปิดไปแล้ว")?;
    let got = super::webview_html::left_in_page(&w, &rest).await?;
    serde_json::from_str(&got.html)
        .map(Some)
        .map_err(|e| format!("อ่านผลลากกรอบไม่ได้ {e}"))
}

/// ซ่อน/ปิดหน้าต่าง WebView2
#[tauri::command]
pub fn jav_web_close(app: AppHandle) {
    browser::hide(&app);
}

/// ล้างคุกกี้/เซสชันของหน้าต่าง WebView2
/// ปิดหน้าต่างแล้วรอให้โปรแกรมเว็บปล่อยไฟล์ ลองลบซ้ำทุก 250 ms นานสุด 6 วินาที ลบไม่ได้บอกผู้ใช้ ไม่จดว่าล้างแล้ว
/// (BUGS ข้อ 365.4 · เดิมปิดหน้าต่างแล้วลบทันที WebView2 ยังจับไฟล์ ลบไม่สำเร็จแต่คืนสำเร็จและจดว่าล้างแล้ว)
/// เป็นคำสั่ง async รอบนเธรดแยก หน้าต่างจะปิดได้ระหว่างรอ (คำสั่งแบบ sync รันบนเธรดหลัก รอแล้วหน้าต่างปิดไม่ได้)
#[tauri::command]
pub async fn jav_web_clear_profile(app: AppHandle) -> Result<(), String> {
    browser::close(&app);
    // คุกกี้ Cloudflare ที่จดให้ตัวดึงอัตโนมัติ ล้างพร้อมกัน (AUDIT-2026-12-12 ข้อ 71)
    super::webcookie::delete_file(&app);
    let dir = browser::profile_dir(&app)?;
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
                return Err(format!(
                    "ล้างคุกกี้ไม่สำเร็จ โปรแกรมเว็บยังใช้ไฟล์อยู่ ปิดโปรแกรมแล้วเปิดใหม่ แล้วกดล้างอีกครั้ง ({err})"
                ));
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
