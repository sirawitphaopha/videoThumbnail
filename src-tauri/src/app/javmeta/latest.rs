//! รายการหนังออกใหม่ล่าสุดจากเว็บ สำหรับหน้าดึงล่าสุด (BUGS ข้อ 369.8)
//! พี่กันสั่ง "จริงๆปุ่มนี้ ที่เราต้องการคือดึงข้อมูลล่าสุดนะ แบบเป็นรายการเอาไว้ดุว่าอยากไปตาม หรือหานักแสดงที่สนใจคนไหน" และ "ทับไปเลย" แทนหน้าเดิมของ Gemini
//! แหล่ง หน้าแรกของ JavBus หน้าละ 30 เรื่อง เรียงจากใหม่ (รวมเรื่องที่ยังไม่ออก วันออกเป็นวันในอนาคต)
//! ลองแล้ว 12 ธ.ค. 2569 r18.dev กับ JavLibrary ตอบ 403 · JavBus ต้องมีคุกกี้ยืนยันอายุ ไม่งั้นได้หน้ายืนยันอายุ
//! รูปปกเล็กโหลดลงเครื่องก่อน หน้าจอเปิดรูปจากเว็บตรงไม่ได้ (CSP ของโปรแกรมให้เปิดเฉพาะรูปในเครื่อง)

use std::fs;

use serde::Serialize;
use tauri::{AppHandle, Manager};

use super::fetch::{BROWSER_UA, cache_dir, download_with, http_get_timeout};
use super::fetch_html::{attr_value, between};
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

/// ลิงก์รูปปกเล็กเป็นลิงก์เต็ม · // เติม https: · / เดี่ยวต่อชื่อเว็บ (Gemini ชี้ BUGS ข้อ 561)
fn full_thumb(thumb: &str) -> String {
    if thumb.starts_with("//") {
        format!("https:{thumb}")
    } else if thumb.starts_with("http://") || thumb.starts_with("https://") {
        thumb.to_string()
    } else if thumb.starts_with('/') {
        format!("https://www.javbus.com{thumb}")
    } else {
        String::new()
    }
}

/// แกะรายการจากหน้า JavBus · กล่องละเรื่อง <a class="movie-box"> มีรูป ชื่อเรื่อง และ <date>รหัส</date> / <date>วันออก</date>
pub fn parse_javbus_list(html: &str) -> Vec<LatestItem> {
    let mut out = vec![];
    for chunk in html.split("class=\"movie-box\"").skip(1) {
        let end = chunk.find("</a>").unwrap_or(chunk.len());
        let c = &chunk[..end];
        let img = between(c, "<img", ">").unwrap_or_default();
        // ใช้ตัวอ่านกลาง ถอด &amp; &quot; รับทั้งเครื่องหมายคำพูดเดี่ยวคู่ (Gemini ชี้ BUGS ข้อ 561)
        let thumb = attr_value(img, "src").unwrap_or_default();
        let title = attr_value(img, "title")
            .unwrap_or_default()
            .trim()
            .to_string();
        let mut dates = c
            .split("<date>")
            .skip(1)
            .filter_map(|d| d.split("</date>").next())
            .map(str::trim);
        let code = dates.next().unwrap_or_default().to_string();
        let date = dates.next().unwrap_or_default().to_string();
        if code.is_empty() {
            continue;
        }
        let thumb_url = full_thumb(thumb.trim());
        out.push(LatestItem {
            code,
            title,
            date,
            thumb_url,
        });
    }
    out
}

