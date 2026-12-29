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
use tauri::webview::WebviewBuilder;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl, Window,
    WindowEvent,
};

use crate::app::lock::LockExt;
use crate::app::webview_args::WEBVIEW_ARGS;

use super::browser_tab::add_tab;
use super::webview::base_host;
use super::webview_title;

pub(crate) const WIN_LABEL: &str = "jav-web";
const BAR_LABEL: &str = "jav-bar";
/// ความสูงแถบบน (แถวแท็บ 34 แถวปุ่มและช่องลิงก์ 43 แถวเครื่องมือของเรื่อง 42 เส้นล่าง 1) ต้องตรงกับ src/browser/BrowserBar.tsx (แถวเครื่องมือ BUGS ข้อ 584.12 เดิม 78)
pub(super) const BAR_H: f64 = 120.0;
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
    /// งานที่แท็บนี้เป็นของ เช่น javlibrary minnano ว่างคือแท็บทั่วไปที่ผู้ใช้เปิดเอง (BUGS ข้อ 968)
    pub job: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserState {
    pub tabs: Vec<TabInfo>,
    pub active: String,
    /// ลิงก์ล่าสุดที่ล็อกโดเมนกัน แถบบนขึ้นป้ายให้กดอนุญาตหรือเปิดในเบราว์เซอร์จริง (AUDIT-2026-12-12 ข้อ 76)
    pub blocked: Option<super::browser_block::Blocked>,
}

pub(super) struct Tabs {
    pub(super) list: Vec<TabInfo>,
    pub(super) active: String,
    pub(super) next: u32,
    /// เว็บที่ผู้ใช้พิมพ์ลิงก์ไปเอง ปล่อยผ่านล็อกโดเมน
    allowed: Vec<String>,
}

pub(super) static TABS: Mutex<Tabs> = Mutex::new(Tabs {
    list: Vec::new(),
    active: String::new(),
    next: 1,
    allowed: Vec::new(),
});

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
        || TABS
            .lock_or_recover()
            .allowed
            .iter()
            .any(|a| host_ok(&h, a))
}

/// จำเว็บที่อนุญาตเพิ่มเป็นชุด ไม่แทนที่ · เปิดอีกเว็บจากรหัสแล้วแท็บเดิมของเว็บแรกยังกดลิงก์ในหน้าได้
/// เดิมจำเว็บที่เปิดจากรหัสได้ทีละเว็บ แท็บเดิมกดลิงก์ไม่ไปเงียบ ๆ (AUDIT-2026-12-12 ข้อ 28 · BUGS ข้อ 450.1)
pub(super) fn allow_host(host: &str) {
    // ตัวเล็กก่อนแล้วตัด www. (WWW.JavDB.com เดิมตัดไม่ออก · Gemini ชี้ BUGS ข้อ 541)
    let low = host.trim().to_ascii_lowercase();
    let h = low.strip_prefix("www.").unwrap_or(&low).to_string();
    if h.is_empty() {
        return;
    }
    let mut t = TABS.lock_or_recover();
    if !t.allowed.contains(&h) {
        t.allowed.push(h);
    }
}

pub(super) fn window(app: &AppHandle) -> Option<Window> {
    app.get_window(WIN_LABEL)
}

/// แท็บที่เลือกอยู่ ใช้อ่านทั้งหน้าและลากกรอบ
pub(super) fn active(app: &AppHandle) -> Option<Webview> {
    let label = TABS.lock_or_recover().active.clone();
    if label.is_empty() {
        None
    } else {
        app.get_webview(&label)
    }
}

/// ป้ายของแท็บที่เป็นของงานนี้ งานว่างหรือยังไม่มีแท็บคืน None (BUGS ข้อ 968)
fn job_label(list: &[TabInfo], job: &str) -> Option<String> {
    if job.is_empty() {
        return None;
    }
    list.iter().find(|t| t.job == job).map(|t| t.label.clone())
}

/// แท็บของงานนี้ ไม่บอกงานหรืองานนั้นยังไม่มีแท็บ ใช้แท็บที่เลือกอยู่ (BUGS ข้อ 968)
pub(super) fn tab_for(app: &AppHandle, job: Option<&str>) -> Option<Webview> {
    let own = job_label(&TABS.lock_or_recover().list, job.unwrap_or_default());
    own.and_then(|l| app.get_webview(&l))
        .or_else(|| active(app))
}

