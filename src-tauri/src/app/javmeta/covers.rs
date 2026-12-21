//! ปกหนังผู้ใหญ่ ดึงแล้วได้ปกมาด้วย ครอปปกตั้งให้ จับคู่กับเรื่องนั้นทันที (แผน docs/PLAN-2026-12-12-ปกหนังผู้ใหญ่อัตโนมัติ.md ขั้น 3 4 4.5 5 6)
//!
//! ไอเดียของพี่กัน (BUGS ข้อ 370.11) ไม่ต้องครอปเป็นไฟล์จริง เก็บรูปต้นฉบับกับค่ากรอบ รูปเดียวใช้ได้ทั้งปกนอนและปกตั้ง
//! จับคู่ผ่านระบบจับคู่ปกแบบ จับคู่อย่างเดียว (store link) ไฟล์หนังไม่ถูกแตะ · อยากได้ไฟล์จริงสั่งบันทึกปกตั้งเป็น PNG ความละเอียดเต็ม
//! FANZA มีปกสองแบบ ปกฉบับดาวน์โหลด (digital) กับปกกล่องดีวีดี (mono) อาร์ตต่างกันได้ทั้งที่เป็นเรื่องเดียวกัน ระบบโหลดทั้งสองแบบให้เลือก (BUGS ข้อ 374.1)
//! ปกชั่วคราว Now Printing ของเรื่องที่ยังไม่ออก ไม่เก็บเป็นปก นัดลองใหม่ทีหลัง (BUGS ข้อ 375 · ROADMAP ข้อ 20.9.8)
//! ปกเก็บถาวรที่ AppData/jav_covers ไม่อยู่ในแคชที่ปุ่มล้างแคชลบ

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::autocrop::{CropTruth, memory_all, memory_miss, memory_record, truth_record};
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::Compare;
// ตัวเตรียมปกแยกไป covers_prepare.rs ตัวจับคู่กับส่งออก PNG แยกไป covers_link.rs (BUGS ข้อ 692 694)
// ตัวตัดตามค่าครอปเต็มรูปกับตัวตรวจลายน้ำ แยกไป covers_img.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 430)
use super::covers_keep::{all_ids, reframe, reopen_if_changed};
use super::covers_spine::Spine;
// หารหัสภายในกับโหลดรูปปก แยกไป covers_url.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 444.1)
use super::covers_cands::{CandInput, CoverCand};
use super::{AskedSite, CoverSrc};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CoverRec {
    pub code: String,
    pub movie_id: String,
    /// หนังทุกไฟล์ที่รหัสนี้ (แผ่น 1 แผ่น 2 หรือสองความละเอียด) · จับคู่ปกให้ทุกไฟล์ (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
    pub movie_ids: Vec<String>,
    /// ปกฉบับดาวน์โหลด หรือปกจากเว็บอื่น (JavDB)
    pub digital: Option<String>,
    /// ปกกล่องดีวีดี
    pub dvd: Option<String>,
    /// digital · dvd
    pub chosen: String,
    pub x: f32,
    pub w: f32,
    pub method: String,
    pub confident: bool,
    /// ปกตั้งที่จับคู่ไว้ถูกบีบลง 2 : 3 หรือปกนอนถูกตัดลง 16 : 9 (BUGS ข้อ 694 694.7) · คิดตอนส่งให้หน้าจอ ค่าที่เก็บไม่ใช้
    pub squeezed: bool,
    /// คนกดยืนยันในหน้าตรวจทานแล้ว
    pub confirmed: bool,
    pub linked: bool,
    pub now_printing: bool,
    /// เวลา unix ที่ควรลองดึงปกใหม่ (Now Printing)
    pub retry_after: u64,
    /// ปกฉบับดาวน์โหลดเทียบกับปกกล่องดีวีดี
    pub between: Option<Compare>,
    /// ปกที่เลือกเทียบกับปกเดิมของหนังในเครื่อง
    pub existing: Option<Compare>,
    pub existing_path: Option<String>,
    /// ลายน้ำบนปกฉบับดาวน์โหลดหรือปกจากเว็บ เช่น javdb.com (BUGS ข้อ 391.1) · ว่างคือไม่มี
    pub watermark: String,
    /// ค่าครอปเต็มรูปที่คนตั้งเอง ขอบสี่ด้าน หมุน พลิก เอียง (BUGS ข้อ 404.1 404.2) · ว่างคือสูงเต็มภาพตาม x w
    pub geo: Option<crate::cover::poster_image::Geometry>,
    pub note: String,
    pub at: u64,
    /// ปกจากทุกเว็บที่โหลดมาให้เลือก ไฟล์เดียวกันเป๊ะรวมเป็นตัวเดียว (BUGS ข้อ 476.1 476.3 · covers_cands.rs)
    pub cands: Vec<CoverCand>,
    /// คนกดเลือกแบบปกเอง ดึงซ้ำไม่เปลี่ยนแบบที่เลือก แม้ยังไม่ยืนยัน (BUGS ข้อ 476 ข้อเสนอ 5)
    pub picked: bool,
    /// สันกล่องของปกที่ใช้อยู่ ว่างคือไม่มีสัน (covers_spine.rs) · spine_done หาแล้ว
    pub spine: Option<Spine>,
    pub spine_done: bool,
    /// เว็บที่ถามตอนดึงครั้งล่าสุด ครบทุกเว็บ (BUGS ข้อ 771)
    pub asked: Vec<AskedSite>,
    /// เวลาของการดึงครั้งล่าสุด (มิลลิวินาที) ทั้งหมด กับเฉพาะช่วงถามเว็บ (BUGS ข้อ 778)
    pub took_ms: u64,
    pub web_ms: u64,
    /// ปกบนชั้นเป็นของที่คนจับคู่ไว้เอง · ask_over ดึงใหม่แล้วปกเปลี่ยน กดจับคู่ต้องถามก่อนทับ · kept คนเลือกเก็บภาพเดิมแล้ว (BUGS ข้อ 794)
    pub by_user: bool,
    pub ask_over: bool,
    pub kept: bool,
}

