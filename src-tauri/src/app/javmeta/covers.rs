//! ปกหนังผู้ใหญ่ ดึงแล้วได้ปกมาด้วย ครอปปกตั้งให้ จับคู่กับเรื่องนั้นทันที (แผน docs/PLAN-2026-12-12-ปกหนังผู้ใหญ่อัตโนมัติ.md ขั้น 3 4 4.5 5 6)
//!
//! ไอเดียของพี่กัน (BUGS ข้อ 370.11) ไม่ต้องครอปเป็นไฟล์จริง เก็บรูปต้นฉบับกับค่ากรอบ รูปเดียวใช้ได้ทั้งปกนอนและปกตั้ง
//! จับคู่ผ่านระบบจับคู่ปกแบบ จับคู่อย่างเดียว (store link) ไฟล์หนังไม่ถูกแตะ · อยากได้ไฟล์จริงสั่งบันทึกปกตั้งเป็น PNG ความละเอียดเต็ม
//! FANZA มีปกสองแบบ ปกฉบับดาวน์โหลด (digital) กับปกกล่องดีวีดี (mono) อาร์ตต่างกันได้ทั้งที่เป็นเรื่องเดียวกัน ระบบโหลดทั้งสองแบบให้เลือก (BUGS ข้อ 374.1)
//! ปกชั่วคราว Now Printing ของเรื่องที่ยังไม่ออก ไม่เก็บเป็นปก นัดลองใหม่ทีหลัง (BUGS ข้อ 375 · ROADMAP ข้อ 20.9.8)
//! ปกเก็บถาวรที่ AppData/jav_covers ไม่อยู่ในแคชที่ปุ่มล้างแคชลบ

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::autocrop::{guess, memory_all, memory_miss, memory_record, truth_record, CropTruth};
use super::prefix;
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::media::imghash::{compare, open, Compare};
// ตัวตัดตามค่าครอปเต็มรูปกับตัวตรวจลายน้ำ แยกไป covers_img.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 430)
pub use super::covers_img::watermark_of;
use super::covers_img::crop_geo;
use super::covers_keep::{all_ids, keep_manual, merge_ids};
// หารหัสภายในกับโหลดรูปปก แยกไป covers_url.rs ให้ไฟล์นี้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 444.1)
use super::covers_url::{cid_in_url, dvd_cids, fetch_image, ps_url};
use super::covers_cands::{bigger, build as build_cands, CandInput, CoverCand};
use super::CoverSrc;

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
}

static LOCK: Mutex<()> = Mutex::new(());

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub(super) fn dir_of(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_local_data_dir().map_err(|e| format!("หาโฟลเดอร์เก็บข้อมูลไม่ได้ {e}"))?.join("jav_covers");
    fs::create_dir_all(&d).map_err(|e| format!("สร้างโฟลเดอร์ปกไม่ได้ {e}"))?;
    Ok(d)
}

fn list_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(dir_of(app)?.join("covers.json"))
}

/// อ่านทะเบียนปก · ไฟล์หลักเสียใช้ .bak · เสียทั้งคู่ได้ค่าว่าง (ใช้ตอนแสดงหรืออ่านรายการเดียว ไม่บันทึก)
pub fn read_all(app: &AppHandle) -> BTreeMap<String, CoverRec> {
    list_file(app).map(|p| super::jsonfile::read_or_default(&p)).unwrap_or_default()
}

/// บันทึกแบบปลอดภัย · อ่านทะเบียนเดิมไม่ได้ทั้งไฟล์หลักและสำรอง ไม่บันทึกทับ (AUDIT-2026-12-12 ข้อ 10 · BUGS ข้อ 441.1)
fn save_rec(app: &AppHandle, rec: &CoverRec) -> Result<(), String> {
    let _one = LOCK.lock_or_recover();
    super::jsonfile::update::<BTreeMap<String, CoverRec>>(&list_file(app)?, |all| { all.insert(rec.code.clone(), rec.clone()); })
}

fn file_key(code: &str) -> String {
    code.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' { c } else { '_' }).collect()
}

