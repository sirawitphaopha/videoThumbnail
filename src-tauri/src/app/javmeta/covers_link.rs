//! จับคู่ปกหนังผู้ใหญ่กับหนัง บันทึกปกตั้งเป็น PNG กับค่าครอปที่คงสัดส่วนปกจริง · แยกจาก covers.rs (BUGS ข้อ 692 694)
use std::path::Path;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::covers::{CoverRec, chosen_label, chosen_path, read_all, save_rec};
use super::covers_img::crop_geo;
use super::covers_keep::{all_ids, is_manual};
use super::covers_url::image_dims;
use crate::app::actlog;
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::cover::link::LinkedCover;
use crate::cover::poster_image::Geometry;
use crate::media::imghash::open;

/// สัดส่วนกรอบครอปเป็นจุดภาพจริง กว้างหารสูง · รูปหมุนข้าง สลับกว้างกับสูง
fn crop_ratio(g: &Geometry, (w, h): (u32, u32)) -> f64 {
    let (w, h) = if g.rotate.is_multiple_of(180) {
        (w, h)
    } else {
        (h, w)
    };
    (g.w * f64::from(w)) / (g.h * f64::from(h)).max(1.0)
}

/// กรอบแบบตัดให้พอดีที่ไม่ใช่ 2 : 3 จริง ทำปกแล้วภาพถูกบีบหรือยืด
fn off_two_three(g: &Geometry, dims: (u32, u32)) -> bool {
    g.mode == "crop" && (crop_ratio(g, dims) / (2.0 / 3.0) - 1.0).abs() > 0.01
}

/// ค่าครอปปกตั้งที่จะจับคู่ · ระบบครอปให้เองคงสัดส่วนปกดีวีดีจริง ไม่บีบลง 2 : 3 (BUGS ข้อ 694)
/// คนเลือก ตัดให้พอดี 2 : 3 เองตอนครอปใหม่ กรอบเป็น 2 : 3 อยู่แล้ว ใช้ตามนั้น · เติมขอบกับตามรูปเดิมก็ใช้ตามที่เลือก
pub(super) fn link_geo(rec: &CoverRec, dims: Option<(u32, u32)>) -> Geometry {
    let pad = "#f6dbe5".to_string();
    match &rec.geo {
        Some(g) if g.mode == "pad" || g.mode == "original" => g.clone(),
        Some(g) if g.mode == "crop" && !dims.is_some_and(|d| off_two_three(g, d)) => {
            Geometry { pad, ..g.clone() }
        }
        Some(g) => Geometry {
            mode: "free".into(),
            pad,
            ..g.clone()
        },
        None => Geometry {
            mode: "free".into(),
            x: f64::from(rec.x),
            y: 0.0,
            w: f64::from(rec.w),
            h: 1.0,
            pad,
            ..Default::default()
        },
    }
}

/// ปกนอนของหนังผู้ใหญ่คือปกกางเต็มใบ ไม่ตัดลง 16 : 9 (BUGS ข้อ 694.7)
pub(super) fn full_wide() -> Geometry {
    Geometry {
        mode: "free".into(),
        w: 1.0,
        h: 1.0,
        pad: "#f6dbe5".into(),
        aspect: "wide".into(),
        ..Default::default()
    }
}

/// ปกนอนที่โปรแกรมตัดลง 16 : 9 ให้เองจากปกกางใบเดียวกับปกตั้ง · คนครอปเองไม่นับ
pub(super) fn wide_cut(linked: &[LinkedCover]) -> bool {
    let tall = linked.iter().find(|l| l.orient == "tall");
    linked.iter().any(|l| {
        l.orient == "wide"
            && !l.cropped
            && tall.is_some_and(|t| t.source.eq_ignore_ascii_case(&l.source))
            && l.geo.as_ref().is_some_and(|g| g.w * g.h < 0.98)
    })
}

/// ปกตั้งที่จับคู่ไว้แล้วถูกบีบอยู่ไหม · อ่านขนาดรูปต้นทางไม่ได้ ถือว่าไม่
pub(super) fn is_squeezed(l: &LinkedCover) -> bool {
    l.orient == "tall"
        && l.geo.as_ref().is_some_and(|g| {
            g.mode == "crop" && image_dims(&l.source).is_ok_and(|d| off_two_three(g, d))
        })
}

