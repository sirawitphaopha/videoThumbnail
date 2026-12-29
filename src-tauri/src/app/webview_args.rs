//! ค่าที่ส่งให้ WebView2 ตอนเปิดหน้าต่าง ใช้ชุดเดียวกันทุกหน้าต่าง (BUGS ข้อ 1390.5)
//! หน้าต่างที่ใช้ที่เก็บข้อมูลร่วมกันแต่ค่าไม่เหมือนกัน WebView2 ไม่ยอมเปิด · ตั้งเองแล้วค่าตั้งต้นของ Tauri หายทั้งชุด จึงต้องเขียนไว้ครบ

use tauri::utils::config::WindowConfig;

/// สองค่าแรกเป็นค่าตั้งต้นของ Tauri ปิดเมนูลอยตอนเลือกข้อความกับ `SmartScreen` และเล่นเสียงได้โดยไม่ต้องกดก่อน
/// ค่าท้ายขอการ์ดจอที่ Windows จัดว่าแรงที่สุดในเครื่อง ไม่ผูกยี่ห้อ เครื่องที่มีการ์ดเดียวได้ตัวเดิม
pub const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required --force_high_performance_gpu";

/// ใส่ค่าให้หน้าต่างที่ประกาศใน tauri.conf.json · หน้าต่างที่สร้างในโค้ดใส่เองด้วย `additional_browser_args`
pub fn apply(windows: &mut [WindowConfig]) {
    for w in windows {
        w.additional_browser_args = Some(WEBVIEW_ARGS.into());
    }
}

#[cfg(test)]
#[path = "webview_args_tests.rs"]
mod tests;