/// ดึงปกของเรื่องนี้ ทั้งปกฉบับดาวน์โหลดกับปกกล่องดีวีดี หาจุดครอป เทียบกับปกเดิมในเครื่อง · ยังไม่จับคู่
#[tauri::command]
pub async fn jav_cover_prepare(app: AppHandle, movie_id: String, code: String, cover_url: String, covers: Option<Vec<CoverSrc>>) -> Result<CoverRec, String> {
    let (online, proxy) = {
        let s = app.state::<SettingsStore>();
        let g = s.current.lock_or_recover();
        (g.jav_online_enabled, g.jav_proxy.clone())
    };
    if !online { return Err("ปิดการออกเน็ตอยู่ในหน้าตั้งค่าคลังหนังผู้ใหญ่".into()); }
    let covers = covers.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || prepare(&app, &movie_id, &code, &cover_url, &covers, &proxy))
        .await
        .map_err(|e| e.to_string())?
}

/// โหลดลงไฟล์ชั่วคราวก่อน ผ่านการตรวจแล้วค่อยย้ายมาทับไฟล์ปลายทาง · ดึงซ้ำแล้วได้ Now Printing หรือรูปเสีย ไฟล์ปกเดิมไม่หาย
/// (เดิมโหลดทับตรง ตัวโหลดลบไฟล์ปลายทางตอนรูปไม่ผ่าน ปกที่เคยมีหาย · Gemini ชี้ BUGS ข้อ 547)
fn fetch_into(url: &str, dest: &Path, proxy: &str, want_wide: bool) -> Result<Option<(u32, u32)>, String> {
    let tmp = dest.with_extension("new.jpg");
    let r = fetch_image(url, &tmp, proxy, want_wide);
    match &r {
        Ok(Some(_)) => {
            let _ = fs::remove_file(dest);
            fs::rename(&tmp, dest).map_err(|e| format!("บันทึกรูปปกไม่ได้ {e}"))?;
        }
        _ => {
            let _ = fs::remove_file(&tmp);
        }
    }
    r
}

