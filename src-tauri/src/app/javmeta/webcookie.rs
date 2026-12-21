//! ใช้คุกกี้ Cloudflare จากหน้าต่างเว็บให้ตัวดึงอัตโนมัติด้วย (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2 พี่กันตอบ "ทำ")
//! แบบ JavSP กับ Javinizer ที่ให้ใส่ cf_clearance กับ User-Agent ของเบราว์เซอร์ที่ผ่านด่านแล้ว ตัวดึงจึงผ่าน JavLibrary JavDB ได้
//! ผู้ใช้เปิดเว็บในหน้าต่างเว็บแล้วผ่านด่าน Cloudflare ครั้งเดียว · หน้าโหลดเสร็จ โปรแกรมอ่านคุกกี้ของเว็บนั้นจากหน้าต่างเว็บ
//! ที่มีคุกกี้ของ Cloudflare (cf_clearance __cf_bm) จดไว้ AppData/jav_web_cookies.json แล้ว curl ส่งคุกกี้ชุดนี้ไปกับคำขอของเว็บนั้น
//! แท็บของหน้าต่างเว็บใช้ User-Agent ตัวเดียวกับ curl (BROWSER_UA) เพราะ Cloudflare ผูก cf_clearance กับ User-Agent
//! 🔴 อ่านคุกกี้บนเธรดหลักแล้วค้างบน Windows (Tauri เขียนไว้ที่ Webview::cookies) อ่านในงาน async เท่านั้น
//! คุกกี้เก็บในเครื่องเท่านั้น ไม่ลงบันทึกการใช้งาน · ปุ่มล้างคุกกี้หน้าต่างเว็บในหน้าตั้งค่าลบไฟล์นี้ด้วย
//! ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Url, Webview};

use crate::app::lock::LockExt;

static LOCK: Mutex<()> = Mutex::new(());

/// คุกกี้ของเว็บหนึ่งเว็บ · cookie เป็นข้อความแบบหัว Cookie ของ HTTP (ชื่อ=ค่า; ชื่อ=ค่า)
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Saved {
    pub cookie: String,
    pub at: String,
}

fn file_of(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("jav_web_cookies.json"))
}

pub(crate) fn delete_file(app: &AppHandle) {
    // ถือล็อกเดียวกับ capture กันลบชนกับตอนกำลังเขียน (Gemini ชี้ BUGS ข้อ 537)
    let _one = LOCK.lock_or_recover();
    if let Some(f) = file_of(app) {
        let _ = std::fs::remove_file(&f);
        let _ = std::fs::remove_file(f.with_extension("json.bak"));
    }
}

/// ชื่อเว็บแบบไม่มี www. ใช้เป็นกุญแจ
pub(crate) fn site_of(host: &str) -> String {
    // ตัวเล็กก่อนแล้วค่อยตัด www. · WWW.JavDB.com เดิมตัดไม่ออก เก็บคนละชื่อกับที่ตัวดึงหา (Gemini ชี้ BUGS ข้อ 537)
    let low = host.trim().to_ascii_lowercase();
    low.strip_prefix("www.").unwrap_or(&low).to_string()
}

/// มีคุกกี้ของ Cloudflare ไหม (ผ่านด่านแล้ว)
pub(crate) fn has_cf(pairs: &[(String, String)]) -> bool {
    pairs
        .iter()
        .any(|(n, v)| !v.is_empty() && (n == "cf_clearance" || n == "__cf_bm"))
}

/// ข้อความหัว Cookie · ค่าที่มีเครื่องหมาย ; หรือขึ้นบรรทัดทิ้ง (กันหัว HTTP เพี้ยน)
pub(crate) fn header_of(pairs: &[(String, String)]) -> String {
    // ชื่อซ้ำ (.domain กับ www.domain) เก็บตัวล่าสุดตัวเดียว ตามลำดับที่เจอครั้งแรก (Gemini ชี้ BUGS ข้อ 537)
    let mut out: Vec<(&str, &str)> = vec![];
    for (n, v) in pairs.iter().filter(|(n, v)| {
        !n.is_empty() && !n.contains([';', '=', '\r', '\n', ' ']) && !v.contains([';', '\r', '\n'])
    }) {
        match out.iter_mut().find(|(k, _)| *k == n.as_str()) {
            Some(slot) => slot.1 = v.as_str(),
            None => out.push((n.as_str(), v.as_str())),
        }
    }
    out.iter()
        .map(|(n, v)| format!("{n}={v}"))
        .collect::<Vec<_>>()
        .join("; ")
}

