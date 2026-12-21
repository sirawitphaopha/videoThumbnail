//! คำสั่งของแถบบนหน้าต่างเว็บ ช่องลิงก์ ย้อนกลับ ไปข้างหน้า โหลดใหม่ แท็บใหม่ สลับแท็บ (BUGS ข้อ 394.6)
//! แยกจาก browser.rs ตอนเพิ่มแท็บแยกตามงาน ไฟล์เดิมจะได้ไม่เกิน 450 บรรทัด (BUGS ข้อ 968)
//! ห้ามใช้ unsafe / unwrap / expect

use tauri::{AppHandle, Url};

use super::browser::{BrowserState, activate, active, allow_host, new_tab_at, state, window};

/// ข้อความในช่องลิงก์เป็นลิงก์ ไม่มี https:// เติมให้ · จดเว็บนั้นว่าผู้ใช้ไปเอง ปล่อยผ่านล็อกโดเมน
pub(super) fn typed_url(input: &str) -> Result<Url, String> {
    let s = input.trim();
    if s.is_empty() {
        return Err("พิมพ์ลิงก์ก่อน".into());
    }
    let full = if s.contains("://") || s == "about:blank" {
        s.to_string()
    } else {
        format!("https://{s}")
    };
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
    v.eval("history.back()")
        .map_err(|e| format!("ย้อนกลับไม่ได้ {e}"))
}

#[tauri::command]
pub async fn jav_browser_forward(app: AppHandle) -> Result<(), String> {
    let v = active(&app).ok_or_else(|| "ยังไม่มีแท็บที่เปิดอยู่".to_string())?;
    v.eval("history.forward()")
        .map_err(|e| format!("ไปข้างหน้าไม่ได้ {e}"))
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
    if let Some(u) = &u {
        allow_typed(u);
    }
    new_tab_at(&app, u).await
}

#[tauri::command]
pub async fn jav_browser_switch(app: AppHandle, label: String) {
    activate(&app, &label);
}