static LOCK: Mutex<()> = Mutex::new(());

pub(super) fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

pub(super) fn dir_of(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลไม่ได้ {e}"))?
        .join("jav_covers");
    fs::create_dir_all(&d).map_err(|e| format!("สร้างโฟลเดอร์ปกไม่ได้ {e}"))?;
    Ok(d)
}

fn list_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(dir_of(app)?.join("covers.json"))
}

/// อ่านทะเบียนปก · ไฟล์หลักเสียใช้ .bak · เสียทั้งคู่ได้ค่าว่าง (ใช้ตอนแสดงหรืออ่านรายการเดียว ไม่บันทึก)
pub fn read_all(app: &AppHandle) -> BTreeMap<String, CoverRec> {
    list_file(app)
        .map(|p| super::jsonfile::read_or_default(&p))
        .unwrap_or_default()
}

/// บันทึกแบบปลอดภัย · อ่านทะเบียนเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
pub(super) fn save_rec(app: &AppHandle, rec: &CoverRec) -> Result<(), String> {
    let _one = LOCK.lock_or_recover();
    super::jsonfile::update::<BTreeMap<String, CoverRec>>(&list_file(app)?, |all| {
        all.insert(rec.code.clone(), rec.clone());
    })
}

/// เก็บสันกับผลของเครตต่อใบที่หาได้ · ระหว่างหาคนเปลี่ยนปกหรือกรอบไปแล้ว ไม่เก็บ
pub(super) fn set_spine(app: &AppHandle, seen: &CoverRec, spine: Option<Spine>) {
    let Ok(path) = list_file(app) else { return };
    let _one = LOCK.lock_or_recover();
    let _ = super::jsonfile::update::<BTreeMap<String, CoverRec>>(&path, |all| {
        if let Some(r) = all.get_mut(&seen.code)
            && r.chosen == seen.chosen
            && r.x == seen.x
            && r.geo == seen.geo
            && r.at == seen.at
        {
            r.spine = spine;
            r.spine_done = true;
            r.cands.clone_from(&seen.cands);
        }
    });
}

pub(super) fn file_key(code: &str) -> String {
    code.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect()
}

/// ค่ายจากรหัส CAWB-026 คือ CAWB
pub(super) fn label_of(code: &str) -> &str {
    code.rsplit_once('-').map_or("", |(l, _)| l)
}

