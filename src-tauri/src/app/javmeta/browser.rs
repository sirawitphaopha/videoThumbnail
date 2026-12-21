//! หน้าต่างเว็บแบบเบราว์เซอร์ (BUGS ข้อ 394.6 · 433.3 พี่กันสั่ง "เราขอที่ใส่ url มีปุ่มไปเเละย้อนกลับได้ เปิดเเทปใหม่ในนั้นได้ คือเอาพืเนฐานของเบราเซอร์มาเลย")
//! หน้าต่างเดียว `jav-web` แบ่งเป็นแถบบน (หน้าจอของโปรแกรม browser.html แท็บ ย้อนกลับ ไปข้างหน้า โหลดใหม่ ช่องใส่ลิงก์)
//! กับหน้าเว็บแท็บละหนึ่งตัว (`jav-tab-<n>`) วางใต้แถบ แท็บที่เลือกเท่านั้นที่เห็น · ใช้หลายหน้าเว็บในหน้าต่างเดียวของ Tauri (ตัวเลือก unstable)
//! 🔴 บน Windows สร้างหน้าเว็บย่อยจากคำสั่งแบบ sync หรือตัวรับเหตุการณ์แล้วค้าง (Tauri เขียนไว้ที่ add_child) ทุกคำสั่งที่สร้างแท็บเป็น async
//!    หน้าเว็บขอเปิดหน้าต่างใหม่ (ลิงก์ target=_blank) สร้างแท็บบนเธรดแยก
//! ล็อกโดเมนเดิมยังอยู่ หน้าเว็บพาไปเว็บอื่นเองไม่ได้ (กันโฆษณาพาไป) ยกเว้นเว็บที่ผู้ใช้พิมพ์ลิงก์ในช่องเอง
//! ห้ามใช้ unsafe / unwrap / expect

use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;
use tauri::webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl, Window, WindowEvent};

use crate::app::lock::LockExt;

use super::webview::{base_host, set_doc_title};
use super::webview_js::{AD_BLOCK_JS, REGION_PREFIX, TITLE_PREFIX};

pub(crate) const WIN_LABEL: &str = "jav-web";
const BAR_LABEL: &str = "jav-bar";
/// ความสูงแถบบน (แถวแท็บ 34 แถวปุ่มและช่องลิงก์ 43 แถวเครื่องมือของเรื่อง 42 เส้นล่าง 1) ต้องตรงกับ src/browser/BrowserBar.tsx (แถวเครื่องมือ BUGS ข้อ 584.12 เดิม 78)
const BAR_H: f64 = 120.0;
const EVENT: &str = "jav-browser";
/// บอกหน้าต่างโปรแกรมว่าหน้าต่างเว็บถูกปิดแล้ว (BUGS ข้อ 621) ใช้ชื่อเดียวกับ EV_WEB_CLOSED ฝั่งหน้าจอ
const EV_CLOSED: &str = "jav-web-closed";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TabInfo {
    pub label: String,
    pub title: String,
    pub url: String,
    pub loading: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub tabs: Vec<TabInfo>,
    pub active: String,
    /// ลิงก์ล่าสุดที่ล็อกโดเมนกัน แถบบนขึ้นป้ายให้กดอนุญาตหรือเปิดในเบราว์เซอร์จริง (AUDIT-2026-12-12 ข้อ 76)
    pub blocked: Option<super::browser_block::Blocked>,
}

struct Tabs {
    list: Vec<TabInfo>,
    active: String,
    next: u32,
    /// เว็บที่ผู้ใช้พิมพ์ลิงก์ไปเอง ปล่อยผ่านล็อกโดเมน
    allowed: Vec<String>,
}

static TABS: Mutex<Tabs> = Mutex::new(Tabs { list: Vec::new(), active: String::new(), next: 1, allowed: Vec::new() });

pub(super) fn profile_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เก็บเซสชันไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta")
        .join("webview_profile"))
}

fn host_ok(h: &str, base: &str) -> bool {
    !base.is_empty() && (h == base || h.ends_with(&format!(".{base}")))
}

