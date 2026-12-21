//! ภาพหนังกับซับเป็น PNG ย่อขยายเป็นขนาดแสดง วางซับทับภาพ และวาดซับลงภาพที่มีอยู่
//! แยกจาก subtitle/subshot.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ภาพหนังย่อขยายเป็นขนาดแสดงผล (จุดภาพสี่เหลี่ยมจัตุรัส) · ซับวางทับทีหลังด้วย subs_on_png
pub(super) fn frame_filter(w: u32, h: u32) -> String {
    format!("scale={w}:{h},setsar=1")
}

/// ภาพที่ได้ บันทึกเป็นไฟล์ใหม่ หรือใส่คลิปบอร์ด
pub(super) fn bytes_out(
    png: &[u8],
    req: &SnapReq,
    hwnd: isize,
    movie: &Option<PathBuf>,
) -> Result<SnapOut, String> {
    let img = image::load_from_memory_with_format(png, image::ImageFormat::Png)
        .map_err(|e| format!("อ่านภาพที่วาดไม่ได้ {e}"))?;
    let (iw, ih) = (img.width(), img.height());
    if req.dest == "copy" {
        if !req.dry {
            crate::app::winutil::clipboard_image(hwnd, png, &img.to_rgba8())?;
        }
        return Ok(SnapOut {
            path: None,
            w: iw,
            h: ih,
            bytes: png.len(),
        });
    }
    // ที่เก็บแบบ Aegisub ?video โฟลเดอร์ของหนัง · วิดีโอจำลองใช้โฟลเดอร์ของซับ ไม่มีใช้โฟลเดอร์ผู้ใช้ ชื่อ dummy
    let (dir, stem) = match movie {
        Some(m) => (
            m.parent().map(Path::to_path_buf).unwrap_or_default(),
            m.file_stem()
                .map_or_else(|| "video".into(), |s| s.to_string_lossy().to_string()),
        ),
        None => {
            let d = req
                .dir
                .as_deref()
                .filter(|d| !d.is_empty() && Path::new(d).is_dir())
                .map(PathBuf::from)
                .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
                .ok_or("หาโฟลเดอร์ที่บันทึกไม่เจอ")?;
            (d, "dummy".to_string())
        }
    };
    let p = save_new(&dir, &stem, req.frame, png)?;
    Ok(SnapOut {
        path: Some(p.display().to_string()),
        w: iw,
        h: ih,
        bytes: png.len(),
    })
}

/// เฉพาะซับพื้นโปร่งใสเป็น PNG (ภาพที่วางทับภาพหนังบนจอ และบันทึกแบบเฉพาะซับ)
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
pub(crate) fn overlay_png(
    tools: &Path,
    work: &Path,
    doc: &SubDoc,
    fonts: Option<&Path>,
    t_ms: f64,
    w: u32,
    h: u32,
    ow: u32,
    oh: u32,
) -> Result<Vec<u8>, String> {
    png_rgba(
        subs_rgba(tools, work, doc, fonts, t_ms, w, h, ow, oh)?,
        w,
        h,
    )
}

/// ซับวางบนภาพพื้น base (PNG ภาพหนังหรือวิดีโอจำลอง) ได้ PNG ขนาด w × h · ภาพพื้นที่ขนาดไม่ตรงย่อขยายก่อน
/// ผสมแบบเดียวกับตัวเล่น สีซับคูณความทึบบวกพื้นคูณส่วนที่เหลือ
#[allow(
    clippy::too_many_arguments,
    reason = "พารามิเตอร์แต่ละตัวเป็นค่าของขั้นตอนนี้โดยตรง รวมเป็นโครงสร้างแล้วอ่านยากกว่าและไม่มีที่อื่นใช้ร่วม (BUGS ข้อ 571.7)"
)]
pub(crate) fn subs_on_png(
    tools: &Path,
    work: &Path,
    doc: &SubDoc,
    base: &[u8],
    fonts: Option<&Path>,
    t_ms: f64,
    w: u32,
    h: u32,
    ow: u32,
    oh: u32,
) -> Result<Vec<u8>, String> {
    let mut bg = image::load_from_memory(base)
        .map_err(|e| format!("อ่านภาพพื้นไม่ได้ {e}"))?
        .to_rgb8();
    if bg.width() != w || bg.height() != h {
        bg = image::imageops::resize(&bg, w, h, image::imageops::FilterType::Triangle);
    }
    let sub = subs_rgba(tools, work, doc, fonts, t_ms, w, h, ow, oh)?;
    for (p, s) in bg.pixels_mut().zip(sub.as_chunks::<4>().0.iter()) {
        let a = s[3] as u32;
        if a == 0 {
            continue;
        }
        for k in 0..3 {
            p.0[k] = ((s[k] as u32 * a + p.0[k] as u32 * (255 - a) + 127) / 255) as u8;
        }
    }
    let mut v = std::io::Cursor::new(Vec::new());
    bg.write_to(&mut v, image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(v.into_inner())
}