/// เขียนทับคุกกี้เดิมของเว็บไหม · ของเดิมมี cf_clearance แต่รอบใหม่ไม่มี (มีแค่ __cf_bm ที่อยู่ไม่นาน) ไม่ทับ · หัวว่างไม่ทับ (Gemini ชี้ BUGS ข้อ 537)
pub(crate) fn should_replace(old: Option<&str>, new_header: &str) -> bool {
    if new_header.is_empty() {
        return false;
    }
    let has_clear = |h: &str| {
        h.split(';')
            .any(|kv| kv.trim().starts_with("cf_clearance="))
    };
    !(old.is_some_and(has_clear) && !has_clear(new_header))
}

/// รวมคุกกี้ตั้งต้นของตัวดึง (เช่น over18=18) กับคุกกี้ที่จดจากหน้าต่างเว็บ · ชื่อซ้ำใช้ของหน้าต่างเว็บ
pub(crate) fn merge_header(base: &str, saved: &str) -> String {
    let parse = |s: &str| -> Vec<(String, String)> {
        s.split(';')
            .filter_map(|kv| {
                let (k, v) = kv.split_once('=')?;
                let k = k.trim();
                if k.is_empty() {
                    None
                } else {
                    Some((k.to_string(), v.trim().to_string()))
                }
            })
            .collect()
    };
    let mut out = parse(saved);
    for (k, v) in parse(base) {
        if !out.iter().any(|(n, _)| n == &k) {
            out.insert(0, (k, v));
        }
    }
    header_of(&out)
}

/// คุกกี้ที่จะส่งไปกับคำขอของเว็บนี้ · ไม่เคยผ่านด่านในหน้าต่างเว็บ ได้คุกกี้ตั้งต้นตามเดิม
pub fn cookie_for(app: &AppHandle, host: &str, base: &str) -> String {
    let Some(f) = file_of(app) else {
        return base.to_string();
    };
    let all: BTreeMap<String, Saved> = super::jsonfile::read_or_default(&f);
    match all.get(&site_of(host)) {
        Some(s) if !s.cookie.is_empty() => merge_header(base, &s.cookie),
        _ => base.to_string(),
    }
}

/// หน้าเว็บในแท็บโหลดเสร็จ อ่านคุกกี้ของเว็บนั้นบนงาน async แล้วจดไว้ถ้าผ่านด่าน Cloudflare แล้ว
pub(super) fn capture(app: &AppHandle, wv: Webview, url: Url) {
    if !matches!(url.scheme(), "http" | "https") {
        return;
    }
    let Some(host) = url.host_str().map(site_of) else {
        return;
    };
    let app = app.clone();
    // งานที่บล็อก (อ่านคุกกี้ ล็อก เขียนไฟล์) ไม่วิ่งบนเธรด async ของ Tokio และไม่วิ่งบนเธรดหลัก (Gemini ชี้ BUGS ข้อ 537)
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(list) = wv.cookies_for_url(url) else {
            return;
        };
        let pairs: Vec<(String, String)> = list
            .iter()
            .map(|c| (c.name().to_string(), c.value().to_string()))
            .collect();
        if !has_cf(&pairs) {
            return;
        }
        let cookie = header_of(&pairs);
        let Some(f) = file_of(&app) else { return };
        let _one = LOCK.lock_or_recover();
        let at = super::rename_history::now_text();
        let _ = super::jsonfile::update::<BTreeMap<String, Saved>>(&f, |all| {
            if should_replace(all.get(&host).map(|s| s.cookie.as_str()), &cookie) {
                all.insert(host.clone(), Saved { cookie, at });
            }
        });
    });
}

/// เว็บที่มีคุกกี้ผ่านด่านจดไว้ กับเวลาที่จด (หน้าตั้งค่าบอกผู้ใช้) · ไม่ส่งค่าคุกกี้ออกไปหน้าจอ
#[tauri::command]
pub fn jav_web_cookie_sites(app: AppHandle) -> Vec<(String, String)> {
    let Some(f) = file_of(&app) else {
        return vec![];
    };
    let all: BTreeMap<String, Saved> = super::jsonfile::read_or_default(&f);
    all.into_iter().map(|(k, v)| (k, v.at)).collect()
}

#[cfg(test)]
#[path = "webcookie_tests.rs"]
mod tests;
