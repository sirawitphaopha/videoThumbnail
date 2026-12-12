//! ตัดรูปตามค่าครอปเต็มรูป (หมุน พลิก เอียง แล้วตัด ไม่ย่อขยาย) กับตัวตรวจลายน้ำจากที่มาของรูป
//! แยกจาก covers.rs 12 ธ.ค. 2569 เนื้อเดิมไม่แก้ (BUGS ข้อ 430)

/// ลายน้ำของปกจากเว็บนี้ · ตรวจจากที่มาของรูป JavDB ประทับ javdb.com บนปกทุกใบ (BUGS ข้อ 391.1 SDMF-055 ปกจาก JavDB มีลายน้ำ)
/// ปกจาก FANZA (pics.dmm.co.jp) ไม่มีลายน้ำ · เว็บอื่นที่เจอว่ามีลายน้ำ เติมที่นี่
pub fn watermark_of(url: &str) -> Option<&'static str> {
    let u = url.to_ascii_lowercase();
    if u.contains("jdbstatic.com") || u.contains("javdb") { Some("javdb.com") }
    else if u.contains("javbus.com") { Some("javbus.com") }
    else { None }
}


/// หมุน พลิก เอียงตามค่าครอป แล้วตัดตามกรอบ ไม่ย่อขยาย
pub(super) fn crop_geo(src: &image::RgbImage, g: &crate::cover::poster_image::Geometry) -> image::RgbImage {
    use image::imageops;
    let t = match g.rotate % 360 {
        90 => imageops::rotate90(src),
        180 => imageops::rotate180(src),
        270 => imageops::rotate270(src),
        _ => src.clone(),
    };
    let t = if g.flip { imageops::flip_horizontal(&t) } else { t };
    let t = if g.tilt.abs() > 0.001 { crate::cover::poster_image::tilt_fill(&t, g.tilt) } else { t };
    let (w, h) = t.dimensions();
    let cx = ((g.x.clamp(0.0, 1.0) * f64::from(w)).round() as u32).min(w.saturating_sub(1));
    let cy = ((g.y.clamp(0.0, 1.0) * f64::from(h)).round() as u32).min(h.saturating_sub(1));
    let cw = ((g.w.clamp(0.0, 1.0) * f64::from(w)).round() as u32).clamp(1, w - cx);
    let ch = ((g.h.clamp(0.0, 1.0) * f64::from(h)).round() as u32).clamp(1, h - cy);
    imageops::crop_imm(&t, cx, cy, cw, ch).to_image()
}