fn prepare(app: &AppHandle, movie_id: &str, code: &str, cover_url: &str, covers: &[CoverSrc], proxy: &str) -> Result<CoverRec, String> {
    let code = code.trim().to_ascii_uppercase();
    if code.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนเตรียมปก".into());
    }
    let dir = dir_of(app)?;
    let key = file_key(&code);
    let mut rec = CoverRec { code: code.clone(), movie_id: movie_id.to_string(), at: now(), ..Default::default() };
    // รายการเดิมของรหัสนี้ · ใช้คงกรอบที่คนครอปเองหรือยืนยันแล้ว (AUDIT-2026-12-12 ข้อ 8 · BUGS ข้อ 441.2)
    let old = read_all(app).remove(&code);
    // ไฟล์อื่นของรหัสเดียวกันที่เคยเตรียมปกไว้ คงไว้ในรายการ ไม่ทับด้วยไฟล์ล่าสุด
    rec.movie_ids = merge_ids(old.as_ref(), movie_id);
    let mut notes = vec![];
    let mut np = false;
    // ปกฉบับดาวน์โหลด หรือปกจากเว็บที่ดึงข้อมูลได้
    let mut digital_ps = None;
    if cover_url.starts_with("http") {
        let dest = dir.join(format!("{key}.jpg"));
        match fetch_into(cover_url, &dest, proxy, true) {
            Ok(Some(_)) => {
                rec.digital = Some(dest.to_string_lossy().to_string());
                if let Some(u) = ps_url(cover_url) {
                    let p = dir.join(format!("{key}-ps.jpg"));
                    if fetch_into(&u, &p, proxy, false).ok().flatten().is_some() { digital_ps = Some(p); }
                }
            }
            Ok(None) => np = true,
            Err(e) => notes.push(format!("ปกฉบับดาวน์โหลด {e}")),
        }
    }
    // ปกกล่องดีวีดี ลองรหัสภายในหลายแบบ เจอแบบแรกหยุด
    let mut dvd_ps = None;
    let mut dvd_url = String::new();
    for cid in dvd_cids(app, &code, cid_in_url(cover_url).as_deref()) {
        let url = format!("https://pics.dmm.co.jp/mono/movie/adult/{cid}/{cid}pl.jpg");
        let dest = dir.join(format!("{key}-dvd.jpg"));
        if let Ok(Some(_)) = fetch_into(&url, &dest, proxy, true) {
            rec.dvd = Some(dest.to_string_lossy().to_string());
            dvd_url = url.clone();
            let p = dir.join(format!("{key}-dvd-ps.jpg"));
            if fetch_into(&url.replace("pl.jpg", "ps.jpg"), &p, proxy, false).ok().flatten().is_some() { dvd_ps = Some(p); }
            prefix::learn_from_name(app, &format!("{cid}pl.jpg"), "ปกกล่องดีวีดีที่โหลดได้");
            break;
        }
    }
    // ปกหลักกับปกดีวีดีโหลดไม่ได้ทั้งคู่ ลองปกจากเว็บอื่นก่อนยอมแพ้ ใช้ตัวที่ใหญ่ที่สุดที่ไม่มีลายน้ำเป็นปกฉบับดาวน์โหลด (Gemini ชี้ BUGS ข้อ 547)
    if rec.digital.is_none() && rec.dvd.is_none() && covers.iter().any(|c| c.url.starts_with("http") && c.url != cover_url) {
        let others: Vec<CoverSrc> = covers.iter().filter(|c| c.url != cover_url).cloned().collect();
        let cands = build_cands(&dir, &key, &cand_inputs("", &others, None, "", None), proxy);
        if let Some(c) = bigger(&cands, 0).or_else(|| cands.first()) {
            rec.digital = Some(c.path.clone());
            notes.push(format!("ปกหลักโหลดไม่ได้ ใช้ปกจาก {}", c.sites.join(" + ")));
        }
    }
    if rec.digital.is_none() && rec.dvd.is_none() {
        // ดึงซ้ำแล้วโหลดปกไม่ได้ แต่เคยมีปกแล้ว คงของเดิมทั้งหมด ไม่ล้างปกกับกรอบที่ทำไว้
        if let Some(mut o) = old.filter(|o| o.digital.is_some() || o.dvd.is_some()) {
            o.note = format!("ดึงซ้ำแล้วโหลดปกใหม่ไม่ได้ ใช้ปกเดิม {}", notes.join(" · ")).trim().to_string();
            o.movie_ids = rec.movie_ids.clone();
            save_rec(app, &o)?;
            return Ok(o);
        }
        rec.now_printing = np;
        rec.retry_after = if np { now() + 3 * 86_400 } else { 0 };
        rec.note = if np { "ปกยังเป็นรูปแทนที่ Now Printing จะลองใหม่ทีหลัง".into() } else { format!("โหลดปกไม่ได้ {}", notes.join(" · ")) };
        save_rec(app, &rec)?;
        return Ok(rec);
    }
    // สองแบบเทียบกัน
    if let (Some(a), Some(b)) = (&rec.digital, &rec.dvd)
        && let (Ok(ia), Ok(ib)) = (open(a), open(b))
    {
        rec.between = Some(compare(&ia, &ib));
    }
    // ปกเดิมของหนังในเครื่อง
    let existing = app.state::<Arc<LibraryStore>>().movies.lock_peek().iter().find(|m| m.id == movie_id).and_then(|m| m.thumb.clone());
    rec.existing_path = existing.clone();
    rec.watermark = watermark_of(cover_url).unwrap_or_default().to_string();
    // ลำดับ ปกที่ไม่มีลายน้ำก่อน ในบรรดาที่ไม่มีลายน้ำ ปกกล่องดีวีดีก่อน เป็นแบบที่พี่กันโหลดเก็บไว้ (BUGS ข้อ 391 391.1 พี่กัน "ดูที่ลลายน้ำ ถ้ามีจะเป้นตัวเลือกรอง")
    let mut pick = if rec.dvd.is_some() { "dvd" } else { "digital" };
    if let Some(ex) = existing.as_deref().and_then(|p| open(p).ok()) {
        let cd = rec.digital.as_deref().and_then(|p| open(p).ok()).map(|i| compare(&i, &ex));
        let cv = rec.dvd.as_deref().and_then(|p| open(p).ok()).map(|i| compare(&i, &ex));
        // ปกเดิมตรงกับแบบไหนมากกว่า เลือกแบบนั้น
        // ปกเดิมในเครื่องตรงกับปกฉบับดาวน์โหลดชัดกว่า และปกนั้นไม่มีลายน้ำ ใช้แบบนั้นแทน
        if let (Some(d), Some(v)) = (&cd, &cv)
            && rec.watermark.is_empty()
            && d.dhash + d.ahash + 6 < v.dhash + v.ahash
        {
            pick = "digital";
        }
        rec.existing = if pick == "dvd" { cv } else { cd };
    }
    rec.chosen = pick.to_string();
    // ปกจากทุกเว็บเป็นตัวเลือก ตัวที่ใหญ่กว่าปกที่เลือกชัดเจนและไม่มีลายน้ำใช้แทน (BUGS ข้อ 476.1 · covers_cands.rs)
    rec.cands = build_cands(&dir, &key, &cand_inputs(cover_url, covers, rec.digital.as_deref(), &dvd_url, rec.dvd.as_deref()), proxy);
    let cur_w = chosen_path(&rec).and_then(|p| super::covers_url::image_dims(p).ok()).map(|d| d.0).unwrap_or(0);
    if let Some(c) = bigger(&rec.cands, cur_w) {
        rec.chosen = format!("cand:{}", c.id);
    }
    // คนกดเลือกแบบปกไว้ (ยังไม่ยืนยันก็ตาม) คงแบบที่เลือก ก่อนคิดกรอบ กรอบจึงคิดจากรูปที่เลือก (BUGS ข้อ 476 ข้อเสนอ 5)
    if let Some(o) = old.as_ref().filter(|o| o.picked && has_choice(&rec, &o.chosen)) {
        rec.chosen = o.chosen.clone();
        rec.picked = true;
    }
    // ครอป
    let label = code.rsplit_once('-').map(|(l, _)| l.to_string()).unwrap_or_default();
    let mem = memory_all(app).get(&label).cloned();
    let (full_path, ps) = match rec.chosen.as_str() {
        "dvd" => (rec.dvd.clone(), dvd_ps),
        "digital" => (rec.digital.clone(), digital_ps),
        _ => (chosen_path(&rec), None),
    };
    if let Some(fp) = full_path {
        let full = open(&fp)?;
        let small = ps.and_then(|p| open(&p.to_string_lossy()).ok());
        // หน้านักแสดงช่วยครอปตอนสันกล่องไม่มั่นใจหรือไม่เจอ (AUDIT-2026-12-12 ข้อ 74 · BUGS ข้อ 464.5)
        let g = guess(&full, small.as_ref(), mem.as_ref(), &|| super::face::center_of(app, &full, proxy));
        rec.x = g.x;
        rec.w = g.w;
        rec.method = g.method;
        rec.confident = g.confident;
    }
    if let Some(o) = &old { keep_manual(o, &mut rec); }
    // ผลเทียบกับปกเดิมในเครื่อง คิดจากแบบที่เลือกสุดท้าย (หลังคงแบบที่คนเลือกไว้) กับปกในเครื่องตอนนี้
    // เดิมยกผลของรอบเก่ามา ปกในเครื่องถูกลบไปแล้วก็ยังค้าง หรือคิดจากแบบที่ไม่ใช่แบบที่เลือก (Gemini ชี้ BUGS ข้อ 544)
    rec.existing = rec.existing_path.as_deref().and_then(|p| open(p).ok()).and_then(|ex| chosen_path(&rec).and_then(|p| open(&p).ok()).map(|i| compare(&i, &ex)));
    rec.note = notes.join(" · ");
    save_rec(app, &rec)?;
    actlog::note("เตรียมปกหนังผู้ใหญ่", &format!("{code} · ปกดาวน์โหลด {} · ปกดีวีดี {} · ครอปด้วย {} {}", rec.digital.is_some(), rec.dvd.is_some(), rec.method, if rec.confident { "มั่นใจ" } else { "ไม่มั่นใจ" }));
    Ok(rec)
}

