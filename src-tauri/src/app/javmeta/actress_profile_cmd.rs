//! คำสั่ง Tauri ของประวัตินักแสดง อ่านทั้งหมด อ่านจากหน้าต่างเว็บ เทียบชื่อ บันทึก
//! แยกจาก actress_profile.rs ที่เป็นตัวอ่านหน้าประวัติของ minnano-av เพราะไฟล์นั้นเกิน 450 บรรทัด (BUGS ข้อ 584.239 แนวทางวางไฟล์)
//! เก็บที่ AppData/cache/javmeta/actress_profiles.json กุญแจเป็นชื่อบนการ์ดนักแสดง · ห้ามใช้ unsafe / unwrap / expect

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::Deserialize;
use tauri::AppHandle;

use crate::app::actlog;

use super::actress_profile::{ActressProfile, parse_profile, same_person};
use super::fetch::cache_dir;
use super::jsonfile;

pub(super) const PROFILES: &str = "actress_profiles.json";

pub(super) fn file_of(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(cache_dir(app)?.join(PROFILES))
}

/// ประวัติที่ดึงไว้แล้วของทุกคน กุญแจเป็นชื่อบนการ์ดนักแสดง
#[tauri::command]
pub fn jav_actress_profiles(app: AppHandle) -> Result<BTreeMap<String, ActressProfile>, String> {
    // อ่านไม่ได้ทั้งไฟล์หลักและสำรองต้องบอก ไม่ขึ้นเหมือนไม่เคยดึงประวัติใครเลย (BUGS ข้อ 1526)
    Ok(jsonfile::load(&file_of(&app)?)?.data)
}

/// สคริปต์อ่านตารางประวัติจากแท็บที่เปิดหน้า minnano-av อยู่ ส่งหัวชื่อกับตารางกลับทางชื่อหน้าเว็บ
const PROFILE_JS: &str = r#"(() => { try {
  const t = [...document.querySelectorAll('table')].find((x) => x.textContent.includes('生年月日') || x.textContent.includes('サイズ'));
  const prev = document.title;
  // ไม่เก็บคะแนนโหวตของเว็บ (BUGS ข้อ 584.107 พี่กัน "ไม่เอาคะแนนนะ")
  const fz = [...document.querySelectorAll('a')].find((a) => (a.textContent || '').includes('FANZAページ'));
  let photo = '';
  for (let n = fz; n && !photo && n !== document.body; n = n.parentElement) { const im = n.querySelector('img'); if (im && im.naturalWidth >= 100) photo = im.src; }
  // ไม่มีปุ่ม FANZA หารูปนักแสดงของเว็บเอง เฉพาะรูปจาก minnano-av ไม่หยิบรูปโฆษณา (Gemini เสนอ BUGS ข้อ 584.208)
  if (!photo) { const im = [...document.images].find((x) => /minnano-av\.com\/.*actress/i.test(x.src) && x.naturalWidth >= 100); if (im) photo = im.src; }
  document.title = '__MK_JAV__:' + JSON.stringify({ html: t ? t.outerHTML : '', url: location.href, photo });
  setTimeout(() => { try { if (!prev.startsWith('__MK_JAV')) document.title = prev; } catch (_) {} }, 1500);
} catch (e) { document.title = '__MK_JAV__:{"html":"","url":""}'; } })();"#;

#[derive(Deserialize, Default)]
#[serde(default)]
struct WebPage {
    html: String,
    url: String,
    photo: String,
}

/// อ่านประวัติจากหน้า minnano-av ที่เปิดอยู่ในแท็บที่เลือกของหน้าต่างเว็บ ยังไม่บันทึก · ตัวดึงที่ใช้ curl โดน Cloudflare กันแม้มีคุกกี้ ทางนี้อ่านจากหน้าที่ผ่านด่านแล้วตรง ๆ
/// ผลขึ้นหน้าต่างให้ผู้ใช้อ่านและเลือกช่องก่อน แล้วค่อยบันทึกด้วย jav_actress_profile_save (BUGS ข้อ 584.122 584.123 พี่กัน "พอกดอ่านเเล้ว ข้อมูลจะขึ้นเป็น popup ให้เราอ่านเเละเลือกก่อน")
#[tauri::command]
pub async fn jav_actress_profile_read(app: AppHandle) -> Result<ActressProfile, String> {
    let raw = super::webview::eval_for_title(&app, None, PROFILE_JS).await?;
    let page: WebPage =
        serde_json::from_str(&raw).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;
    if !page.url.contains("minnano-av.com") {
        return Err("แท็บที่เลือกในหน้าต่างเว็บไม่ใช่หน้า minnano-av".into());
    }
    let mut p = parse_profile(&page.html)
        .ok_or_else(|| "หน้าที่เปิดอยู่ไม่ใช่หน้าประวัตินักแสดง ค้นแล้วเจอหลายคน กดเลือกคนที่ใช่ก่อน".to_string())?;
    p.url = page.url;
    p.photo = page.photo;
    p.at = super::fetch::today_ymd();
    Ok(p)
}

/// หน้านี้เป็นคนที่ชื่อใดชื่อหนึ่งตรงไหม ใช้ให้หน้าต่างเลือกนักแสดงที่ตรงไว้ก่อน
#[tauri::command]
pub fn jav_actress_profile_match(profile: ActressProfile, names: Vec<String>) -> Vec<String> {
    names
        .into_iter()
        .filter(|n| same_person(&profile, n))
        .collect()
}

/// บันทึกประวัติที่ผู้ใช้เลือกช่องแล้ว ทับของเดิมของคนนี้
#[tauri::command]
pub fn jav_actress_profile_save(
    app: AppHandle,
    name: &str,
    profile: ActressProfile,
) -> Result<(), String> {
    let key = name.trim().to_string();
    if key.is_empty() {
        return Err("ยังไม่ได้เลือกนักแสดง".into());
    }
    jsonfile::update(
        &file_of(&app)?,
        |m: &mut BTreeMap<String, ActressProfile>| {
            m.insert(key, profile);
        },
    )?;
    actlog::note("บันทึกประวัตินักแสดง", name);
    Ok(())
}