/// ดึงปกของเรื่องนี้ ทั้งปกฉบับดาวน์โหลดกับปกกล่องดีวีดี หาจุดครอป เทียบกับปกเดิมในเครื่อง · ยังไม่จับคู่
#[tauri::command]
pub async fn jav_cover_prepare(
    app: AppHandle,
    movie_id: String,
    code: String,
    cover_url: String,
    covers: Option<Vec<CoverSrc>>,
    asked: Option<Vec<AskedSite>>,
    web_ms: Option<u64>,
) -> Result<CoverRec, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online {
        return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into());
    }
    let got = super::covers_prepare::Got {
        cover_url,
        covers: covers.unwrap_or_default(),
        asked: asked.unwrap_or_default(),
        web_ms: web_ms.unwrap_or_default(),
        local: None,
    };
    tauri::async_runtime::spawn_blocking(move || {
        super::covers_prepare::prepare(&app, &movie_id, &code, got, &proxy)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ปกของหนังที่ยังอยู่ในคลัง · หนังที่ถอดไดรฟ์ออกยังอยู่ในคลังแบบหาไฟล์ไม่เจอ จึงไม่หาย · ปกของหนังที่เอาออกจากคลังแล้วไม่แสดง
/// ทะเบียนปกเสียทั้งไฟล์หลักและสำรอง ตอบข้อผิดพลาดให้หน้าจอบอก ไม่ขึ้นเป็นรายการว่างเงียบ ๆ (AUDIT-2026-12-12 ข้อ 10)
#[tauri::command]
pub fn jav_cover_list(app: AppHandle) -> Result<Vec<CoverRec>, String> {
    let ids: std::collections::HashSet<String> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .map(|m| m.id.clone())
        .collect();
    let all = super::jsonfile::load::<BTreeMap<String, CoverRec>>(&list_file(&app)?)?.data;
    super::covers_spine::fill_missing(&app);
    // ปกที่จับคู่ไว้ก่อนแก้ BUGS ข้อ 694 ถูกบีบอยู่ หน้าตรวจทานมีปุ่มแก้ทีเดียว
    let squeezed: std::collections::HashSet<String> = {
        let linked: Vec<(String, Vec<crate::cover::link::LinkedCover>)> = app
            .state::<Arc<LibraryStore>>()
            .movies
            .lock_peek()
            .iter()
            .map(|m| (m.id.clone(), m.linked.clone()))
            .collect();
        linked
            .into_iter()
            .filter(|(_, l)| {
                l.iter().any(super::covers_link::is_squeezed) || super::covers_link::wide_cut(l)
            })
            .map(|(id, _)| id)
            .collect()
    };
    Ok(all
        .into_values()
        .filter(|r| all_ids(r).iter().any(|i| ids.contains(i)))
        .map(|r| {
            let sq = all_ids(&r).iter().any(|i| squeezed.contains(i));
            CoverRec { squeezed: sq, ..r }
        })
        .collect())
}

/// สิ่งที่เปลี่ยนในหนึ่งครั้งของ jav_cover_update ช่องที่ไม่ส่งคงค่าเดิม
#[derive(serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CoverPatch {
    pub chosen: Option<String>,
    pub x: Option<f32>,
    pub w: Option<f32>,
    pub confirmed: Option<bool>,
    pub geo: Option<crate::cover::poster_image::Geometry>,
    pub keep_old: Option<bool>,
}

/// เปลี่ยนแบบปกที่เลือก ขยับกรอบ หรือกดยืนยัน · เปลี่ยนใบปกแล้วคิดกรอบใหม่จากใบนั้น เปิดรูปอ่านจริงจึงทำนอกเธรดหน้าจอ · ยืนยันแล้วจดลงที่จำตามค่าย กรอบที่คนขยับนับว่าระบบเดาพลาด
#[tauri::command(async)]
pub fn jav_cover_update(
    app: AppHandle,
    code: String,
    patch: CoverPatch,
) -> Result<CoverRec, String> {
    let CoverPatch {
        chosen,
        x,
        w,
        confirmed,
        geo,
        keep_old,
    } = patch;
    let mut rec = read_all(&app)
        .remove(&code.trim().to_ascii_uppercase())
        .ok_or("ไม่เจอปกของรหัสนี้")?;
    let old = rec.clone();
    if let Some(c) = chosen.filter(|c| c == "digital" || c == "dvd" || c.starts_with("cand:")) {
        if !has_choice(&rec, &c) {
            return Err("ไม่มีปกแบบนี้".into());
        }
        rec.chosen = c;
        rec.picked = true;
        if rec.chosen != old.chosen && x.is_none() && w.is_none() && geo.is_none() {
            reframe(&old, &mut rec, memory_all(&app).get(label_of(&old.code)));
        }
    }
    // ครอปเต็มรูป (กรอบเล็ก หรือหน้าต่างครอปของโปรแกรม) เก็บทั้งชุด ขอบซ้ายกับความกว้างใช้จดเรียนรู้ · ส่งแค่ x w คือกลับไปสูงเต็มภาพ (BUGS ข้อ 404.1 404.2)
    let (x, w) = match &geo {
        Some(g) => (Some(g.x as f32), Some(g.w as f32)),
        None => (x, w),
    };
    // ค่าเพี้ยน NaN Infinity ไม่ใช้ (Gemini ชี้ BUGS ข้อ 547)
    let (x, w) = (x.filter(|v| v.is_finite()), w.filter(|v| v.is_finite()));
    let had_geo = rec.geo.is_some();
    if geo.is_some() {
        rec.geo = geo;
    } else if x.is_some() || w.is_some() {
        rec.geo = None;
    }
    let moved = rec.geo.is_some()
        || had_geo
        || x.is_some_and(|v| (v - rec.x).abs() > 0.0005)
        || w.is_some_and(|v| (v - rec.w).abs() > 0.0005);
    let guess_method = if rec.method == "manual" {
        String::new()
    } else {
        rec.method.clone()
    };
    let guess_x = rec.x;
    if let Some(v) = x {
        rec.x = v.clamp(0.0, 0.95);
    }
    if let Some(v) = w {
        rec.w = v;
    }
    // บีบความกว้างทุกครั้ง แม้รอบนี้ส่งแค่ขอบซ้าย กรอบไม่ทะลุขอบขวาของรูป (เดิมเลื่อนขอบซ้ายอย่างเดียว x + w เกิน 1 ได้ · Gemini ชี้ BUGS ข้อ 547)
    rec.w = fit_w(rec.x, rec.w);
    if moved {
        rec.method = "manual".into();
    }
    if confirmed == Some(true) {
        rec.confirmed = true;
        let label = label_of(&rec.code).to_string();
        // กรอบที่คนยืนยันหรือครอปเองคือคำตอบที่ถูก จำเป็นตำแหน่งของค่ายนี้ · ถ้าคนขยับจากที่ระบบเดา นับว่าระบบพลาดด้วย (BUGS ข้อ 382)
        memory_record(&app, &label, rec.x, rec.w, true);
        if moved {
            memory_miss(&app, &label);
        }
        if let Some(p) = chosen_path(&rec)
            && let Ok((iw, ih)) = super::covers_url::image_dims(&p)
        {
            truth_record(
                &app,
                CropTruth {
                    code: rec.code.clone(),
                    file: p,
                    width: iw,
                    height: ih,
                    x_px: (rec.x * iw as f32).round() as u32,
                    w_px: (rec.w * iw as f32).round() as u32,
                    source: if rec.method == "manual" {
                        "manual".into()
                    } else {
                        "confirmed".into()
                    },
                    guess_method,
                    guess_x_px: (guess_x * iw as f32).round() as u32,
                    at: now(),
                },
            );
        }
    } else if confirmed == Some(false) {
        rec.confirmed = false;
    }
    reopen_if_changed(&old, &mut rec, confirmed == Some(true));
    rec.kept |= keep_old == Some(true);
    save_rec(&app, &rec)?;
    Ok(rec)
}

pub(super) fn chosen_path(rec: &CoverRec) -> Option<String> {
    match rec.chosen.as_str() {
        "dvd" => rec.dvd.clone(),
        c if c.starts_with("cand:") => cand_path(rec, c)
            .or_else(|| rec.dvd.clone())
            .or_else(|| rec.digital.clone()),
        _ => rec.digital.clone(),
    }
}

/// ชื่อแบบปกที่ใช้ บอกในบันทึกการใช้งาน
pub(super) fn chosen_label(rec: &CoverRec) -> String {
    match rec.chosen.as_str() {
        "dvd" => "กล่องดีวีดี".into(),
        "digital" => "ฉบับดาวน์โหลด".into(),
        c => rec
            .cands
            .iter()
            .find(|x| Some(x.id.as_str()) == c.strip_prefix("cand:"))
            .map_or_else(
                || "ฉบับดาวน์โหลด".into(),
                |x| format!("จาก {}", x.sites.join(" + ")),
            ),
    }
}

/// มีรูปของแบบนี้ไหม digital dvd หรือ cand:<id>
pub(super) fn has_choice(rec: &CoverRec, c: &str) -> bool {
    match c {
        "dvd" => rec.dvd.is_some(),
        "digital" => rec.digital.is_some(),
        _ => cand_path(rec, c).is_some(),
    }
}

/// ไฟล์ของตัวเลือก cand:<id>
pub(super) fn cand_path(rec: &CoverRec, chosen: &str) -> Option<String> {
    let id = chosen.strip_prefix("cand:")?;
    rec.cands
        .iter()
        .find(|c| c.id == id)
        .map(|c| c.path.clone())
}

/// รูปที่จะโหลดเป็นตัวเลือก · ปกทุกเว็บตามลำดับ (ปกที่โหลดไว้แล้วไม่โหลดซ้ำ) แล้วปกกล่องดีวีดีของ FANZA
/// ข้อมูลเก่าที่ยังไม่มีรายการปก ใช้ปกหลักเป็นตัวเลือกแรก
pub(super) fn cand_inputs(
    cover_url: &str,
    covers: &[CoverSrc],
    digital: Option<&str>,
    dvd_url: &str,
    dvd: Option<&str>,
) -> Vec<CandInput> {
    let mut v: Vec<CandInput> = covers
        .iter()
        .filter(|c| c.url.starts_with("http"))
        .map(|c| CandInput {
            site: c.site.clone(),
            url: c.url.clone(),
            path: if c.url == cover_url {
                digital.map(str::to_string)
            } else {
                None
            },
        })
        .collect();
    // ปกหลักยังไม่อยู่ในรายการ (เว็บอื่นมีปกแต่คนละลิงก์) เพิ่มเข้าไป · เดิมเพิ่มเฉพาะตอนรายการว่าง ปกหลักหาย (Gemini ชี้ BUGS ข้อ 547)
    if !v.iter().any(|x| x.url == cover_url) && cover_url.starts_with("http") && digital.is_some() {
        v.push(CandInput {
            site: "ปกฉบับดาวน์โหลด".into(),
            url: cover_url.into(),
            path: digital.map(str::to_string),
        });
    }
    if let Some(p) = dvd {
        v.push(CandInput {
            site: "FANZA รูปเล็ก".into(),
            url: dvd_url.into(),
            path: Some(p.to_string()),
        });
    }
    v
}

/// จับคู่ปกกับหนังผ่านระบบจับคู่ปก แบบจับคู่อย่างเดียว ไม่เขียนไฟล์ · ปกนอนคือรูปเต็ม ปกตั้งคือกรอบที่ครอป
#[tauri::command]
pub async fn jav_cover_link(app: AppHandle, code: String) -> Result<CoverRec, String> {
    super::covers_link::link(app, code).await
}

/// บันทึกปกตั้งเป็นไฟล์ PNG ความละเอียดเต็มข้างไฟล์หนัง ชื่อ <ชื่อหนัง>-poster.png (พี่กันสั่ง "ถ้าอยากครอบจริงๆก็สามารุคลิปขวากดได้ ก็จะได้ PNG")
#[tauri::command]
pub async fn jav_cover_export_png(app: AppHandle, code: String) -> Result<String, String> {
    super::covers_link::export_png(app, code).await
}

/// ความกว้างกรอบที่ไม่ทะลุขอบขวา · อย่างน้อย 5% ของรูป ค่าเพี้ยนใช้ครึ่งรูป
pub(crate) fn fit_w(x: f32, w: f32) -> f32 {
    let w = if w.is_finite() { w } else { 0.5 };
    w.clamp(0.05, (1.0 - x).max(0.05))
}

#[cfg(test)]
#[path = "covers_tests.rs"]
mod tests;