/// ล็อกโดเมน เว็บที่เปิดจากรหัส เว็บที่ผู้ใช้พิมพ์เอง และ Cloudflare เท่านั้น
pub(super) fn nav_ok(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return url.as_str() == "about:blank";
    };
    // มีชื่อเว็บต้องเป็น http หรือ https · ftp://javdb.com เดิมผ่าน (Gemini ชี้ BUGS ข้อ 541)
    if !matches!(url.scheme(), "http" | "https") {
        return false;
    }
    let h = host.to_ascii_lowercase();
    let base = base_host();
    if base.is_empty() {
        return true;
    }
    host_ok(&h, &base)
        || h == "challenges.cloudflare.com"
        || h.ends_with(".cloudflare.com")
        || TABS.lock_or_recover().allowed.iter().any(|a| host_ok(&h, a))
}

/// จำเว็บที่อนุญาตเพิ่มเป็นชุด ไม่แทนที่ · เปิดอีกเว็บจากรหัสแล้วแท็บเดิมของเว็บแรกยังกดลิงก์ในหน้าได้
/// เดิมจำเว็บที่เปิดจากรหัสได้ทีละเว็บ แท็บเดิมกดลิงก์ไม่ไปเงียบ ๆ (AUDIT-2026-12-12 ข้อ 28 · BUGS ข้อ 450.1)
pub(super) fn allow_host(host: &str) {
    // ตัวเล็กก่อนแล้วตัด www. (WWW.JavDB.com เดิมตัดไม่ออก · Gemini ชี้ BUGS ข้อ 541)
    let low = host.trim().to_ascii_lowercase();
    let h = low.strip_prefix("www.").unwrap_or(&low).to_string();
    if h.is_empty() { return; }
    let mut t = TABS.lock_or_recover();
    if !t.allowed.contains(&h) { t.allowed.push(h); }
}

fn window(app: &AppHandle) -> Option<Window> {
    app.get_window(WIN_LABEL)
}

/// แท็บที่เลือกอยู่ ใช้อ่านทั้งหน้าและลากกรอบ
pub(super) fn active(app: &AppHandle) -> Option<Webview> {
    let label = TABS.lock_or_recover().active.clone();
    if label.is_empty() { None } else { app.get_webview(&label) }
}

pub(super) fn is_open(app: &AppHandle) -> bool {
    window(app).is_some()
}

pub(super) fn hide(app: &AppHandle) {
    if let Some(w) = window(app) {
        let _ = w.hide();
    }
}

