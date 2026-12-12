//! รูปนักแสดงลงโฟลเดอร์ .actors ข้างไฟล์หนัง แบบ Javinizer กับ Kodi (BUGS ข้อ 471.2 พี่กันสั่ง "เอาด้วย")
//! ชื่อไฟล์คือชื่อใน `<actor><name>` ของ .nfo เปลี่ยนช่องว่างเป็นขีดล่าง ต่อ .jpg (Javinizer เขียนแบบนี้ Kodi กับ Jellyfin หาตามชื่อนี้)
//! โหลดหลังส่งออก .nfo บนเธรดแยก ไม่ให้ปุ่มส่งออกรอ · ไม่ทับรูปที่มีอยู่แล้ว (ผู้ใช้อาจเปลี่ยนรูปเอง) · ตรวจสวิตช์ออกเน็ตกับค่าตั้งทุกครั้ง

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use super::JavMeta;
use crate::app::actlog;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

/// ชื่อโฟลเดอร์ตามแบบของ Kodi (มีจุดนำหน้า)
pub const DIR: &str = ".actors";

/// ชื่อไฟล์รูปของนักแสดงชื่อนี้ · ช่องว่างทุกแบบกลายเป็นขีดล่างตัวเดียว ตัดตัวที่ Windows ห้ามใช้ในชื่อไฟล์ ตัดจุดกับช่องว่างท้ายชื่อ · ไม่เหลืออะไรคืน None
pub fn file_name(name: &str) -> Option<String> {
    let mut out = String::new();
    let mut gap = false;
    for ch in name.trim().chars() {
        if ch.is_whitespace() {
            gap = true;
            continue;
        }
        if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
            continue;
        }
        if gap && !out.is_empty() {
            out.push('_');
        }
        gap = false;
        out.push(ch);
    }
    let out = out.trim_end_matches(['.', '_']).to_string();
    if out.is_empty() { None } else { Some(format!("{out}.jpg")) }
}

/// รูปที่ต้องโหลดของเรื่องนี้ (ลิงก์ ที่เก็บ) · เฉพาะนักแสดงที่มีลิงก์ http หรือ https · ข้ามไฟล์ที่มีอยู่แล้ว · ชื่อซ้ำเอาคนแรก
pub fn plan(meta: &JavMeta, movie_path: &Path) -> Vec<(String, PathBuf)> {
    let Some(dir) = movie_path.parent() else { return vec![] };
    let dir = dir.join(DIR);
    let mut seen = BTreeSet::new();
    let mut out = vec![];
    for a in &meta.actresses {
        let url = a.thumb.trim();
        if !(url.starts_with("http://") || url.starts_with("https://")) {
            continue;
        }
        let Some(f) = file_name(super::nfo::nfo_name(a)) else { continue };
        if !seen.insert(f.to_lowercase()) {
            continue;
        }
        let dest = dir.join(&f);
        if dest.exists() {
            continue;
        }
        out.push((url.to_string(), dest));
    }
    out
}

/// โหลดรูปนักแสดงของเรื่องนี้บนเธรดแยก · ปิดค่าตั้งหรือปิดออกเน็ตไม่ทำอะไร · ผลจดลงบันทึกการใช้งาน
pub fn spawn(app: &AppHandle, meta: JavMeta, movie_path: PathBuf) {
    let (on, online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_actor_thumbs, g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !on || !online {
        return;
    }
    let jobs = plan(&meta, &movie_path);
    if jobs.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        let (mut ok, mut bad) = (0usize, vec![]);
        for (url, dest) in &jobs {
            match super::fetch::download_file(url, dest, &proxy) {
                Ok(()) => ok += 1,
                Err(e) => bad.push(format!("{} {e}", dest.file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default())),
            }
        }
        let dir = movie_path.parent().map(|d| d.join(DIR).display().to_string()).unwrap_or_default();
        let mut line = format!("{} ได้ {ok} จาก {} รูป → {dir}", meta.code, jobs.len());
        if !bad.is_empty() {
            line.push_str(&format!(" ไม่ได้ {}", bad.join(", ")));
        }
        actlog::note("โหลดรูปนักแสดงลง .actors", &line);
    });
}

#[cfg(test)]
#[path = "actors_tests.rs"]
mod actors_tests;