pub(super) async fn link(app: AppHandle, code: String) -> Result<CoverRec, String> {
    use crate::cover::link::{LinkStore, link_confirm, link_open_row, link_pair, link_set_crop};
    let mut rec = read_all(&app)
        .remove(&code.trim().to_ascii_uppercase())
        .ok_or("ไม่เจอปกของรหัสนี้")?;
    let path = chosen_path(&rec).ok_or("ยังไม่มีรูปปก")?;
    // จับคู่ให้ทุกไฟล์ของรหัสนี้ที่ยังอยู่ในคลัง · เดิมจับคู่แค่ไฟล์ล่าสุด อีกไฟล์ค้างแต่นับว่าทำครบ (AUDIT-2026-12-12 ข้อ 9 · BUGS ข้อ 444.1)
    let lib_ids: std::collections::HashSet<String> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .map(|m| m.id.clone())
        .collect();
    let ids: Vec<String> = all_ids(&rec)
        .into_iter()
        .filter(|i| lib_ids.contains(i))
        .collect();
    if ids.is_empty() {
        return Err("ไม่รู้ว่าเป็นปกของหนังเรื่องไหน".into());
    }
    let geo = link_geo(&rec, image_dims(&path).ok());
    // เรื่องที่จับคู่รูปนี้ไว้แล้ว เปลี่ยนแค่ปกตั้ง ปกนอนที่มีอยู่คงเดิม ที่เก็บปกคงแบบเดิมของเรื่องนั้น (ข้างไฟล์หนัง ในโปรแกรม หรือจับคู่อย่างเดียว)
    let same: std::collections::HashMap<String, String> = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .filter_map(|m| {
            m.linked
                .iter()
                .find(|l| l.orient == "tall" && l.source.eq_ignore_ascii_case(&path))
                .map(|l| (m.id.clone(), l.store.clone()))
        })
        .collect();
    let mut failed = vec![];
    for id in &ids {
        if same.contains_key(id) {
            link_open_row(app.clone(), id.clone()).await?;
        } else {
            link_pair(
                app.clone(),
                id.clone(),
                vec![path.clone()],
                "shelf".into(),
                None,
            )
            .await?;
        }
        let wide_auto = {
            let store = app.state::<Arc<LinkStore>>();
            let mut d = store.data.lock_strict()?;
            let row = d.rows.iter_mut().find(|r| &r.id == id);
            if let Some(r) = row {
                let keep = same.get(id).filter(|s| !s.is_empty());
                r.store_override = Some(keep.cloned().unwrap_or_else(|| "link".into()));
                // ปกนอนจากปกกางใบนี้ที่ยังไม่มีใครครอปเอง
                r.wide
                    .as_ref()
                    .is_some_and(|w| w.geo.is_none() && w.path.eq_ignore_ascii_case(&path))
            } else {
                false
            }
        };
        if wide_auto {
            link_set_crop(
                app.clone(),
                id.clone(),
                "wide".into(),
                full_wide(),
                None,
                None,
            )
            .await?;
        }
        link_set_crop(
            app.clone(),
            id.clone(),
            "tall".into(),
            geo.clone(),
            Some("png".into()),
            None,
        )
        .await?;
        let res = link_confirm(app.clone(), id.clone()).await?;
        if res.failed > 0 {
            failed.push(res.notes.join(" · "));
        }
    }
    if !failed.is_empty() {
        return Err(format!(
            "จับคู่ปกไม่สำเร็จ {} จาก {} ไฟล์ {}",
            failed.len(),
            ids.len(),
            failed.join(" · ")
        ));
    }
    rec.linked = true;
    rec.ready.clear();
    (rec.by_user, rec.ask_over, rec.kept) = (is_manual(&rec), false, false);
    if !rec.spine_done {
        let r = rec.clone();
        rec.spine = tauri::async_runtime::spawn_blocking(move || super::covers_spine::of(&r))
            .await
            .unwrap_or_default();
        rec.spine_done = true;
    }
    save_rec(&app, &rec)?;
    actlog::note(
        "จับคู่ปกหนังผู้ใหญ่",
        &format!(
            "{} · ปก{} · กรอบ {:.3} {:.3}",
            rec.code,
            chosen_label(&rec),
            rec.x,
            rec.w
        ),
    );
    Ok(rec)
}

pub(super) async fn export_png(app: AppHandle, code: String) -> Result<String, String> {
    let rec = read_all(&app)
        .remove(&code.trim().to_ascii_uppercase())
        .ok_or("ไม่เจอปกของรหัสนี้")?;
    let src = chosen_path(&rec).ok_or("ยังไม่มีรูปปก")?;
    // ไฟล์แรกของรหัสนี้ที่ยังอยู่ในคลัง (เหมือนจับคู่ปก · เดิมดูแค่ไฟล์ล่าสุด ไฟล์นั้นย้ายไปแล้วหาไม่เจอ · Gemini ชี้ BUGS ข้อ 547)
    let ids = all_ids(&rec);
    let movie = app
        .state::<Arc<LibraryStore>>()
        .movies
        .lock_peek()
        .iter()
        .filter(|m| ids.contains(&m.id))
        .min_by_key(|m| ids.iter().position(|i| *i == m.id))
        .map(|m| m.path.clone())
        .ok_or("หาหนังในคลังไม่เจอ")?;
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
                let x0 =
                    ((rec.x.clamp(0.0, 1.0) * w).round() as u32).min(img.width().saturating_sub(1));
                let cw = ((rec.w * w).round() as u32)
                    .min(img.width().saturating_sub(x0))
                    .max(1);
                img.crop_imm(x0, 0, cw, h)
            }
        };
        let mp = Path::new(&movie);
        let stem = mp
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        let dir = mp.parent().ok_or("หาโฟลเดอร์หนังไม่เจอ")?;
        let mut dest = dir.join(format!("{stem}-poster.png"));
        let mut n = 2;
        while dest.exists() {
            dest = dir.join(format!("{stem}-poster-{n}.png"));
            n += 1;
        }
        out.save_with_format(&dest, image::ImageFormat::Png)
            .map_err(|e| format!("บันทึก PNG ไม่ได้ {e}"))?;
        actlog::note("บันทึกปกตั้งเป็น PNG", &dest.display().to_string());
        Ok(dest.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