pub(super) fn show(app: &AppHandle) {
    if let Some(w) = window(app) {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// ปิดหน้าต่างเว็บทันทีโดยไม่ผ่านเหตุการณ์ขอปิด ใช้ตอนหน้าต่างหลักปิด (AUDIT-2026-12-12 ข้อ 1 · BUGS ข้อ 436.1)
pub(crate) fn destroy(app: &AppHandle) {
    if let Some(w) = window(app) {
        let _ = w.destroy();
    }
}

pub(super) fn close(app: &AppHandle) {
    if let Some(w) = window(app) {
        let _ = w.close();
    }
}

pub(super) fn notify(app: &AppHandle) {
    let _ = app.emit_to(BAR_LABEL, EVENT, state());
}

fn state() -> BrowserState {
    let blocked = super::browser_block::current();
    let t = TABS.lock_or_recover();
    BrowserState { tabs: t.list.clone(), active: t.active.clone(), blocked }
}

fn logical_size(w: &Window) -> (f64, f64) {
    let scale = w.scale_factor().unwrap_or(1.0);
    w.inner_size()
        .map(|s| {
            let l = s.to_logical::<f64>(scale);
            (l.width, l.height)
        })
        .unwrap_or((1040.0, 780.0))
}

/// วางแถบบนเต็มความกว้าง หน้าเว็บทุกแท็บใต้แถบ (หน้าต่างเปลี่ยนขนาดแล้ววางใหม่ แถบสูงคงที่)
fn layout(app: &AppHandle) {
    let Some(w) = window(app) else { return };
    let (width, height) = logical_size(&w);
    if let Some(bar) = app.get_webview(BAR_LABEL) {
        let _ = bar.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = bar.set_size(LogicalSize::new(width, BAR_H));
    }
    let labels: Vec<String> = TABS.lock_or_recover().list.iter().map(|t| t.label.clone()).collect();
    for l in labels {
        if let Some(v) = app.get_webview(&l) {
            let _ = v.set_position(LogicalPosition::new(0.0, BAR_H));
            let _ = v.set_size(LogicalSize::new(width, (height - BAR_H).max(80.0)));
        }
    }
}

fn activate(app: &AppHandle, label: &str) {
    let labels: Vec<String> = {
        let mut t = TABS.lock_or_recover();
        if !t.list.iter().any(|x| x.label == label) {
            return;
        }
        t.active = label.to_string();
        t.list.iter().map(|x| x.label.clone()).collect()
    };
    for l in labels {
        if let Some(v) = app.get_webview(&l) {
            if l == label {
                let _ = v.show();
                let _ = v.set_focus();
            } else {
                let _ = v.hide();
            }
        }
    }
    notify(app);
}

fn update_tab(app: &AppHandle, label: &str, f: impl FnOnce(&mut TabInfo)) {
    {
        let mut t = TABS.lock_or_recover();
        if let Some(x) = t.list.iter_mut().find(|x| x.label == label) {
            f(x);
        }
    }
    notify(app);
}

/// เพิ่มแท็บใหม่ใต้แถบแล้วเลือกแท็บนั้น · เรียกจากเธรดที่ไม่ใช่เธรดหลักเท่านั้น
fn add_tab(app: &AppHandle, win: &Window, url: Url) -> Result<String, String> {
    // โฟลเดอร์โปรไฟล์ต้องได้ก่อนจดแท็บ ไม่งั้นแท็บผีค้างในรายการ (Gemini ชี้ BUGS ข้อ 541)
    let dir = profile_dir(app)?;
    let label = {
        let mut t = TABS.lock_or_recover();
        let l = format!("jav-tab-{}", t.next);
        t.next += 1;
        t.list.push(TabInfo { label: l.clone(), title: String::new(), url: url.to_string(), loading: true });
        l
    };
    let (a_new, a_title, a_load, a_nav) = (app.clone(), app.clone(), app.clone(), app.clone());
    let (l_new, l_nav) = (label.clone(), label.clone());
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(url))
        .data_directory(dir)
        // User-Agent ตัวเดียวกับ curl ของตัวดึง คุกกี้ cf_clearance ที่ได้จากหน้าต่างนี้จึงใช้กับตัวดึงได้ (AUDIT-2026-12-12 ข้อ 71)
        .user_agent(super::fetch::BROWSER_UA)
        .initialization_script(AD_BLOCK_JS)
        // ลิงก์ที่ขอเปิดหน้าต่างใหม่ เปิดเป็นแท็บในหน้าต่างนี้ · เว็บอื่นที่ไม่ผ่านล็อกโดเมน (ป๊อปอัปโฆษณา) ไม่เปิด แต่ขึ้นป้ายที่แถบบน (ข้อ 76)
        .on_new_window(move |u, _| {
            if super::browser_block::check(&a_new, &u, &l_new, true) {
                let a = a_new.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = new_tab_at(&a, Some(u)).await;
                });
            }
            NewWindowResponse::Deny
        })
        // ชื่อหน้าเว็บ ส่งต่อให้อ่านทั้งหน้ากับลากกรอบเฉพาะแท็บที่เลือก · ชื่อที่ใช้ส่งข้อมูลไม่เอาไปขึ้นแท็บ
        .on_document_title_changed(move |wv, title| {
            let label = wv.label().to_string();
            let is_active = TABS.lock_or_recover().active == label;
            if is_active {
                set_doc_title(title.clone());
            }
            if !title.starts_with(TITLE_PREFIX) && !title.starts_with(REGION_PREFIX) {
                update_tab(&a_title, &label, |x| x.title = title);
            }
        })
        .on_page_load(move |wv, p| {
            let label = wv.label().to_string();
            let url = p.url().to_string();
            let loading = p.event() == PageLoadEvent::Started;
            // หน้าโหลดเสร็จ จดคุกกี้ Cloudflare ของเว็บนั้นให้ตัวดึงอัตโนมัติ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
            if !loading {
                super::webcookie::capture(&a_load, wv.clone(), p.url().clone());
            }
            update_tab(&a_load, &label, |x| {
                x.url = url;
                x.loading = loading;
            });
        })
        // ล็อกโดเมน ลิงก์ที่ถูกกันขึ้นป้ายที่แถบบน ไม่กันเงียบ (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7)
        .on_navigation(move |u| super::browser_block::check(&a_nav, u, &l_nav, false));
    let (width, height) = logical_size(win);
    win.add_child(builder, LogicalPosition::new(0.0, BAR_H), LogicalSize::new(width, (height - BAR_H).max(80.0)))
        .map_err(|e| {
            TABS.lock_or_recover().list.retain(|x| x.label != label);
            format!("เปิดแท็บใหม่ไม่ได้ {e}")
        })?;
    activate(app, &label);
    Ok(label)
}

