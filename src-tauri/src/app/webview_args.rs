//! ค่าที่ส่งให้ WebView2 ตอนเปิดหน้าต่าง ใช้ชุดเดียวกันทุกหน้าต่าง (BUGS ข้อ 1390.5)
//! หน้าต่างที่ใช้ที่เก็บข้อมูลร่วมกันแต่ค่าไม่เหมือนกัน WebView2 ไม่ยอมเปิด · ตั้งเองแล้วค่าตั้งต้นของ Tauri หายทั้งชุด จึงต้องเขียนไว้ครบ

use tauri::utils::config::WindowConfig;

/// สองค่าแรกเป็นค่าตั้งต้นของ Tauri ปิดเมนูลอยตอนเลือกข้อความกับ `SmartScreen` และเล่นเสียงได้โดยไม่ต้องกดก่อน
/// ค่าท้ายขอการ์ดจอที่ Windows จัดว่าแรงที่สุดในเครื่อง ไม่ผูกยี่ห้อ เครื่องที่มีการ์ดเดียวได้ตัวเดิม
pub const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --force_high_performance_gpu";

/// ค่าของหน้าต่างที่ต้องออกเน็ตทางเดียวกับตัวดึง · ใส่ค่าเองแล้ว `proxy_url` ของ Tauri ไม่มีผล จึงต่อท้ายตรงนี้ (BUGS ข้อ 1526)
/// รับเฉพาะ http https socks4 socks5 ที่มีชื่อเครื่อง ที่เหลือต่อตรง · ชื่อกับรหัสผ่านในที่อยู่ใส่ทางนี้ไม่ได้ หน้าต่างถามเอง
pub fn with_proxy(proxy: &str) -> String {
    let way = tauri::Url::parse(proxy.trim()).ok().and_then(|u| {
        // curl เขียน socks5h คือให้ปลายทางหาชื่อเว็บเอง ตัวเปิดหน้าเว็บทำแบบนั้นอยู่แล้วกับ socks5
        let kind = match u.scheme() {
            "socks5h" => "socks5",
            k @ ("http" | "https" | "socks4" | "socks5") => k,
            _ => return None,
        };
        let host = u.host_str().filter(|h| !h.is_empty())?;
        let port = u.port().map(|p| format!(":{p}")).unwrap_or_default();
        Some(format!("{kind}://{host}{port}"))
    });
    way.map_or_else(
        || WEBVIEW_ARGS.into(),
        |way| format!("{WEBVIEW_ARGS} --proxy-server={way}"),
    )
}

/// ใส่ค่าให้หน้าต่างที่ประกาศใน tauri.conf.json · หน้าต่างที่สร้างในโค้ดใส่เองด้วย `additional_browser_args`
pub fn apply(windows: &mut [WindowConfig]) {
    for w in windows {
        w.additional_browser_args = Some(WEBVIEW_ARGS.into());
    }
}

#[cfg(test)]
#[path = "webview_args_tests.rs"]
mod tests;
