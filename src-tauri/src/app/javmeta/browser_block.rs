//! ลิงก์ที่ล็อกโดเมนกันไว้ บอกที่แถบบนของหน้าต่างเว็บ ให้กดอนุญาตหรือเปิดในเบราว์เซอร์จริงได้
//! (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7 พี่กันตอบ "เอา")
//! เดิมล็อกโดเมนใน browser.rs กันลิงก์ไปเว็บอื่นเงียบ ๆ ผู้ใช้กดลิงก์แล้วไม่ไปโดยไม่รู้ว่าทำไม
//! แบบเดียวกับเบราว์เซอร์ทั่วไปที่ขึ้นป้ายป๊อปอัปถูกกันแล้วให้กดอนุญาต
//! ห้ามใช้ unsafe / unwrap / expect

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Url};
use tauri_plugin_opener::OpenerExt;

use crate::app::lock::LockExt;

use super::browser::{active, allow_host, nav_ok, new_tab_at, notify};

/// ลิงก์ล่าสุดที่ถูกกัน · popup คือหน้าเว็บขอเปิดหน้าต่างใหม่ (ลิงก์ target=_blank) อนุญาตแล้วเปิดเป็นแท็บใหม่
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Blocked {
    pub url: String,
    pub host: String,
    pub tab: String,
    pub popup: bool,
}

static BLOCKED: Mutex<Option<Blocked>> = Mutex::new(None);

pub(super) fn current() -> Option<Blocked> {
    BLOCKED.lock_or_recover().clone()
}

/// ลิงก์ที่ควรขึ้นป้าย · เฉพาะ http กับ https ที่มีชื่อเว็บ (about: data: javascript: ของโฆษณาไม่ขึ้น)
pub(super) fn blocked_of(url: &Url, tab: &str, popup: bool) -> Option<Blocked> {
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    // ตัวเล็กก่อนแล้วตัด www. ครั้งเดียว (Gemini ชี้ BUGS ข้อ 540)
    let low = url.host_str()?.to_ascii_lowercase();
    let host = low.strip_prefix("www.").unwrap_or(&low).to_string();
    if host.is_empty() {
        return None;
    }
    Some(Blocked {
        url: url.to_string(),
        host,
        tab: tab.to_string(),
        popup,
    })
}

/// เช็กล็อกโดเมน ไม่ผ่านจดลิงก์ไว้ให้แถบบนขึ้นป้าย · ใช้ทั้งการพาไปหน้าอื่นและการขอเปิดหน้าต่างใหม่
pub(super) fn check(app: &AppHandle, url: &Url, tab: &str, popup: bool) -> bool {
    if nav_ok(url) {
        return true;
    }
    if let Some(b) = blocked_of(url, tab, popup) {
        *BLOCKED.lock_or_recover() = Some(b);
        notify(app);
    }
    false
}

/// ปิดแท็บที่ลิงก์ถูกกันมาจาก ล้างป้ายด้วย
pub(super) fn forget_tab(tab: &str) {
    let mut b = BLOCKED.lock_or_recover();
    if b.as_ref().is_some_and(|x| x.tab == tab) {
        *b = None;
    }
}

/// ล้างป้ายลิงก์ถูกกัน ตอนหน้าต่างเว็บปิด (BUGS ข้อ 541)
pub(super) fn clear() {
    *BLOCKED.lock_or_recover() = None;
}

fn take() -> Option<Blocked> {
    BLOCKED.lock_or_recover().take()
}

/// ลิงก์ที่ส่งให้เบราว์เซอร์จริง · เฉพาะ http กับ https
pub(super) fn external_ok(s: &str) -> Result<Url, String> {
    let u: Url = s.trim().parse().map_err(|_| format!("ลิงก์ไม่ถูกต้อง {s}"))?;
    if matches!(u.scheme(), "http" | "https") {
        Ok(u)
    } else {
        Err("เปิดในเบราว์เซอร์ได้เฉพาะลิงก์ http กับ https".into())
    }
}

/// อนุญาตเว็บของลิงก์ที่ถูกกัน แล้วไปลิงก์นั้น · ขอเปิดหน้าต่างใหม่ได้แท็บใหม่ ไม่งั้นไปในแท็บที่กดลิงก์
#[tauri::command]
pub async fn jav_browser_allow_blocked(app: AppHandle) -> Result<(), String> {
    let b = take().ok_or_else(|| "ไม่มีลิงก์ที่ถูกกันอยู่".to_string())?;
    // ลิงก์ต้องอ่านได้ก่อนถึงจะอนุญาตโดเมน · ลิงก์เสียก็แจ้งแถบบนให้ป้ายหาย (เดิมอนุญาตก่อนแล้วค่อยพบว่าเสีย ป้ายค้าง · Gemini ชี้ BUGS ข้อ 540)
    let url: Url = match b.url.parse() {
        Ok(u) => u,
        Err(e) => {
            notify(&app);
            return Err(format!("ลิงก์ไม่ถูกต้อง {e}"));
        }
    };
    allow_host(&b.host);
    let tab = tauri::Manager::get_webview(&app, &b.tab);
    let res = match (b.popup, tab) {
        (false, Some(v)) => v.navigate(url).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}")),
        _ => new_tab_at(&app, Some(url)).await.map(|_| ()),
    };
    notify(&app);
    res
}

#[tauri::command]
pub async fn jav_browser_dismiss_blocked(app: AppHandle) {
    take();
    notify(&app);
}

/// เปิดในเบราว์เซอร์จริงของเครื่อง · ไม่ส่งลิงก์มา ใช้ลิงก์ที่ถูกกันก่อน แล้วค่อยแท็บที่เลือกอยู่
#[tauri::command]
pub async fn jav_browser_open_external(app: AppHandle, url: Option<String>) -> Result<(), String> {
    // เปิดลิงก์ที่ถูกกันให้สำเร็จก่อน แล้วค่อยล้างป้ายกับแจ้งแถบบน · ส่งลิงก์มาเองไม่ต้องแจ้ง (Gemini ชี้ BUGS ข้อ 540)
    let mut from_blocked = false;
    let s = match url.filter(|s| !s.trim().is_empty()) {
        Some(s) => s,
        None => match current() {
            Some(b) => {
                from_blocked = true;
                b.url
            }
            None => active(&app)
                .and_then(|v| v.url().ok())
                .map(|u| u.to_string())
                .ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?,
        },
    };
    let u = external_ok(&s)?;
    app.opener()
        .open_url(u.as_str(), None::<&str>)
        .map_err(|e| format!("เปิดเบราว์เซอร์ไม่ได้ {e}"))?;
    if from_blocked {
        let mut g = BLOCKED.lock_or_recover();
        if g.as_ref().is_some_and(|b| b.url == s) {
            *g = None;
        }
        drop(g);
        notify(&app);
    }
    Ok(())
}

#[cfg(test)]
#[path = "browser_block_tests.rs"]
mod tests;
