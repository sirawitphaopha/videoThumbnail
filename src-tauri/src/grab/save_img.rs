//! ทำภาพที่บันทึก ภาพเต็มของเฟรม วางซับรูปทับ ภาพพร้อมข้อมูล และเขียนไฟล์ใหม่โดยไม่ทับของเดิม
//! แยกจาก grab/save.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use crate::cover::rename::move_no_replace;

/// ภาพเต็มของเฟรมจากไฟล์หนังตรงเฟรม เป็น PNG 8 bit · pre แปลงแสงของหนัง HDR เป็นภาพธรรมดา (hdr::sdr_pre)
pub(super) fn frame_png(tools: &Path, movie: &Path, ss: f64, pre: &str) -> Result<Vec<u8>, String> {
    let mut a = crate::video::vidframes::seek_args(tools, movie, ss, 1);
    a.extend([
        "-an".into(),
        "-sn".into(),
        "-vf".into(),
        format!("{pre}{},format=rgb24", calc::full_filter()).into(),
        "-f".into(),
        "image2pipe".into(),
        "-c:v".into(),
        "png".into(),
        "-".into(),
    ]);
    let o = run_tool_timeout(tools, "ffmpeg", &a as &[OsString], Duration::from_secs(90))?;
    if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 8 {
        return Err("ถอดภาพเฟรมจากไฟล์หนังไม่ได้".into());
    }
    Ok(o.stdout)
}

/// วางภาพซับรูป (PNG มีช่องโปร่งใส) ลงบนภาพเฟรม ย่อขยายตามสัดส่วนของผืนซับต่อภาพ
pub fn overlay_sub(base: &[u8], sub: &[u8], g: OvGeo) -> Result<Vec<u8>, String> {
    let mut bg = image::load_from_memory(base)
        .map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))?
        .to_rgb8();
    let sub = image::load_from_memory(sub)
        .map_err(|e| format!("อ่านภาพซับไม่ได้ {e}"))?
        .to_rgba8();
    let (w, h) = (bg.width(), bg.height());
    let (sx, sy) = (w as f64 / g.cw.max(1) as f64, h as f64 / g.ch.max(1) as f64);
    let (nw, nh) = (
        ((sub.width() as f64 * sx).round() as u32).max(1),
        ((sub.height() as f64 * sy).round() as u32).max(1),
    );
    let sub = if (nw, nh) != (sub.width(), sub.height()) {
        crate::app::imgresize::rgba(&sub, nw, nh, crate::app::imgresize::Q::Smooth)
    } else {
        sub
    };
    let (ox, oy) = (
        (g.x as f64 * sx).round() as i64,
        (g.y as f64 * sy).round() as i64,
    );
    for (x, y, s) in sub.enumerate_pixels() {
        let (px, py) = (ox + x as i64, oy + y as i64);
        if px < 0 || py < 0 || px >= w as i64 || py >= h as i64 || s.0[3] == 0 {
            continue;
        }
        let p = bg.get_pixel_mut(px as u32, py as u32);
        let a = s.0[3] as u32;
        for k in 0..3 {
            p.0[k] = ((s.0[k] as u32 * a + p.0[k] as u32 * (255 - a) + 127) / 255) as u8;
        }
    }
    let mut v = std::io::Cursor::new(Vec::new());
    bg.write_to(&mut v, image::ImageFormat::Png)
        .map_err(|e| e.to_string())?;
    Ok(v.into_inner())
}

/// ภาพเฟรมแบบ HDR หรือ 10 บิต · ภาพเต็ม 16 bit ไม่แปลงแสง วางซับรูปหรือซับตัวหนังสือแบบแปลงสี แล้วเป็น HEIC 10 bit หรือ PNG 16 บิต (ext png) · คืนไฟล์กับขนาด
pub(super) fn save_rich(
    one: &One,
    it: &SaveItem,
    ov_png: Option<&[u8]>,
    ext: &str,
) -> Result<(Vec<u8>, u32, u32), String> {
    let c = one.color;
    let png = crate::grab::hdr::frame_png16(one.tools, one.movie, it.ss, one.color)?;
    let mut img = image::load_from_memory(&png)
        .map_err(|e| format!("อ่านภาพเฟรมไม่ได้ {e}"))?
        .to_rgb16();
    let (w, h) = (img.width(), img.height());
    match (ov_png, it.ov, one.doc) {
        (Some(sub), Some(g), _) => crate::grab::hdr::overlay16(&mut img, sub, g, c)?,
        (_, _, Some(d)) => {
            let sub = crate::subtitle::subshot::overlay_png(&one.paint(d, it, w, h))?;
            crate::grab::hdr::overlay16(
                &mut img,
                &sub,
                OvGeo {
                    x: 0,
                    y: 0,
                    cw: w,
                    ch: h,
                },
                c,
            )?;
        }
        _ => {}
    }
    // PNG 16 บิต หนัง HDR ใส่สีกับการแปลงแสงของหนังลงก้อน cICP หนัง 10 บิตธรรมดาไม่ใส่ (AUDIT-2026-12-12 ข้อ 84)
    if ext == "png" {
        let (prim, tr, _, _) = crate::grab::hdr::cicp(c);
        return Ok((
            crate::grab::png16::png16_bytes(&img, c.hdr.then_some((prim, tr)))?,
            w,
            h,
        ));
    }
    Ok((
        crate::grab::hdr::heic_of(one.tools, &img, one.fi.quality, c)?,
        w,
        h,
    ))
}

/// ต้นข้อความผิดพลาดตอนชื่อหนังชนกับเรื่องอื่น ตามด้วยที่อยู่ของเรื่องที่ชนบรรทัดละเรื่อง (หน้าจอแยกจากข้อความนี้แล้วขึ้นหน้าต่างเปลี่ยนชื่อ)
pub const CLASH: &str = "clash:";

/// เขียนไฟล์ภาพใหม่ มีไฟล์ชื่อนี้แล้วได้ false ไม่ทับ
/// เขียนชื่อชั่วคราวให้ครบก่อนแล้วค่อยได้ชื่อจริง ไฟดับกลางทางจึงไม่เหลือไฟล์ครึ่งรูปที่นับว่าบันทึกแล้ว (BUGS ข้อ 1534)
pub(in crate::grab) fn write_new(p: &Path, data: &[u8]) -> Result<bool, String> {
    if p.exists() {
        return Ok(false);
    }
    let tail = format!(".{}.partial", crate::cover::poster_image::unique());
    let partial = crate::app::long_path::beside(p, &tail);
    let _noted = crate::app::inflight::track(&partial, Some(p), crate::app::inflight::Kind::Temp)?;
    let made = std::fs::File::create(&partial)
        .and_then(|mut f| f.write_all(data).and_then(|()| f.sync_all()))
        .map_err(|e| format!("เขียนไฟล์ภาพไม่ได้ {e}"));
    let put = made.and_then(|()| match move_no_replace(&partial, p) {
        Ok(()) => Ok(true),
        Err(why) if why.kind == "duplicate" => Ok(false),
        Err(why) => Err(format!("ตั้งชื่อไฟล์ภาพไม่ได้ {}", why.title)),
    });
    if put != Ok(true) {
        let _ = std::fs::remove_file(&partial);
    }
    put
}
