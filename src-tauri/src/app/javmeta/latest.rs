//! รายการหนังออกใหม่ล่าสุดจากเว็บ สำหรับหน้าดึงล่าสุด (BUGS ข้อ 369.8)
//! พี่กันสั่ง "จริงๆปุ่มนี้ ที่เราต้องการคือดึงข้อมูลล่าสุดนะ แบบเป็นรายการเอาไว้ดุว่าอยากไปตาม หรือหานักแสดงที่สนใจคนไหน" และ "ทับไปเลย" แทนหน้าเดิมของ Gemini
//! แหล่ง หน้าแรกของ JavBus หน้าละ 30 เรื่อง เรียงจากใหม่ (รวมเรื่องที่ยังไม่ออก วันออกเป็นวันในอนาคต)
//! ลองแล้ว 12 ธ.ค. 2569 r18.dev กับ JavLibrary ตอบ 403 · JavBus ต้องมีคุกกี้ยืนยันอายุ ไม่งั้นได้หน้ายืนยันอายุ
//! รูปปกเล็กโหลดลงเครื่องก่อน หน้าจอเปิดรูปจากเว็บตรงไม่ได้ (CSP ของโปรแกรมให้เปิดเฉพาะรูปในเครื่อง)

use std::fs;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::fetch::{download_with, http_get_timeout, BROWSER_UA};
use super::pace;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;

const JAVBUS_COOKIE: &str = "existmag=all; age=verified; dv=1";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LatestItem {
    pub code: String,
    pub title: String,
    /// วันออก ปปปป-ดด-วว
    pub date: String,
    pub thumb_url: String,
}

fn between<'a>(s: &'a str, a: &str, b: &str) -> Option<&'a str> {
    let i = s.find(a)? + a.len();
    let j = s[i..].find(b)? + i;
    Some(&s[i..j])
}

fn attr<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    between(tag, &format!("{name}=\""), "\"")
}

/// แกะรายการจากหน้า JavBus · กล่องละเรื่อง <a class="movie-box"> มีรูป ชื่อเรื่อง และ <date>รหัส</date> / <date>วันออก</date>
pub fn parse_javbus_list(html: &str) -> Vec<LatestItem> {
    let mut out = vec![];
    for chunk in html.split("class=\"movie-box\"").skip(1) {
        let end = chunk.find("</a>").unwrap_or(chunk.len());
        let c = &chunk[..end];
        let img = between(c, "<img", ">").unwrap_or_default();
        let thumb = attr(img, "src").unwrap_or_default();
        let title = attr(img, "title").unwrap_or_default().trim().to_string();
        let mut dates = c.split("<date>").skip(1).filter_map(|d| d.split("</date>").next()).map(str::trim);
        let code = dates.next().unwrap_or_default().to_string();
        let date = dates.next().unwrap_or_default().to_string();
        if code.is_empty() { continue; }
        let thumb_url = if thumb.starts_with("http") { thumb.to_string() } else if thumb.starts_with('/') { format!("https://www.javbus.com{thumb}") } else { String::new() };
        out.push(LatestItem { code, title, date, thumb_url });
    }
    out
}

fn online_proxy(app: &AppHandle) -> Result<String, String> {
    let s = app.state::<SettingsStore>();
    let g = s.current.lock_or_recover();
    if !g.jav_online_enabled { return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into()); }
    Ok(g.jav_proxy.clone())
}

/// หน้า page ของรายการเรื่องออกใหม่ (เริ่ม 1)
#[tauri::command]
pub async fn jav_latest(app: AppHandle, page: u32) -> Result<Vec<LatestItem>, String> {
    let proxy = online_proxy(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let url = if page <= 1 { "https://www.javbus.com/".to_string() } else { format!("https://www.javbus.com/page/{page}") };
        let html = pace::call("JavBus", || http_get_timeout(&url, &proxy, Some(JAVBUS_COOKIE), BROWSER_UA, 50))?;
        let list = parse_javbus_list(&html);
        if list.is_empty() {
            return Err(if html.contains("Age Verification") { "JavBus ขึ้นหน้ายืนยันอายุ อ่านรายการไม่ได้".into() } else { "อ่านรายการเรื่องใหม่จาก JavBus ไม่ได้ หน้าเว็บอาจเปลี่ยนแบบ".into() });
        }
        Ok(list)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// โหลดรูปปกเล็กของรายการลงเครื่อง เก็บใน AppData/jav_covers/latest · มีแล้วไม่โหลดซ้ำ
#[tauri::command]
pub async fn jav_latest_thumb(app: AppHandle, url: String, code: String) -> Result<String, String> {
    let proxy = online_proxy(&app)?;
    if !url.starts_with("https://") { return Err("ลิงก์รูปไม่ถูกต้อง".into()); }
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("jav_covers").join("latest");
    tauri::async_runtime::spawn_blocking(move || {
        fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
        let key: String = code.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '_' }).collect();
        let dest = dir.join(format!("{key}.jpg"));
        if !dest.is_file() { pace::call("pics", || download_with(&url, &dest, &proxy, BROWSER_UA, Some("https://www.javbus.com/")))?; }
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn javbus_list_fixture() {
        let html = r#"<div class="item"><a class="movie-box" href="https://www.javbus.com/SVMGM-055"><div class="photo-frame"><img src="/pics/thumb/cqro.jpg" title="タイトル一"></div><div class="photo-info"><span>タイトル一<br /><div class="item-tag"></div><date>SVMGM-055</date> / <date>2027-01-07</date></span></div></a></div>
        <div class="item"><a class="movie-box" href="https://www.javbus.com/ABF-407"><div class="photo-frame"><img src="/pics/thumb/cqrm.jpg" title="タイトル二"></div><div class="photo-info"><span>x<date>ABF-407</date> / <date>2026-12-11</date></span></div></a></div>"#;
        let l = parse_javbus_list(html);
        assert_eq!(l.len(), 2);
        assert_eq!(l[0], LatestItem { code: "SVMGM-055".into(), title: "タイトル一".into(), date: "2027-01-07".into(), thumb_url: "https://www.javbus.com/pics/thumb/cqro.jpg".into() });
        assert_eq!(l[1].code, "ABF-407");
        assert!(parse_javbus_list("<title>Age Verification JavBus</title>").is_empty());
    }
}
