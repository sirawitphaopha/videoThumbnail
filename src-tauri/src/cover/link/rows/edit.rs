//! แก้แถวทีละเรื่อง จับคู่เอง ย้อน ค่าครอป ติ๊ก เลือกรูป ข้าม · แยกจาก rows.rs ตอนจัดรูปแบบ (BUGS ข้อ 709)
use super::*;

/// รูปจากที่อยู่ไฟล์ · ไม่ใช่รูปหรือหาไม่เจอคืนเหตุผล
pub(crate) fn pick_of(d: &Dirs, path: &str) -> Result<Pick, String> {
    let p = Path::new(path);
    if !pi::ACCEPTED.contains(&pi::ext_of(p).as_str()) {
        return Err(format!(
            "{} ไม่ใช่รูปจึงไม่รับ  รับรูป JPG PNG WebP BMP TIFF และ HEIC",
            p.file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default()
        ));
    }
    if !p.is_file() {
        return Err(format!("หารูป {path} ไม่เจอ ไฟล์อาจถูกย้ายไปแล้ว"));
    }
    let cache = cached_thumbs(&d.thumbs);
    let hit = cache.get(&thumb_key(p));
    let (mut width, mut height) = hit.map(|h| (h.1, h.2)).unwrap_or_else(|| header_size(p));
    let mut thumb = hit.map(|h| h.0.to_string_lossy().to_string());
    if width == 0 || thumb.is_none() {
        let (t, w, h) = make_src_thumb(&d.tools, &d.work, &d.thumbs, p)?;
        width = w;
        height = h;
        thumb = Some(t.to_string_lossy().to_string());
    }
    Ok(Pick {
        path: path.to_string(),
        name: p
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
        folder: p
            .parent()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_default(),
        width,
        height,
        thumb,
        geo: None,
        crop_thumb: None,
        format: None,
        quality: None,
    })
}

pub(crate) fn blank_row(m: &Movie) -> Row {
    let t = movie_title(Path::new(&m.path));
    Row {
        id: m.id.clone(),
        movie: m.path.clone(),
        title: if t.pretty.is_empty() {
            m.name.clone()
        } else {
            t.pretty
        },
        has_cover: m.has_cover,
        status: "none".into(),
        reason: "หาคู่ไม่เจอ".into(),
        via: "auto".into(),
        ..Default::default()
    }
}

/// slot = "tall" หรือ "wide" เปลี่ยนรูปเฉพาะช่องนั้น อีกช่องคงเดิม · ไม่ส่ง ล้างทั้งแถวแล้ววางรูปตามแนวของรูป
#[tauri::command]
pub async fn link_pair(
    app: AppHandle,
    id: String,
    paths: Vec<String>,
    via: String,
    slot: Option<String>,
) -> Result<LinkReply, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        store.idle()?;
        let movies = movies_of(&app.state::<Arc<LibraryStore>>());
        let m = movies
            .iter()
            .find(|m| m.id == id)
            .ok_or("หาหนังในคลังไม่เจอ")?;
        if paths.is_empty() {
            return Err("ยังไม่ได้เลือกรูป".to_string());
        }
        let picks = paths
            .iter()
            .map(|p| pick_of(&d, p))
            .collect::<Result<Vec<_>, _>>()?;
        {
            let mut x = store.data.lock().unwrap();
            // แถวยังไม่มีรูปเลย ไม่มีอะไรให้คงไว้ วางตามแนวของรูปแบบเดิม
            let own = x.rows.iter_mut().find(|r| r.id == id && r.has_image());
            match (slot.as_deref(), own, picks.first().cloned()) {
                (Some(s), Some(r), Some(p)) => pair_slot(r, p, s == "wide", &via),
                _ => pair_into(&mut x.rows, m, picks, &via),
            }
        }
        store.save()?;
        Ok(reply(&store, &movies))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ย้อนการจับคู่เองล่าสุดของแถว