/// ปกของหนังที่ยังอยู่ในคลัง · หนังที่ถอดไดรฟ์ออกยังอยู่ในคลังแบบหาไฟล์ไม่เจอ จึงไม่หาย · ปกของหนังที่เอาออกจากคลังแล้วไม่แสดง
/// ทะเบียนปกเสียทั้งไฟล์หลักและสำรอง ตอบข้อผิดพลาดให้หน้าจอบอก ไม่ขึ้นเป็นรายการว่างเงียบ ๆ (AUDIT-2026-12-12 ข้อ 10)
#[tauri::command]
pub fn jav_cover_list(app: AppHandle) -> Result<Vec<CoverRec>, String> {
    let ids: std::collections::HashSet<String> = app.state::<Arc<LibraryStore>>().movies.lock_peek().iter().map(|m| m.id.clone()).collect();
    let all = super::jsonfile::load::<BTreeMap<String, CoverRec>>(&list_file(&app)?)?.data;
    Ok(all.into_values().filter(|r| all_ids(r).iter().any(|i| ids.contains(i))).collect())
}

/// เปลี่ยนแบบปกที่เลือก ขยับกรอบ หรือกดยืนยัน · ยืนยันแล้วจดลงที่จำตามค่าย กรอบที่คนขยับนับว่าระบบเดาพลาด
#[tauri::command]
pub fn jav_cover_update(app: AppHandle, code: String, chosen: Option<String>, x: Option<f32>, w: Option<f32>, confirmed: Option<bool>, geo: Option<crate::cover::poster_image::Geometry>) -> Result<CoverRec, String> {
    let mut rec = read_all(&app).remove(&code.trim().to_ascii_uppercase()).ok_or("ไม่เจอปกของรหัสนี้")?;
    if let Some(c) = chosen.filter(|c| c == "digital" || c == "dvd" || c.starts_with("cand:")) {
        if !has_choice(&rec, &c) { return Err("ไม่มีปกแบบนี้".into()); }
        rec.chosen = c;
        rec.picked = true;
    }
    // ครอปเต็มรูป (กรอบเล็ก หรือหน้าต่างครอปของโปรแกรม) เก็บทั้งชุด ขอบซ้ายกับความกว้างใช้จดเรียนรู้ · ส่งแค่ x w คือกลับไปสูงเต็มภาพ (BUGS ข้อ 404.1 404.2)
    let (x, w) = match &geo {
        Some(g) => (Some(g.x as f32), Some(g.w as f32)),
        None => (x, w),
    };
    // ค่าเพี้ยน NaN Infinity ไม่ใช้ (Gemini ชี้ BUGS ข้อ 547)
    let (x, w) = (x.filter(|v| v.is_finite()), w.filter(|v| v.is_finite()));
    let had_geo = rec.geo.is_some();
    if geo.is_some() { rec.geo = geo; } else if x.is_some() || w.is_some() { rec.geo = None; }
    let moved = rec.geo.is_some() || had_geo || x.is_some_and(|v| (v - rec.x).abs() > 0.0005) || w.is_some_and(|v| (v - rec.w).abs() > 0.0005);
    let guess_method = if rec.method == "manual" { String::new() } else { rec.method.clone() };
    let guess_x = rec.x;
    if let Some(v) = x { rec.x = v.clamp(0.0, 0.95); }
    if let Some(v) = w { rec.w = v; }
    // บีบความกว้างทุกครั้ง แม้รอบนี้ส่งแค่ขอบซ้าย กรอบไม่ทะลุขอบขวาของรูป (เดิมเลื่อนขอบซ้ายอย่างเดียว x + w เกิน 1 ได้ · Gemini ชี้ BUGS ข้อ 547)
    rec.w = fit_w(rec.x, rec.w);
    if moved { rec.method = "manual".into(); }
    if confirmed == Some(true) {
        rec.confirmed = true;
        let label = rec.code.rsplit_once('-').map(|(l, _)| l.to_string()).unwrap_or_default();
        // กรอบที่คนยืนยันหรือครอปเองคือคำตอบที่ถูก จำเป็นตำแหน่งของค่ายนี้ · ถ้าคนขยับจากที่ระบบเดา นับว่าระบบพลาดด้วย (BUGS ข้อ 382)
        memory_record(&app, &label, rec.x, rec.w, true);
        if moved { memory_miss(&app, &label); }
        if let Some(p) = chosen_path(&rec)
            && let Ok((iw, ih)) = super::covers_url::image_dims(&p)
        {
            truth_record(&app, CropTruth {
                code: rec.code.clone(), file: p, width: iw, height: ih,
                x_px: (rec.x * iw as f32).round() as u32, w_px: (rec.w * iw as f32).round() as u32,
                source: if rec.method == "manual" { "manual".into() } else { "confirmed".into() },
                guess_method, guess_x_px: (guess_x * iw as f32).round() as u32, at: now(),
            });
        }
    } else if confirmed == Some(false) {
        rec.confirmed = false;
    }
    save_rec(&app, &rec)?;
    Ok(rec)
}

