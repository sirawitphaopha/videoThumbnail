//! เตรียมปกหนังผู้ใหญ่หนึ่งรหัส โหลดปกสองแบบ เลือกแบบ ครอปให้ · แยกจาก covers.rs ตอนจัดรูปแบบแล้วเกิน 450 บรรทัด (BUGS ข้อ 692) เนื้อเดิมไม่แก้
use std::fs;
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::CoverSrc;
use super::autocrop::{guess, memory_all};
use super::covers::{
    CoverRec, cand_inputs, chosen_path, dir_of, file_key, has_choice, now, read_all, save_rec,
};
use super::covers_cands::{bigger, build as build_cands};
use super::covers_img::watermark_of;
use super::covers_keep::{keep_manual, merge_ids};
use super::covers_url::{cid_in_url, dvd_cids, fetch_image, ps_url};
use super::prefix;
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::media::imghash::{compare, open};

/// โหลดลงไฟล์ชั่วคราวก่อน ผ่านการตรวจแล้วค่อยย้ายมาทับไฟล์ปลายทาง · ดึงซ้ำแล้วได้ Now Printing หรือรูปเสีย ไฟล์ปกเดิมไม่หาย
/// (เดิมโหลดทับตรง ตัวโหลดลบไฟล์ปลายทางตอนรูปไม่ผ่าน ปกที่เคยมีหาย · Gemini ชี้ BUGS ข้อ 547)
fn fetch_into(
    url: &str,
    dest: &Path,
    proxy: &str,
    want_wide: bool,
) -> Result<Option<(u32, u32)>, String> {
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

pub(super) fn prepare(
    app: &AppHandle,
    movie_id: &str,
    code: &str,
    cover_url: &str,
    covers: &[CoverSrc],
    proxy: &str,
) -> Result<CoverRec, String> {
    let code = code.trim().to_ascii_uppercase();
    if code.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนเตรียมปก".into());
    }
    let dir = dir_of(app)?;
    let key = file_key(&code);
    let mut rec = CoverRec {
        code: code.clone(),
        movie_id: movie_id.to_string(),
        at: now(),
        ..Default::default()
    };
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
                    if fetch_into(&u, &p, proxy, false).ok().flatten().is_some() {
                        digital_ps = Some(p);
                    }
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
            if fetch_into(&url.replace("pl.jpg", "ps.jpg"), &p, proxy, false)
                .ok()
                .flatten()
                .is_some()
            {
                dvd_ps = Some(p);
            }
            prefix::learn_from_name(app, &format!("{cid}pl.jpg"), "ปกกล่องดีวีดีที่โหลดได้");
            break;
        }
    }
    // ปกหลักกับปกดีวีดีโหลดไม่ได้ทั้งคู่ ลองปกจากเว็บอื่นก่อนยอมแพ้ ใช้ตัวที่ใหญ่ที่สุดที่ไม่มีลายน้ำเป็นปกฉบับดาวน์โหลด (Gemini ชี้ BUGS ข้อ 547)
    if rec.digital.is_none()
        && rec.dvd.is_none()
        && covers
            .iter()
            .any(|c| c.url.starts_with("http") && c.url != cover_url)
    {
        let others: Vec<CoverSrc> = covers
            .iter()
            .filter(|c| c.url != cover_url)
            .cloned()
            .collect();
        let cands = build_cands(&dir, &key, &cand_inputs("", &others, None, "", None), proxy);
        if let Some(c) = bigger(&cands, 0).or_else(|| cands.first()) {
            rec.digital = Some(c.path.clone());
            notes.push(format!("ปกหลักโหลดไม่ได้ ใช้ปกจาก {}", c.sites.join(" + ")));
        }
    }
    if rec.digital.is_none() && rec.dvd.is_none() {
        // ดึงซ้ำแล้วโหลดปกไม่ได้ แต่เคยมีปกแล้ว คงของเดิมทั้งหมด ไม่ล้างปกกับกรอบที่ทำไว้
        if let Some(mut o) = old.filter(|o| o.digital.is_some() || o.dvd.is_some()) {
            o.note = format!("ดึงซ้ำแล้วโหลดปกใหม่ไม่ได้ ใช้ปกเดิม {}", notes.join(" · "))
                .trim()
                .to_string();
            o.movie_ids = rec.movie_ids.clone();
            save_rec(app, &o)?;
            return Ok(o);
        }
        rec.now_printing = np;
        rec.retry_after = if np { now() + 3 * 86_400 } else { 0 };
        rec.note = if np {
            "ปกยังเป็นรูปแทนที่ Now Printing จะลองใหม่ทีหลัง".into()
        } else {
            format!("โหลดปกไม่ได้ {}", notes.join(" · "))
        };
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
    let existing = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .find(|m| m.id == movie_id)
        .and_then(|m| m.thumb.clone());
    rec.existing_path = existing.clone();
    rec.watermark = watermark_of(cover_url).unwrap_or_default().to_string();
    // ลำดับ ปกที่ไม่มีลายน้ำก่อน ในบรรดาที่ไม่มีลายน้ำ ปกกล่องดีวีดีก่อน เป็นแบบที่พี่กันโหลดเก็บไว้ (BUGS ข้อ 391 391.1 พี่กัน "ดูที่ลลายน้ำ ถ้ามีจะเป้นตัวเลือกรอง")
    let mut pick = if rec.dvd.is_some() { "dvd" } else { "digital" };
    if let Some(ex) = existing.as_deref().and_then(|p| open(p).ok()) {
        let cd = rec
            .digital
            .as_deref()
            .and_then(|p| open(p).ok())
            .map(|i| compare(&i, &ex));
        let cv = rec
            .dvd
            .as_deref()
            .and_then(|p| open(p).ok())
            .map(|i| compare(&i, &ex));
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
    rec.cands = build_cands(
        &dir,
        &key,
        &cand_inputs(
            cover_url,
            covers,
            rec.digital.as_deref(),
            &dvd_url,
            rec.dvd.as_deref(),
        ),
        proxy,
    );
    let cur_w = chosen_path(&rec)
        .and_then(|p| super::covers_url::image_dims(p).ok())
        .map(|d| d.0)
        .unwrap_or(0);
    if let Some(c) = bigger(&rec.cands, cur_w) {
        rec.chosen = format!("cand:{}", c.id);
    }
    // คนกดเลือกแบบปกไว้ (ยังไม่ยืนยันก็ตาม) คงแบบที่เลือก ก่อนคิดกรอบ กรอบจึงคิดจากรูปที่เลือก (BUGS ข้อ 476 ข้อเสนอ 5)
    if let Some(o) = old
        .as_ref()
        .filter(|o| o.picked && has_choice(&rec, &o.chosen))
    {
        rec.chosen = o.chosen.clone();
        rec.picked = true;
    }
    // ครอป
    let label = code
        .rsplit_once('-')
        .map(|(l, _)| l.to_string())
        .unwrap_or_default();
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
        let g = guess(&full, small.as_ref(), mem.as_ref(), &|| {
            super::face::center_of(app, &full, proxy)
        });
        rec.x = g.x;
        rec.w = g.w;
        rec.method = g.method;
        rec.confident = g.confident;
    }
    if let Some(o) = &old {
        keep_manual(o, &mut rec);
    }
    // ผลเทียบกับปกเดิมในเครื่อง คิดจากแบบที่เลือกสุดท้าย (หลังคงแบบที่คนเลือกไว้) กับปกในเครื่องตอนนี้
    // เดิมยกผลของรอบเก่ามา ปกในเครื่องถูกลบไปแล้วก็ยังค้าง หรือคิดจากแบบที่ไม่ใช่แบบที่เลือก (Gemini ชี้ BUGS ข้อ 544)
    rec.existing = rec
        .existing_path
        .as_deref()
        .and_then(|p| open(p).ok())
        .and_then(|ex| {
            chosen_path(&rec)
                .and_then(|p| open(&p).ok())
                .map(|i| compare(&i, &ex))
        });
    rec.note = notes.join(" · ");
    save_rec(app, &rec)?;
    actlog::note(
        "เตรียมปกหนังผู้ใหญ่",
        &format!(
            "{code} · ปกดาวน์โหลด {} · ปกดีวีดี {} · ครอปด้วย {} {}",
            rec.digital.is_some(),
            rec.dvd.is_some(),
            rec.method,
            if rec.confident {
                "มั่นใจ"
            } else {
                "ไม่มั่นใจ"
            }
        ),
    );
    Ok(rec)
}