/// ค่าตั้งแยกแท็บตามงาน (ตั้งต้นเปิด)
fn per_job(app: &AppHandle) -> bool {
    app.state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .jav_web_tab_per_job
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

pub(super) fn state() -> BrowserState {
    let blocked = super::browser_block::current();
    let t = TABS.lock_or_recover();
    BrowserState {
        tabs: t.list.clone(),
        active: t.active.clone(),
        blocked,
    }
}

pub(super) fn logical_size(w: &Window) -> (f64, f64) {
    let scale = w.scale_factor().unwrap_or(1.0);
    w.inner_size().map_or((1040.0, 780.0), |s| {
        let l = s.to_logical::<f64>(scale);
        (l.width, l.height)
    })
}

/// วางแถบบนเต็มความกว้าง หน้าเว็บทุกแท็บใต้แถบ (หน้าต่างเปลี่ยนขนาดแล้ววางใหม่ แถบสูงคงที่)
fn layout(app: &AppHandle) {
    let Some(w) = window(app) else { return };
    let (width, height) = logical_size(&w);
    if let Some(bar) = app.get_webview(BAR_LABEL) {
        let _ = bar.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = bar.set_size(LogicalSize::new(width, BAR_H));
    }
    let labels: Vec<String> = TABS
        .lock_or_recover()
        .list
        .iter()
        .map(|t| t.label.clone())
        .collect();
    for l in labels {
        if let Some(v) = app.get_webview(&l) {
            let _ = v.set_position(LogicalPosition::new(0.0, BAR_H));
            let _ = v.set_size(LogicalSize::new(width, (height - BAR_H).max(80.0)));
        }
    }
}

pub(super) fn activate(app: &AppHandle, label: &str) {
    switch_to(app, label, true);
}

/// เลือกแท็บโดยไม่ดึงโฟกัส ใช้ตอนงานดึงพาแท็บของตัวเองไปหน้าใหม่ ไม่แย่งแป้นพิมพ์จากหน้าต่างอื่น (BUGS ข้อ 968)
fn show_tab(app: &AppHandle, label: &str) {
    switch_to(app, label, false);
}

fn switch_to(app: &AppHandle, label: &str, focus: bool) {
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
                if focus {
                    let _ = v.set_focus();
                }
            } else {
                let _ = v.hide();
            }
        }
    }
    notify(app);
}

pub(super) fn update_tab(app: &AppHandle, label: &str, f: impl FnOnce(&mut TabInfo)) {
    {
        let mut t = TABS.lock_or_recover();
        if let Some(x) = t.list.iter_mut().find(|x| x.label == label) {
            f(x);
        }
    }
    notify(app);
}

/// เปิดหน้าต่างเว็บ ยังไม่มีสร้างหน้าต่างพร้อมแถบบนกับแท็บแรก · มีแล้วพาแท็บที่เลือกไปลิงก์นี้
pub(super) async fn open(app: &AppHandle, url: Url, title: &str, job: &str) -> Result<(), String> {
    let job = if per_job(app) { job } else { "" };
    if let Some(w) = window(app) {
        let _ = w.set_title(title);
        let own = job_label(&TABS.lock_or_recover().list, job);
        match own {
            // แท็บของงานนี้มีแล้ว พาไปหน้าใหม่แล้วเลือกแท็บนั้นโดยไม่ดึงโฟกัส (BUGS ข้อ 968)
            Some(l) => {
                let v = app
                    .get_webview(&l)
                    .ok_or_else(|| "แท็บของงานนี้ถูกปิดไปแล้ว".to_string())?;
                v.navigate(url).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"))?;
                show_tab(app, &l);
            }
            // งานที่ยังไม่มีแท็บ เปิดแท็บใหม่ของงานนั้น แท็บเดิมของงานอื่นอยู่ต่อ
            None if !job.is_empty() => {
                add_tab(app, &w, url, job)?;
            }
            None => match active(app) {
                Some(v) => v.navigate(url).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"))?,
                None => {
                    add_tab(app, &w, url, "")?;
                }
            },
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
        WebviewBuilder::new(BAR_LABEL, WebviewUrl::App("browser.html".into()))
            .additional_browser_args(WEBVIEW_ARGS),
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
    if let Err(e) = add_tab(app, &w, url, job) {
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
            let s = if base.is_empty() {
                "about:blank".to_string()
            } else {
                format!("https://www.{}/", base.trim_start_matches("www."))
            };
            s.parse().map_err(|e| format!("ลิงก์ไม่ถูกต้อง {e}"))?
        }
    };
    add_tab(app, &w, url, "")
}

/// ปิดแท็บ เลือกแท็บข้างกันแทน · แท็บสุดท้ายปิดแล้วปิดหน้าต่างเว็บทั้งบาน (ไม่มีแท็บเหลือให้ซ่อน · คอมเมนต์เดิมเขียนว่าซ่อน ไม่ตรงโค้ด Gemini ชี้ BUGS ข้อ 541)
#[tauri::command]
pub async fn jav_browser_close_tab(app: AppHandle, label: String) {
    let next = {
        let mut t = TABS.lock_or_recover();
        let Some(i) = t.list.iter().position(|x| x.label == label) else {
            return;
        };
        t.list.remove(i);
        if t.active == label {
            t.active.clear();
            t.list
                .get(i)
                .or_else(|| t.list.last())
                .map(|x| x.label.clone())
        } else {
            None
        }
    };
    super::browser_block::forget_tab(&label);
    webview_title::forget(&label);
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