fn online_proxy(app: &AppHandle) -> Result<String, String> {
    let s = app.state::<SettingsStore>();
    let g = s.current.lock_or_recover();
    if !g.jav_online_enabled {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    Ok(g.jav_proxy.clone())
}

/// หน้า page ของรายการเรื่องออกใหม่ (เริ่ม 1)
#[tauri::command]
pub async fn jav_latest(app: AppHandle, page: u32) -> Result<Vec<LatestItem>, String> {
    let proxy = online_proxy(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let url = if page <= 1 {
            "https://www.javbus.com/".to_string()
        } else {
            format!("https://www.javbus.com/page/{page}")
        };
        // พ่วงคุกกี้ที่ได้จากหน้าต่างเว็บ เหมือนตัวดึงข้อมูลหนัง JavBus ขึ้นด่าน Cloudflare ก็ยังผ่าน (Gemini ชี้ BUGS ข้อ 561)
        let cookie = super::webcookie::cookie_for(&app, "javbus.com", JAVBUS_COOKIE);
        let html = pace::call("JavBus", || {
            http_get_timeout(&url, &proxy, Some(&cookie), BROWSER_UA, 50)
        })?;
        let list = parse_javbus_list(&html);
        if list.is_empty() {
            return Err(if html.contains("Age Verification") {
                "JavBus ขึ้นหน้ายืนยันอายุ อ่านรายการไม่ได้".into()
            } else {
                "อ่านรายการเรื่องใหม่จาก JavBus ไม่ได้ หน้าเว็บอาจเปลี่ยนแบบ".into()
            });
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
    let url = url.trim().to_string();
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("ลิงก์รูปไม่ถูกต้อง".into());
    }
    // เก็บในแคช กดล้างแคชในหน้าตั้งค่าได้ (เดิมอยู่ jav_covers/latest สะสมไม่มีวันหมด · Gemini ชี้ BUGS ข้อ 561)
    let dir = cache_dir(&app)?.join("latest");
    let code = code.trim().to_ascii_uppercase();
    tauri::async_runtime::spawn_blocking(move || {
        fs::create_dir_all(&dir).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
        let key: String = code
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || c == '-' {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        if key.is_empty() {
            return Err("รหัสหนังไม่ถูกต้อง".into());
        }
        let dest = dir.join(format!("{key}.jpg"));
        // แคชต้องเป็นรูปที่อ่านได้ · โหลดมาแล้วไม่ใช่รูป (หน้า HTML ผิดพลาด) ลบทิ้ง ไม่ค้างถาวร (Gemini ชี้ BUGS ข้อ 561)
        if !(dest.is_file() && super::covers_url::image_dims(&dest).is_ok()) {
            pace::call("pics", || {
                download_with(
                    &url,
                    &dest,
                    &proxy,
                    BROWSER_UA,
                    Some("https://www.javbus.com/"),
                )
            })?;
            if let Err(e) = super::covers_url::image_dims(&dest) {
                let _ = fs::remove_file(&dest);
                return Err(format!("รูปที่โหลดมาเปิดไม่ได้ {e}"));
            }
        }
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    /// ข้อ 561 ลิงก์ // เติม https: · ชื่อเรื่องถอด &amp;
    #[test]
    fn javbus_list_protocol_relative_and_unescape() {
        let html = r#"<a class="movie-box" href="x"><img src="//cdn.javbus.com/a.jpg" title="A &amp; B"><date>ABC-001</date> / <date>2027-01-07</date></a>"#;
        let l = parse_javbus_list(html);
        assert_eq!(l.len(), 1);
        assert_eq!(l[0].thumb_url, "https://cdn.javbus.com/a.jpg");
        assert_eq!(l[0].title, "A & B");
    }

    #[test]
    fn javbus_list_fixture() {
        let html = r#"<div class="item"><a class="movie-box" href="https://www.javbus.com/SVMGM-055"><div class="photo-frame"><img src="/pics/thumb/cqro.jpg" title="タイトル一"></div><div class="photo-info"><span>タイトル一<br /><div class="item-tag"></div><date>SVMGM-055</date> / <date>2027-01-07</date></span></div></a></div>
        <div class="item"><a class="movie-box" href="https://www.javbus.com/ABF-407"><div class="photo-frame"><img src="/pics/thumb/cqrm.jpg" title="タイトル二"></div><div class="photo-info"><span>x<date>ABF-407</date> / <date>2026-12-11</date></span></div></a></div>"#;
        let l = parse_javbus_list(html);
        assert_eq!(l.len(), 2);
        assert_eq!(
            l[0],
            LatestItem {
                code: "SVMGM-055".into(),
                title: "タイトル一".into(),
                date: "2027-01-07".into(),
                thumb_url: "https://www.javbus.com/pics/thumb/cqro.jpg".into()
            }
        );
        assert_eq!(l[1].code, "ABF-407");
        assert!(parse_javbus_list("<title>Age Verification JavBus</title>").is_empty());
    }
}