/// เปิดหน้าต่างเว็บ ยังไม่มีสร้างหน้าต่างพร้อมแถบบนกับแท็บแรก · มีแล้วพาแท็บที่เลือกไปลิงก์นี้
pub(super) async fn open(app: &AppHandle, url: Url, title: &str) -> Result<(), String> {
    if let Some(w) = window(app) {
        let _ = w.set_title(title);
        match active(app) {
            Some(v) => v.navigate(url).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"))?,
            None => {
                add_tab(app, &w, url)?;
            }
        }
        // เปิดอยู่บนจอแล้วเปลี่ยนแค่หน้า ไม่ดึงหน้าต่างขึ้นหน้าสุดทุกเรื่อง ดึงทีละหลายเรื่องจะได้ไม่เด้งใส่จอ (BUGS ข้อ 934)
        let on_screen = w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false);
        if !on_screen {
            show(app);
        }
        return Ok(());
    }
    let w = Window::builder(app, WIN_LABEL)
        .title(title)
        .inner_size(1040.0, 780.0)
        .min_inner_size(560.0, 360.0)
        .build()
        .map_err(|e| format!("สร้างหน้าต่างเว็บไม่ได้ {e}"))?;
    {
        let mut t = TABS.lock_or_recover();
        t.list.clear();
        t.active.clear();
    }
    let (width, _) = logical_size(&w);
    w.add_child(
        WebviewBuilder::new(BAR_LABEL, WebviewUrl::App("browser.html".into())),
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(width, BAR_H),
    )
    .map_err(|e| {
        // สร้างแถบไม่ได้ ไม่ทิ้งหน้าต่างเปล่าค้าง (Gemini ชี้ BUGS ข้อ 541)
        let _ = w.destroy();
        format!("สร้างแถบเบราว์เซอร์ไม่ได้ {e}")
    })?;
    let app_ev = app.clone();
    w.on_window_event(move |e| match e {
        WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. } => layout(&app_ev),
        WindowEvent::Destroyed => {
            {
                let mut t = TABS.lock_or_recover();
                t.list.clear();
                t.active.clear();
            }
            // ป้ายลิงก์ถูกกันของรอบนี้ไม่ค้างไปรอบหน้า (Gemini ชี้ BUGS ข้อ 541)
            super::browser_block::clear();
            let _ = app_ev.emit(EV_CLOSED, ());
        }
        _ => {}
    });
    if let Err(e) = add_tab(app, &w, url) {
        let _ = w.destroy();
        return Err(e);
    }
    Ok(())
}

pub(super) async fn new_tab_at(app: &AppHandle, url: Option<Url>) -> Result<String, String> {
    let w = window(app).ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ".to_string())?;
    let url = match url {
        Some(u) => u,
        None => {
            let base = base_host();
            let s = if base.is_empty() { "about:blank".to_string() } else { format!("https://www.{}/", base.trim_start_matches("www.")) };
            s.parse().map_err(|e| format!("ลิงก์ไม่ถูกต้อง {e}"))?
        }
    };
    add_tab(app, &w, url)
}

