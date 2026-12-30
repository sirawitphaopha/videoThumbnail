//! เตรียมปกหนังผู้ใหญ่หนึ่งรหัส โหลดปกสองแบบ เลือกแบบ ครอปให้ · แยกจาก covers.rs ตอนจัดรูปแบบแล้วเกิน 450 บรรทัด (BUGS ข้อ 692) เนื้อเดิมไม่แก้
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use super::autocrop::{guess, memory_all};
use super::covers::{
    CoverRec, cand_inputs, chosen_path, dir_of, file_key, has_choice, label_of, now, read_all,
    save_rec,
};
use super::covers_cands::{CandInput, bigger, build as build_cands, ext_of};
use super::covers_img::watermark_of;
use super::covers_keep::{
    best_cand, is_manual, keep_frame, keep_manual, merge_ids, relink_if_new_file, set_frame,
    use_new_bigger,
};
use super::covers_url::{cid_in_url, copy_image, dvd_cids, fetch_image, ps_url};
use super::fetch_hires::{BIG_SITE, MIN_WIDTH, fanza_big};
use super::jacket::see;
use super::prefix;
use super::{AskedSite, CoverSrc, covers_same};
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::media::imghash::{compare, open};

/// ผลจากการถามเว็บ ปกหลัก ปกทุกเว็บ และรายชื่อเว็บที่ถาม
pub(super) struct Got {
    pub cover_url: String,
    pub covers: Vec<CoverSrc>,
    pub asked: Vec<AskedSite>,
    /// เวลาที่ถามเว็บก่อนมาถึงตรงนี้ (มิลลิวินาที)
    pub web_ms: u64,
    /// รูปที่โหลดไว้ในเครื่อง ลิงก์ปกไปไฟล์ · มีแล้วไม่ออกเน็ตเลย ลิงก์ที่ไม่มีไฟล์ข้าม (BUGS ข้อ 953.1 covers_local.rs)
    pub local: Option<HashMap<String, PathBuf>>,
}

/// ที่เก็บรูปของรหัสนี้ ทางออกเน็ตที่ใช้โหลด กับรูปในเครื่องที่ใช้แทนการโหลด
struct Files<'a> {
    dir: &'a Path,
    key: &'a str,
    proxy: &'a str,
    local: Option<&'a HashMap<String, PathBuf>>,
}

impl Files<'_> {
    fn path(&self, tail: &str) -> PathBuf {
        self.dir.join(format!("{}{tail}", self.key))
    }

    /// ได้รูปลงไฟล์ชั่วคราวก่อน ผ่านการตรวจแล้วค่อยย้ายมาทับไฟล์ปลายทาง · ดึงซ้ำแล้วได้ Now Printing หรือรูปเสีย ไฟล์ปกเดิมไม่หาย
    /// (เดิมโหลดทับตรง ตัวโหลดลบไฟล์ปลายทางตอนรูปไม่ผ่าน ปกที่เคยมีหาย · Gemini ชี้ BUGS ข้อ 547)
    /// มีรูปในเครื่องคัดลอกแทนการโหลด ลิงก์ที่ไม่มีไฟล์ไม่ออกเน็ต (BUGS ข้อ 953.1)
    fn get(&self, url: &str, dest: &Path, want_wide: bool) -> Result<Option<(u32, u32)>, String> {
        let tmp = dest.with_extension("new.jpg");
        let r = match self.local {
            Some(m) => match m.get(url) {
                Some(src) => copy_image(src, &tmp, want_wide),
                None => Err("ไม่มีรูปนี้ในเครื่อง".into()),
            },
            None => fetch_image(url, &tmp, self.proxy, want_wide),
        };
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

    /// ตัวเลือกปกจากทุกเว็บ · มีรูปในเครื่อง ใบที่มีไฟล์คัดลอกเข้าโฟลเดอร์ปก ใบที่ไม่มีตัดทิ้ง ตัวรวมตัวเลือกจะไม่ออกเน็ต
    fn localize(&self, inputs: Vec<CandInput>) -> Vec<CandInput> {
        let Some(m) = self.local else {
            return inputs;
        };
        inputs
            .into_iter()
            .enumerate()
            .filter_map(|(i, mut inp)| {
                if inp.path.is_none() {
                    let dest = self.path(&format!("-c{i}.{}", ext_of(&inp.url)));
                    copy_image(m.get(&inp.url)?, &dest, true).ok().flatten()?;
                    inp.path = Some(dest.to_string_lossy().to_string());
                }
                Some(inp)
            })
            .collect()
    }
}