pub(super) fn chosen_path(rec: &CoverRec) -> Option<String> {
    match rec.chosen.as_str() {
        "dvd" => rec.dvd.clone(),
        c if c.starts_with("cand:") => cand_path(rec, c).or_else(|| rec.dvd.clone()).or_else(|| rec.digital.clone()),
        _ => rec.digital.clone(),
    }
}

/// ชื่อแบบปกที่ใช้ บอกในบันทึกการใช้งาน
fn chosen_label(rec: &CoverRec) -> String {
    match rec.chosen.as_str() {
        "dvd" => "กล่องดีวีดี".into(),
        "digital" => "ฉบับดาวน์โหลด".into(),
        c => rec.cands.iter().find(|x| Some(x.id.as_str()) == c.strip_prefix("cand:")).map(|x| format!("จาก {}", x.sites.join(" + "))).unwrap_or_else(|| "ฉบับดาวน์โหลด".into()),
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
    rec.cands.iter().find(|c| c.id == id).map(|c| c.path.clone())
}

/// รูปที่จะโหลดเป็นตัวเลือก · ปกทุกเว็บตามลำดับ (ปกที่โหลดไว้แล้วไม่โหลดซ้ำ) แล้วปกกล่องดีวีดีของ FANZA
/// ข้อมูลเก่าที่ยังไม่มีรายการปก ใช้ปกหลักเป็นตัวเลือกแรก
fn cand_inputs(cover_url: &str, covers: &[CoverSrc], digital: Option<&str>, dvd_url: &str, dvd: Option<&str>) -> Vec<CandInput> {
    let mut v: Vec<CandInput> = covers
        .iter()
        .filter(|c| c.url.starts_with("http"))
        .map(|c| CandInput { site: c.site.clone(), url: c.url.clone(), path: if c.url == cover_url { digital.map(str::to_string) } else { None } })
        .collect();
    // ปกหลักยังไม่อยู่ในรายการ (เว็บอื่นมีปกแต่คนละลิงก์) เพิ่มเข้าไป · เดิมเพิ่มเฉพาะตอนรายการว่าง ปกหลักหาย (Gemini ชี้ BUGS ข้อ 547)
    if !v.iter().any(|x| x.url == cover_url) && cover_url.starts_with("http") && digital.is_some() {
        v.push(CandInput { site: "ปกฉบับดาวน์โหลด".into(), url: cover_url.into(), path: digital.map(str::to_string) });
    }
    if let Some(p) = dvd {
        v.push(CandInput { site: "FANZA กล่องดีวีดี".into(), url: dvd_url.into(), path: Some(p.to_string()) });
    }
    v
}

/// จับคู่ปกกับหนังผ่านระบบจับคู่ปก แบบจับคู่อย่างเดียว ไม่เขียนไฟล์ · ปกนอนคือรูปเต็ม ปกตั้งคือกรอบที่ครอป
#[tauri::command]
pub async fn jav_cover_link(app: AppHandle, code: String) -> Result<CoverRec, String> {
    use crate::cover::link::{link_confirm, link_pair, link_set_crop, LinkStore};
    use crate::cover::poster_image::Geometry;
    let mut rec = read_all(&app).remove(&code.trim().to_ascii_uppercase()).ok_or("ไม่เจอปกของรหัสนี้")?;
    let path = chosen_path(&rec).ok_or("ยังไม่มีรูปปก")?;
    // จับคู่ให้ทุกไฟล์ของรหัสนี้ที่ยังอยู่ในคลัง · เดิมจับคู่แค่ไฟล์ล่าสุด อีกไฟล์ค้างแต่นับว่าทำครบ (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
    let lib_ids: std::collections::HashSet<String> = app.state::<Arc<LibraryStore>>().movies.lock_peek().iter().map(|m| m.id.clone()).collect();
    let ids: Vec<String> = all_ids(&rec).into_iter().filter(|i| lib_ids.contains(i)).collect();
    if ids.is_empty() { return Err("ไม่รู้ว่าเป็นปกของหนังเรื่องไหน".into()); }
    let geo = match &rec.geo {
        Some(g) => Geometry { mode: "crop".into(), pad: "#f6dbe5".into(), ..g.clone() },
        None => Geometry { mode: "crop".into(), x: f64::from(rec.x), y: 0.0, w: f64::from(rec.w), h: 1.0, pad: "#f6dbe5".into(), ..Default::default() },
    };
    let mut failed = vec![];
    for id in &ids {
        link_pair(app.clone(), id.clone(), vec![path.clone()], "shelf".into()).await?;
        {
            let store = app.state::<Arc<LinkStore>>();
            let mut d = store.data.lock_strict()?;
            if let Some(r) = d.rows.iter_mut().find(|r| &r.id == id) { r.store_override = Some("link".into()); }
        }
        link_set_crop(app.clone(), id.clone(), "tall".into(), geo.clone(), Some("png".into()), None).await?;
        let res = link_confirm(app.clone(), id.clone()).await?;
        if res.failed > 0 { failed.push(res.notes.join(" · ")); }
    }
    if !failed.is_empty() {
        return Err(format!("จับคู่ปกไม่สำเร็จ {} จาก {} ไฟล์ {}", failed.len(), ids.len(), failed.join(" · ")));
    }
    rec.linked = true;
    save_rec(&app, &rec)?;
    actlog::note("จับคู่ปกหนังผู้ใหญ่", &format!("{} · ปก{} · กรอบ {:.3} {:.3}", rec.code, chosen_label(&rec), rec.x, rec.w));
    Ok(rec)
}

/// บันทึกปกตั้งเป็นไฟล์ PNG ความละเอียดเต็มข้างไฟล์หนัง ชื่อ <ชื่อหนัง>-poster.png (พี่กันสั่ง "ถ้าอยากครอบจริงๆก็สามารุคลิปขวากดได้ ก็จะได้ PNG")
#[tauri::command]
pub async fn jav_cover_export_png(app: AppHandle, code: String) -> Result<String, String> {
    let rec = read_all(&app).remove(&code.trim().to_ascii_uppercase()).ok_or("ไม่เจอปกของรหัสนี้")?;
    let src = chosen_path(&rec).ok_or("ยังไม่มีรูปปก")?;
    // ไฟล์แรกของรหัสนี้ที่ยังอยู่ในคลัง (เหมือนจับคู่ปก · เดิมดูแค่ไฟล์ล่าสุด ไฟล์นั้นย้ายไปแล้วหาไม่เจอ · Gemini ชี้ BUGS ข้อ 547)
    let ids = all_ids(&rec);
    let movie = app.state::<Arc<LibraryStore>>().movies.lock_peek().iter().filter(|m| ids.contains(&m.id)).min_by_key(|m| ids.iter().position(|i| *i == m.id)).map(|m| m.path.clone()).ok_or("หาหนังในคลังไม่เจอ")?;
    tauri::async_runtime::spawn_blocking(move || {
        let img = open(&src)?;
        let out = match &rec.geo {
            // หมุน พลิก เอียง แล้วตัดตามกรอบ ความละเอียดเท่าต้นฉบับ ไม่ย่อไม่ขยาย (BUGS ข้อ 404.2)
            Some(g) => image::DynamicImage::ImageRgb8(crop_geo(&img.to_rgb8(), g)),
            None => {
                if img.width() == 0 || img.height() == 0 {
                    return Err("รูปปกขนาดไม่ถูกต้อง".into());
                }
                let (w, h) = (img.width() as f32, img.height());
                let x0 = ((rec.x.clamp(0.0, 1.0) * w).round() as u32).min(img.width().saturating_sub(1));
                let cw = ((rec.w * w).round() as u32).min(img.width().saturating_sub(x0)).max(1);
                img.crop_imm(x0, 0, cw, h)
            }
        };
        let mp = Path::new(&movie);
        let stem = mp.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let dir = mp.parent().ok_or("หาโฟลเดอร์หนังไม่เจอ")?;
        let mut dest = dir.join(format!("{stem}-poster.png"));
        let mut n = 2;
        while dest.exists() { dest = dir.join(format!("{stem}-poster-{n}.png")); n += 1; }
        out.save_with_format(&dest, image::ImageFormat::Png).map_err(|e| format!("บันทึก PNG ไม่ได้ {e}"))?;
        actlog::note("บันทึกปกตั้งเป็น PNG", &dest.display().to_string());
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ความกว้างกรอบที่ไม่ทะลุขอบขวา · อย่างน้อย 5% ของรูป ค่าเพี้ยนใช้ครึ่งรูป
pub(crate) fn fit_w(x: f32, w: f32) -> f32 {
    let w = if w.is_finite() { w } else { 0.5 };
    w.clamp(0.05, (1.0 - x).max(0.05))
}

#[cfg(test)]
#[path = "covers_tests.rs"]
mod tests;