/// ข้อความในช่องลิงก์เป็นลิงก์ ไม่มี https:// เติมให้ · จดเว็บนั้นว่าผู้ใช้ไปเอง ปล่อยผ่านล็อกโดเมน
fn typed_url(input: &str) -> Result<Url, String> {
    let s = input.trim();
    if s.is_empty() {
        return Err("พิมพ์ลิงก์ก่อน".into());
    }
    let full = if s.contains("://") || s == "about:blank" { s.to_string() } else { format!("https://{s}") };
    let url: Url = full.parse().map_err(|_| format!("ลิงก์ไม่ถูกต้อง {s}"))?;
    // about เปิดได้เฉพาะหน้าเปล่า (Gemini ชี้ BUGS ข้อ 541)
    if !(matches!(url.scheme(), "https" | "http") || url.as_str() == "about:blank") {
        return Err("เปิดได้เฉพาะลิงก์ http กับ https".into());
    }
    Ok(url)
}

/// จดเว็บที่พิมพ์ให้อนุญาต หลังเปิดได้จริงแล้ว (เดิมจดตั้งแต่อ่านลิงก์ แม้ไม่มีแท็บให้เปิด · Gemini ชี้ BUGS ข้อ 541)
fn allow_typed(url: &Url) {
    if let Some(h) = url.host_str() {
        allow_host(h);
    }
}

#[tauri::command]
pub async fn jav_browser_state() -> BrowserState {
    state()
}

#[tauri::command]
pub async fn jav_browser_go(app: AppHandle, url: String) -> Result<(), String> {
    let u = typed_url(&url)?;
    let v = active(&app).ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?;
    allow_typed(&u);
    v.navigate(u).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"))
}

#[tauri::command]
pub async fn jav_browser_back(app: AppHandle) -> Result<(), String> {
    let v = active(&app).ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?;
    v.eval("history.back()").map_err(|e| format!("ย้อนกลับไม่ได้ {e}"))
}

#[tauri::command]
pub async fn jav_browser_forward(app: AppHandle) -> Result<(), String> {
    let v = active(&app).ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?;
    v.eval("history.forward()").map_err(|e| format!("ไปข้างหน้าไม่ได้ {e}"))
}

#[tauri::command]
pub async fn jav_browser_reload(app: AppHandle) -> Result<(), String> {
    let v = active(&app).ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?;
    v.reload().map_err(|e| format!("โหลดใหม่ไม่ได้ {e}"))
}

/// แท็บใหม่ ไม่ใส่ลิงก์เปิดหน้าแรกของเว็บที่ใช้อยู่
#[tauri::command]
pub async fn jav_browser_new_tab(app: AppHandle, url: Option<String>) -> Result<String, String> {
    let u = match url.filter(|s| !s.trim().is_empty()) {
        Some(s) => Some(typed_url(&s)?),
        None => None,
    };
    if window(&app).is_none() {
        return Err("ยังไม่ได้เปิดหน้าต่างเว็บ".into());
    }
    if let Some(u) = &u { allow_typed(u); }
    new_tab_at(&app, u).await
}

#[tauri::command]
pub async fn jav_browser_switch(app: AppHandle, label: String) {
    activate(&app, &label);
}

/// ปิดแท็บ เลือกแท็บข้างกันแทน · แท็บสุดท้ายปิดแล้วปิดหน้าต่างเว็บทั้งบาน (ไม่มีแท็บเหลือให้ซ่อน · คอมเมนต์เดิมเขียนว่าซ่อน ไม่ตรงโค้ด Gemini ชี้ BUGS ข้อ 541)
#[tauri::command]
pub async fn jav_browser_close_tab(app: AppHandle, label: String) {
    let next = {
        let mut t = TABS.lock_or_recover();
        let Some(i) = t.list.iter().position(|x| x.label == label) else { return };
        t.list.remove(i);
        if t.active == label {
            t.active.clear();
            t.list.get(i).or_else(|| t.list.last()).map(|x| x.label.clone())
        } else {
            None
        }
    };
    super::browser_block::forget_tab(&label);
    if let Some(v) = app.get_webview(&label) {
        let _ = v.close();
    }
    match next {
        Some(l) => activate(&app, &l),
        None if TABS.lock_or_recover().list.is_empty() => close(&app),
        None => notify(&app),
    }
}

#[cfg(test)]
#[path = "browser_tests.rs"]
mod tests;
