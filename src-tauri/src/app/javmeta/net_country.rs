//! เช็กว่าเครื่องออกเน็ตจากประเทศไหน ก่อนดึงข้อมูลหนังผู้ใหญ่ · ไม่ใช่ญี่ปุ่น หน้าต่างดึงขึ้นแถบเตือนตัวใหญ่ให้ต่อ VPN
//! ถามหน้า trace ของ Cloudflare ที่ตอบบรรทัด loc=JP · ใช้พร็อกซีเดียวกับตัวดึง (BUGS ข้อ 942 พี่กันสั่ง "เอาแบบเตือนตัวใกญ่ๆ ด้วย ง่ายๆเลย กรุณาต่อ vpn ไปญี่ปุ่น จบ")
use tauri::{AppHandle, Manager};

use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

use super::fetch_net::http_get_opts;

const TRACE: &str = "https://www.cloudflare.com/cdn-cgi/trace";

/// รหัสประเทศสองตัวจากคำตอบของ trace · ไม่มีคืนค่าว่าง
pub(super) fn parse_loc(text: &str) -> String {
    text.lines()
        .find_map(|l| l.trim().strip_prefix("loc="))
        .map(|c| c.trim().to_ascii_uppercase())
        .filter(|c| c.len() == 2 && c.bytes().all(|b| b.is_ascii_alphabetic()))
        .unwrap_or_default()
}

/// ประเทศที่เครื่องออกเน็ต เช่น JP TH · ถามไม่ได้คืนข้อผิดพลาด หน้าจอไม่เตือนผิด ๆ
#[tauri::command]
pub async fn jav_net_country(app: AppHandle) -> Result<String, String> {
    let proxy = app
        .state::<SettingsStore>()
        .current
        .lock_or_recover()
        .jav_proxy
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let text = http_get_opts(TRACE, &proxy, None, super::fetch_net::BROWSER_UA)?;
        let loc = parse_loc(&text);
        if loc.is_empty() {
            Err("อ่านประเทศจากคำตอบไม่ได้".into())
        } else {
            Ok(loc)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "net_country_tests.rs"]
mod tests;