#[tauri::command]
pub fn link_undo(
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
) -> Result<LinkReply, String> {
    store.idle()?;
    {
        undo_row(&mut store.data.lock().unwrap().rows, &id)?;
    }
    store.save()?;
    Ok(reply(&store, &movies_of(&lib)))
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct RowPatch {
    pub ticked: Option<bool>,
    /// กดเลือกรูปใกล้เคียง
    pub choose: Option<String>,
    /// tall · wide พร้อมค่าครอป
    pub orient: Option<String>,
    pub geo: Option<Geometry>,
    /// ข้ามเรื่องนี้ แถวออกจากตาราง จับคู่อัตโนมัติรอบหน้ากลับมาใหม่
    pub skip: Option<bool>,
}

/// ใส่ค่าครอปจากหน้าครอปลงแถว ยังไม่เขียนรูปจริง · ทำภาพเล็กหลังครอปให้ตารางโชว์
/// ช่องนี้ยังไม่มีรูป ใช้รูปของอีกช่อง (รูปเดียวทำได้ทั้งปกตั้งและปกนอน มอคอัปหน้า 4)
#[tauri::command]
/// format quality ชนิดไฟล์กับคุณภาพที่เลือกในหน้าต่างครอป ไม่ส่ง = ใช้ชนิดตามรูปต้นทางตอนบันทึก (BUGS ข้อ 203.79)
pub async fn link_set_crop(
    app: AppHandle,
    id: String,
    orient: String,
    geo: Geometry,
    format: Option<String>,
    quality: Option<u8>,
) -> Result<LinkReply, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let store = app.state::<Arc<LinkStore>>().inner().clone();
        // ถือตัวกันงานตลอดคำสั่ง การถอดรูปใช้เวลา ยืนยันแซงเข้ามาระหว่างนี้ไม่ได้
        // เดิมเช็กแค่ตอนเริ่ม ยืนยันแซงแล้วเขียนปกด้วยค่าครอปเก่า แล้วคำสั่งนี้เขียนค่าครอปใหม่ทับแถวที่บันทึกแล้ว (AUDIT 12 พ.ย. 2569 ข้อ 9)
        let _busy = begin_busy(&store)?;
        let movies = movies_of(&app.state::<Arc<LibraryStore>>());
        let wide = orient == "wide";
        let base = {
            let x = store.data.lock().unwrap();
            let r = x.rows.iter().find(|r| r.id == id).ok_or("ไม่เจอแถวนี้")?;
            let (own, other) = if wide {
                (&r.wide, &r.tall)
            } else {
                (&r.tall, &r.wide)
            };
            own.clone().or_else(|| other.clone()).ok_or("แถวนี้ยังไม่มีรูป")?
        };
        let dec = pi::decode(&d.tools, &d.work, Path::new(&base.path))?;
        let (img, _) = pi::render(&dec.img, &geo, true);
        let (w, h) = img.dimensions();
        let nh = 240u32;
        let small = crate::app::imgresize::rgb(
            &img,
            ((w as f64 * nh as f64 / h.max(1) as f64).round() as u32).max(1),
            nh,
            crate::app::imgresize::Q::Smooth,
        );
        let bytes = pi::encode(&small, "jpg", 85)?;
        fs::create_dir_all(&d.thumbs).map_err(|e| e.to_string())?;
        let out = d
            .thumbs
            .join(format!("crop-{}-{}x{}.jpg", &sha_of(&bytes)[..16], w, h));
        fs::write(&out, &bytes).map_err(|e| e.to_string())?;
        {
            let mut x = store.data.lock().unwrap();
            let r = x.rows.iter_mut().find(|r| r.id == id).ok_or("ไม่เจอแถวนี้")?;
            let format = format.filter(|f| f == "jpg" || f == "png");
            let quality = quality.filter(|q| (1..=100).contains(q));
            let pick = Pick {
                geo: Some(geo),
                crop_thumb: Some(out.to_string_lossy().to_string()),
                format,
                quality,
                ..base
            };
            if wide {
                r.wide = Some(pick);
            } else {
                r.tall = Some(pick);
                r.derived_tall = false;
            }
            r.error = None;
            r.conflict = None;
            r.touched = true;
            r.ticked = true;
        }
        store.save()?;
        Ok(reply(&store, &movies))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// แก้แถว · ติ๊ก เลือกรูปใกล้เคียง ค่าครอป ข้าม
#[tauri::command]
pub fn link_row_update(
    store: State<'_, Arc<LinkStore>>,
    lib: State<'_, Arc<LibraryStore>>,
    id: String,
    patch: RowPatch,
) -> Result<LinkReply, String> {
    store.idle()?;
    {
        let mut x = store.data.lock().unwrap();
        if patch.skip == Some(true) {
            x.rows.retain(|r| r.id != id);
        } else {
            let r = x.rows.iter_mut().find(|r| r.id == id).ok_or("ไม่เจอแถวนี้")?;
            r.touched = true;
            if let Some(t) = patch.ticked {
                r.ticked = t && r.has_image();
            }
            if let Some(path) = &patch.choose {
                // เปลี่ยนรูปแล้ว เหตุผลเดิมกับที่เก็บแบบเฉพาะแถวไม่เกี่ยวแล้ว · ติ๊กอย่างเดียวต้องไม่ล้างเหตุผล
                r.error = None;
                r.conflict = None;
                r.store_override = None;
                let pick = r
                    .candidates
                    .iter()
                    .find(|c| &c.path == path)
                    .cloned()
                    .ok_or("ไม่เจอรูปนี้ในรูปใกล้เคียง")?;
                r.tall = None;
                r.wide = None;
                r.derived_tall = false;
                assign(r, pick);
                r.ticked = true;
            }
            if let (Some(o), Some(g)) = (&patch.orient, patch.geo) {
                let slot = if o == "wide" {
                    &mut r.wide
                } else {
                    &mut r.tall
                };
                let p = slot.as_mut().ok_or("ช่องนี้ยังไม่มีรูป")?;
                p.geo = Some(g);
                if o != "wide" {
                    r.derived_tall = false;
                }
            }
        }
    }
    store.save()?;
    Ok(reply(&store, &movies_of(&lib)))
}