/// ปกฉบับดาวน์โหลดหรือปกหลักจากเว็บ ตอบที่อยู่ปกเล็กของใบนี้ถ้ามี
fn load_main(
    files: &Files,
    cover_url: &str,
    rec: &mut CoverRec,
    notes: &mut Vec<String>,
    np: &mut bool,
) -> Option<PathBuf> {
    // ปกฉบับดาวน์โหลด หรือปกจากเว็บที่ดึงข้อมูลได้
    let mut digital_ps = None;
    if cover_url.starts_with("http") {
        let dest = files.path(".jpg");
        match files.get(cover_url, &dest, true) {
            Ok(Some(_)) => {
                rec.digital = Some(dest.to_string_lossy().to_string());
                if let Some(u) = ps_url(cover_url) {
                    let p = files.path("-ps.jpg");
                    if files.get(&u, &p, false).ok().flatten().is_some() {
                        digital_ps = Some(p);
                    }
                }
            }
            Ok(None) => *np = true,
            Err(e) => notes.push(format!("ปกฉบับดาวน์โหลด {e}")),
        }
    }
    digital_ps
}

/// ปกกล่องดีวีดี ตอบที่อยู่ปกเล็กกับลิงก์ที่โหลดได้
fn load_dvd(
    app: &AppHandle,
    files: &Files,
    cover_url: &str,
    rec: &mut CoverRec,
) -> (Option<PathBuf>, String) {
    let code = rec.code.clone();
    // ปกกล่องดีวีดี ลองรหัสภายในหลายแบบ เจอแบบแรกหยุด
    let mut dvd_ps = None;
    let mut dvd_url = String::new();
    for cid in dvd_cids(app, &code, cid_in_url(cover_url).as_deref()) {
        let url = format!("https://pics.dmm.co.jp/mono/movie/adult/{cid}/{cid}pl.jpg");
        let dest = files.path("-dvd.jpg");
        if let Ok(Some(_)) = files.get(&url, &dest, true) {
            rec.dvd = Some(dest.to_string_lossy().to_string());
            dvd_url.clone_from(&url);
            let p = files.path("-dvd-ps.jpg");
            if files
                .get(&url.replace("pl.jpg", "ps.jpg"), &p, false)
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
    (dvd_ps, dvd_url)
}

/// ปกจากเว็บอื่น ใช้เมื่อโหลดปกหลักกับปกกล่องดีวีดีไม่ได้ทั้งคู่
fn load_other(
    files: &Files,
    cover_url: &str,
    covers: &[CoverSrc],
    rec: &mut CoverRec,
    notes: &mut Vec<String>,
) {
    // ปกหลักกับปกดีวีดีโหลดไม่ได้ทั้งคู่ ลองปกจากเว็บอื่นก่อนยอมแพ้ ใช้ตัวที่ใหญ่ที่สุดที่ไม่มีลายน้ำเป็นปกฉบับดาวน์โหลด (Gemini ชี้ BUGS ข้อ 547)
    if covers
        .iter()
        .any(|c| c.url.starts_with("http") && c.url != cover_url)
    {
        let others: Vec<CoverSrc> = covers
            .iter()
            .filter(|c| c.url != cover_url)
            .cloned()
            .collect();
        let cands = build_cands(
            files.dir,
            files.key,
            &files.localize(cand_inputs("", &others, None, "", None)),
            files.proxy,
        );
        if let Some(c) = bigger(&cands, (0, 0), false).or_else(|| cands.first()) {
            rec.digital = Some(c.path.clone());
            notes.push(format!("ปกหลักโหลดไม่ได้ ใช้ปกจาก {}", c.sites.join(" + ")));
        }
    }
}

/// ไม่ได้ปกสักใบ เคยมีปกคงของเดิม ไม่เคยมีจดเหตุผลไว้ให้ลองใหม่
fn nothing_loaded(
    app: &AppHandle,
    mut rec: CoverRec,
    old: Option<CoverRec>,
    np: bool,
    notes: &[String],
) -> Result<CoverRec, String> {
    // ดึงซ้ำแล้วโหลดปกไม่ได้ แต่เคยมีปกแล้ว คงของเดิมทั้งหมด ไม่ล้างปกกับกรอบที่ทำไว้
    if let Some(mut o) = old.filter(|o| o.digital.is_some() || o.dvd.is_some()) {
        o.note = format!("ดึงซ้ำแล้วโหลดปกใหม่ไม่ได้ ใช้ปกเดิม {}", notes.join(" · "))
            .trim()
            .to_string();
        o.movie_ids.clone_from(&rec.movie_ids);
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
    Ok(rec)
}

/// เลือกระหว่างปกฉบับดาวน์โหลดกับปกกล่องดีวีดี และเทียบกับปกเดิมของหนังในเครื่อง
fn choose_kind(app: &AppHandle, movie_id: &str, cover_url: &str, rec: &mut CoverRec) {
    // ปกเดิมของหนังในเครื่อง
    let existing = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .find(|m| m.id == movie_id)
        .and_then(|m| m.thumb.clone());
    rec.existing_path.clone_from(&existing);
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
}

/// รวมปกจากทุกเว็บเป็นตัวเลือก แล้วเลือกใบที่ดีที่สุด
fn collect_cands(
    files: &Files,
    cover_url: &str,
    covers: &[CoverSrc],
    dvd_url: &str,
    rec: &mut CoverRec,
) {
    // ปกจากทุกเว็บเป็นตัวเลือก รูปใหญ่ก่อน รูปเล็ก แล้วลายน้ำ (BUGS ข้อ 476.1 758 760 · covers_cands.rs)
    let mut inputs = cand_inputs(
        cover_url,
        covers,
        rec.digital.as_deref(),
        dvd_url,
        rec.dvd.as_deref(),
    );
    // ปกกล่องดีวีดีเป็นคนละภาพกับแบบดาวน์โหลด ใบใหญ่ที่ได้จากรอบถามเว็บเป็นของแบบดาวน์โหลด ต้องหาใบใหญ่ของกล่องดีวีดีเพิ่ม (BUGS ข้อ 785)
    if rec.between.as_ref().is_none_or(|b| b.verdict != "same")
        && let Some(url) = fanza_big(dvd_url).filter(|u| !covers.iter().any(|c| &c.url == u))
    {
        inputs.push(CandInput {
            site: BIG_SITE.into(),
            url,
            path: None,
        });
    }
    rec.cands = build_cands(files.dir, files.key, &files.localize(inputs), files.proxy);
    // ที่เก็บรูปใหญ่ของ FANZA บางเรื่องมีแค่รูปเล็ก ไม่เอาใบซ้ำ (BUGS ข้อ 769)
    rec.cands
        .retain(|c| c.w >= MIN_WIDTH || c.sites != [BIG_SITE]);
    if let Some(c) = best_cand(rec) {
        rec.chosen = format!("cand:{}", c.id);
    }
}

pub(super) fn prepare(
    app: &AppHandle,
    movie_id: &str,
    code: &str,
    got: Got,
    proxy: &str,
) -> Result<CoverRec, String> {
    let started = std::time::Instant::now();
    let (cover_url, covers) = (got.cover_url.as_str(), got.covers.as_slice());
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
    // เปิดรูปที่ใช้อยู่ไว้ก่อน ไฟล์ชื่อเดิมอาจถูกทับด้วยรูปรอบใหม่
    let was = old
        .as_ref()
        .filter(|o| is_manual(o))
        .and_then(chosen_path)
        .and_then(|p| open(&p).ok());
    // ไฟล์อื่นของรหัสเดียวกันที่เคยเตรียมปกไว้ คงไว้ในรายการ ไม่ทับด้วยไฟล์ล่าสุด
    rec.movie_ids = merge_ids(old.as_ref(), movie_id);
    let mut notes = vec![];
    let mut np = false;
    let files = Files {
        dir: &dir,
        key: &key,
        proxy,
        local: got.local.as_ref(),
    };
    let digital_ps = load_main(&files, cover_url, &mut rec, &mut notes, &mut np);
    let (dvd_ps, dvd_url) = load_dvd(app, &files, cover_url, &mut rec);
    rec.asked = got.asked;
    rec.asked.push(AskedSite {
        site: "FANZA รูปเล็ก".into(),
        cover: rec.dvd.is_some() || covers.iter().any(|c| c.url.contains("//pics.dmm.co.jp/")),
        err: String::new(),
    });
    if rec.digital.is_none() && rec.dvd.is_none() {
        load_other(&files, cover_url, covers, &mut rec, &mut notes);
    }
    if rec.digital.is_none() && rec.dvd.is_none() {
        return nothing_loaded(app, rec, old, np, &notes);
    }
    // สองแบบเทียบกัน
    if let (Some(a), Some(b)) = (&rec.digital, &rec.dvd)
        && let (Ok(ia), Ok(ib)) = (open(a), open(b))
    {
        rec.between = Some(compare(&ia, &ib));
    }
    choose_kind(app, movie_id, cover_url, &mut rec);
    collect_cands(&files, cover_url, covers, &dvd_url, &mut rec);
    // คนกดเลือกแบบปกไว้ (ยังไม่ยืนยันก็ตาม) คงแบบที่เลือก ก่อนคิดกรอบ กรอบจึงคิดจากรูปที่เลือก (BUGS ข้อ 476 ข้อเสนอ 5)
    if let Some(o) = old
        .as_ref()
        .filter(|o| o.picked && has_choice(&rec, &o.chosen))
    {
        rec.chosen.clone_from(&o.chosen);
        rec.picked = true;
    }
    // ได้รูปครบและเลือกใบแล้ว กำลังจะครอป หน้าต่างดึงปกขึ้นการ์ดกับภาพกำลังครอปตามขั้นนี้ (BUGS ข้อ 768)
    let _ = app.emit(
        "jav-cover-cands",
        serde_json::json!({ "code": code, "cands": rec.cands, "chosen": rec.chosen, "digital": rec.digital, "dvd": rec.dvd }),
    );
    // ครอป
    if let Some(fp) = chosen_path(&rec) {
        // ปกเล็กของเว็บมีแต่ปกหน้า ช่วยยืนยันตอนเครตมั่นใจไม่ถึง 95%
        let small: Vec<_> = [&digital_ps, &dvd_ps]
            .into_iter()
            .flatten()
            .filter_map(|p| open(&p.to_string_lossy()).ok())
            .collect();
        let mem = memory_all(app);
        let g = guess(&see(&open(&fp)?, None), &small, mem.get(label_of(&code)));
        set_frame(&mut rec, g);
    }
    if let Some(o) = &old {
        keep_manual(o, &mut rec);
        if let Some(img) = &was {
            keep_frame(o, &mut rec, img);
        }
        use_new_bigger(o, &mut rec);
        relink_if_new_file(o, &mut rec);
    }
    super::covers_over::mark(app, old.as_ref(), &mut rec);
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
    (rec.spine, rec.spine_done) = (super::covers_spine::of(&rec), true);
    let own_ms = started.elapsed().as_millis() as u64;
    (rec.took_ms, rec.web_ms) = (got.web_ms + own_ms, got.web_ms);
    // ไฟล์เหมือนกันทุกไบต์เก็บใบเดียว ทะเบียนชี้ใบที่เหลือลงดิสก์ก่อน แล้วค่อยลบ (BUGS ข้อ 1008)
    let extra = covers_same::settle(&dir, &key, &mut rec, &covers_same::Outside::read(app));
    save_rec(app, &rec)?;
    covers_same::remove(&extra);
    super::spine_pics::ahead(app, std::slice::from_ref(&rec));
    actlog::note(
        "เตรียมปกหนังผู้ใหญ่",
        &format!(
            "{code} · ปกดาวน์โหลด {} · ปกดีวีดี {} · ครอปด้วย {} {} · ใช้ {:.1} วินาที ถามเว็บ {:.1} โหลดรูปกับครอป {:.1}",
            rec.digital.is_some(),
            rec.dvd.is_some(),
            rec.method,
            if rec.confident {
                "มั่นใจ"
            } else {
                "ไม่มั่นใจ"
            },
            rec.took_ms as f64 / 1000.0,
            rec.web_ms as f64 / 1000.0,
            own_ms as f64 / 1000.0
        ),
    );
    Ok(rec)
}
