//! กวาดไฟล์โหลดค้างในที่เก็บของโปรแกรมตอนเปิด · ปิดโปรแกรมกลางทางแล้วไฟล์ .partial ค้างอยู่ตลอด (BUGS ข้อ 1526)
use tauri::{AppHandle, Manager};

use super::fetch_net::sweep_partials;
use crate::app::actlog;

/// โฟลเดอร์ที่ตัวโหลดเขียนลงไป นับจาก AppData ของโปรแกรม
const DIRS: [&str; 4] = [
    "jav_covers",
    "cache\\javmeta\\covers",
    "cache\\javmeta\\latest",
    "cache\\javmeta\\actresses",
];

/// ทำเบื้องหลัง ไม่ถ่วงการเปิดโปรแกรม
pub fn start(app: &AppHandle) {
    let Ok(local) = app.path().app_local_data_dir() else {
        return;
    };
    tauri::async_runtime::spawn_blocking(move || {
        let n: usize = DIRS.iter().map(|d| sweep_partials(&local.join(d))).sum();
        if n > 0 {
            actlog::note("ลบไฟล์โหลดค้างของหนังผู้ใหญ่", &format!("{n} ไฟล์"));
        }
    });
}
