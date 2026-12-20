//! คำสั่งของรูปโปสเตอร์ เปิด ครอป ดูเต็มจอ ล้าง คืนรูปเดิม · แยกจาก mod.rs ตอนจัดบรรทัดแล้วเกิน 450 (BUGS ข้อ 735)
use super::*;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PosterInfo {
    path: String,
    name: String,
    ext: String,
    /// JPG PNG แนบได้เลย · ชนิดอื่นแปลงให้ก่อน
    attachable: bool,
    width: u32,
    height: u32,
    aspect: String,
    two_three: bool,
    preview: String,
    file_size: u64,
    exif: u8,
    icc: bool,
    /// กรอบ 2 : 3 ตั้งต้น (ซูม 100% อยู่กลาง) เป็นสัดส่วน x y w h
    crop: [f64; 4],
}

/// ด้านยาวของภาพที่ใช้แสดงในหน้าครอป · ช่องภาพบนจอใหญ่กว้างราว 1,500 จุด เดิม 1,200 ขยายแล้วไม่คม (BUGS ข้อ 742)
const OPEN_PREVIEW: u32 = 2000;

/// เปิดรูปที่ลากมาวางหรือเลือก · อ่านจริงแล้วเก็บไว้ในหน่วยความจำ · รูปเดิมในเครื่องไม่ถูกแก้
#[tauri::command]
pub async fn poster_open(
    app: AppHandle,
    path: String,
    target: Option<String>,
) -> Result<PosterInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let p = PathBuf::from(&path);
        let size = std::fs::metadata(&p)
            .map_err(|_| "หารูปไม่เจอ ไฟล์อาจถูกย้ายไปแล้ว".to_string())?
            .len();
        let dec = pi::decode(&d.tools, &d.work, &p)?;
        let (w, h) = dec.img.dimensions();
        let preview = pi::write_preview(&dec.img, OPEN_PREVIEW, &d.previews, "src")?;
        let st = app.state::<PosterState>();
        if target.is_some() {
            // ช่องปกของหน้าเสียงและซับ · ไม่แตะรูปที่เลือกไว้ในหน้าใส่โปสเตอร์
            st.keep_preview("msrc", preview.clone());
            *st.m_rendered.lock_or_recover() = None;
            *st.m_source.lock_or_recover() = Some(Source { img: dec.img });
        } else {
            // เดิมล้างรูปที่กดใช้ทันที ยกเลิกหน้าครอปของรูปใหม่แล้วรูปเดิมหายด้วย (AUDIT ข้อ 42)
            // สลับรูปใหม่เข้าช่องทีเดียว ไม่มีช่วงที่ช่องว่าง (BUGS ข้อ 174.14 · open_source ใน prev.rs)
            st.open_source(Source { img: dec.img });
            st.keep_preview("src", preview.clone());
        }
        let ext = pi::ext_of(&p);
        let (x, y, cw, ch) = pi::default_crop(w, h);
        Ok(PosterInfo {
            path,
            name: p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default(),
            attachable: pi::ATTACHABLE.contains(&ext.as_str()),
            ext,
            width: w,
            height: h,
            aspect: pi::aspect_label(w, h),
            two_three: pi::aspect_label(w, h) == "2 : 3",
            preview: preview.to_string_lossy().to_string(),
            file_size: size,
            exif: dec.exif_orientation,
            icc: dec.icc_converted,
            crop: [x, y, cw, ch],
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderReq {
    geo: Geometry,
    format: String,
    quality: u8,
    /// กด ใช้รูปนี้ · เก็บไบต์นี้ไว้แนบจริง
    #[serde(default)]
    choose: bool,
    /// คิดขนาดไฟล์ของคุณภาพ 100 90 75 50 ด้วย (ตารางในส่วนแปลงชนิดรูป)
    #[serde(default)]
    sizes: bool,
    /// ไม่มี = หน้าใส่โปสเตอร์ · cover หรือ cover_land = ช่องปกของหน้าเสียงและซับ กดใช้รูปนี้แล้วเก็บลงช่องนั้น
    #[serde(default)]
    target: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderInfo {
    /// ขนาดไฟล์จริงจากการเข้ารหัส
    bytes: u64,
    width: u32,
    height: u32,
    crop_w: u32,
    crop_h: u32,
    /// ส่วนที่ครอปเล็กกว่า 600 × 900
    small: bool,
    /// ไฟล์รูปที่เข้ารหัสแล้วจริง (ตัวเดียวกับที่จะแนบ)
    preview: String,
    sizes: Vec<(u8, u64)>,
    /// ลายนิ้วมือของรูปที่กดใช้ในหน้าใส่โปสเตอร์ หน้าจอส่งกลับมาตอนเริ่มเขียน (AUDIT-2026-12-12 ข้อ 79 · BUGS ข้อ 482.4)
    sha: Option<String>,
}

/// หมุน ครอป ย่อ แล้วเข้ารหัสจริง · บอกขนาดไฟล์จริง
#[tauri::command]
pub async fn poster_render(app: AppHandle, req: RenderReq) -> Result<RenderInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let st = app.state::<PosterState>();
        // สวิตช์ ย่อรูปโปสเตอร์ที่ใหญ่เกิน ในหน้าตั้งค่า (เดิมไม่มีโค้ดอ่านค่านี้ ย่อเป็น 1000 × 1500 ทุกครั้ง ผู้ช่วยตรวจสเปกเจอ)
        let shrink = app
            .state::<crate::app::store::SettingsStore>()
            .current
            .lock_or_recover()
            .shrink_large_posters;
        let merge = req.target.is_some();
        let mut cache = if merge {
            st.m_rendered.lock_or_recover()
        } else {
            st.rendered.lock_or_recover()
        };
        if cache
            .as_ref()
            .map(|c| c.0 != req.geo || c.3 != shrink)
            .unwrap_or(true)
        {
            let src = if merge {
                st.m_source.lock_or_recover()
            } else {
                st.source.lock_or_recover()
            };
            let Some(src) = src.as_ref() else {
                return Err("ยังไม่ได้เลือกรูปโปสเตอร์".to_string());
            };
            let (img, crop) = pi::render(&src.img, &req.geo, shrink);
            *cache = Some((req.geo.clone(), img, crop, shrink));
        }
        // ราวกั้น BUGS ข้อ 195.4 · ช่องเพิ่งเติมข้างบน ว่างไม่ได้ ว่างเมื่อไหร่บอกแทนล้ม (BUGS ข้อ 601.5)
        let Some((_, img, crop, _)) = cache.as_ref() else {
            return Err("ยังไม่ได้ทำภาพโปสเตอร์".to_string());
        };
        let format = if req.format == "png" { "png" } else { "jpg" };
        let bytes = pi::encode(img, format, req.quality)?;
        std::fs::create_dir_all(&d.previews).map_err(|e| e.to_string())?;
        let preview = d.previews.join(format!("render-{}.{format}", pi::unique()));
        std::fs::write(&preview, &bytes).map_err(|e| e.to_string())?;
        // ภาพของรูปที่กดใช้แล้วเก็บช่องแยก · เดิมใช้ช่องเดียวกับภาพในหน้าต่างครอป เปิดครอปอีกครั้งแล้วกดยกเลิก การ์ดชี้ไฟล์ที่ถูกลบ รูปเสีย (ผู้ช่วยตรวจโค้ดเจอ)
        st.keep_preview(
            match (merge, req.choose) {
                (false, true) => "chosen".to_string(),
                (false, false) => "render".into(),
                (true, true) => format!("m-{}", req.target.clone().unwrap_or_default()),
                (true, false) => "mrender".into(),
            }
            .as_str(),
            preview.clone(),
        );
        let sizes = if req.sizes && format == "jpg" {
            [100u8, 90, 75, 50]
                .iter()
                .map(|q| {
                    (
                        *q,
                        pi::encode(img, "jpg", *q)
                            .map(|b| b.len() as u64)
                            .unwrap_or(0),
                    )
                })
                .collect()
        } else {
            vec![]
        };
        let info = RenderInfo {
            bytes: bytes.len() as u64,
            width: img.width(),
            height: img.height(),
            crop_w: crop.0,
            crop_h: crop.1,
            // ปกนอน 16 : 9 ใช้เกณฑ์เดียวกัน พลิกด้านกว้างกับด้านสูง
            small: req.geo.mode == "crop"
                && if req.geo.aspect == "wide" {
                    crop.0 < pi::SMALL_H || crop.1 < pi::SMALL_W * 9 / 16
                } else {
                    crop.0 < pi::SMALL_W || crop.1 < pi::SMALL_H
                },
            preview: preview.to_string_lossy().to_string(),
            sizes,
            sha: (req.choose && req.target.is_none()).then(|| chosen_sha(&bytes)),
        };
        if req.choose {
            // ระบบจับคู่รูปปกเก็บแค่ค่าครอปไว้ในแถว ยังไม่เก็บรูป รูปจริงทำตอนยืนยัน
            if req.target.as_deref() == Some("link") {
            } else if let Some(slot) = &req.target {
                // ปกตั้งต้องเป็นรูปแนวตั้งหรือจัตุรัส ปกนอนต้องเป็นรูปแนวนอน ชั้นวางกับตัวอ่านปกแยกแนวด้วยชื่อ cover กับ cover_land
                let land = img.width() > img.height();
                if slot == "cover_land" && !land {
                    return Err("ปกนอนต้องเป็นรูปแนวนอน เลือกแบบปก ตามรูปเดิม กับรูปแนวนอน".into());
                }
                if slot == "cover" && land {
                    return Err("ปกตั้งต้องเป็นรูปแนวตั้ง เลือกแบบปก ตัดให้พอดีปก".into());
                }
                if slot != "cover" && slot != "cover_land" {
                    return Err(format!("ไม่รู้จักช่องปก {slot}"));
                }
                app.state::<crate::merge::MergeState>()
                    .covers
                    .lock_or_recover()
                    .insert(slot.clone(), (bytes, format.to_string()));
            } else {
                *st.chosen.lock_or_recover() = Some((bytes, format.to_string()));
                // กดใช้รูปใหม่แล้ว ไม่ต้องจำรูปเดิมไว้คืน
                st.drop_prev();
            }
        }
        Ok(info)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// รูปใหญ่ของตัวดูรูปเต็มจอ
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ViewInfo {
    preview: String,
    width: u32,
    height: u32,
    file_size: u64,
    ext: String,
}

/// อ่านรูปตรง ๆ ไม่แตะรูปที่ค้างในหน้าใส่โปสเตอร์หรือหน้าครอป · ส่งค่าครอปมาได้ภาพหลังครอป · จำไว้ใบเดียว เปิดใบใหม่ใบเก่าถูกลบ
#[tauri::command]
pub async fn poster_view(
    app: AppHandle,
    path: String,
    geo: Option<pi::Geometry>,
) -> Result<ViewInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = dirs(&app)?;
        let p = PathBuf::from(&path);
        let file_size = std::fs::metadata(&p)
            .map_err(|_| "หารูปไม่เจอ ไฟล์อาจถูกย้ายไปแล้ว".to_string())?
            .len();
        let dec = pi::decode(&d.tools, &d.work, &p)?;
        let (width, height) = dec.img.dimensions();
        let preview = match &geo {
            // ภาพดูเต็มจอเป็นขนาดจริงของส่วนที่ครอป (BUGS ข้อ 581 735 พี่กันทัก "ปกเเนวตั้งมัน 100% เเล้วมันใหญ่มากกก ทั้งๆที่ครอปจากปกนอนอันนิดเดียว")
            Some(g) => {
                pi::write_preview(&pi::render(&dec.img, g, true).0, 3000, &d.previews, "view")?
            }
            None => pi::write_preview(&dec.img, 3000, &d.previews, "view")?,
        };
        app.state::<PosterState>()
            .keep_preview("view", preview.clone());
        Ok(ViewInfo {
            preview: preview.to_string_lossy().to_string(),
            width,
            height,
            file_size,
            ext: pi::ext_of(&p),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ล้างรูปที่เลือกไว้ (ปุ่ม ล้างทั้งหมด · เปลี่ยนรูป)
#[tauri::command]
pub fn poster_clear(st: State<'_, PosterState>, target: Option<String>) {
    if target.is_some() {
        *st.m_source.lock_or_recover() = None;
        *st.m_rendered.lock_or_recover() = None;
        return;
    }
    *st.source.lock_or_recover() = None;
    *st.rendered.lock_or_recover() = None;
    *st.chosen.lock_or_recover() = None;
    st.drop_prev();
}

/// ยกเลิกหน้าครอปของรูปที่เปิดใหม่ · คืนรูปที่กดใช้ไว้ก่อนเปิด (AUDIT ข้อ 42) · ตอบ false เมื่อไม่มีอะไรให้คืน หน้าจอล้างรูปเอง
#[tauri::command]
pub fn poster_restore(st: State<'_, PosterState>) -> bool {
    st.restore_prev()
}
