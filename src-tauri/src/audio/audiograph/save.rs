//! กราฟเสียง เขียนไฟล์รูปกับตาราง · แยกจาก audiograph/mod.rs ตามเกณฑ์ไฟล์ยาว 450 บรรทัด (AUDIT ข้อ 112) ย้ายมาทั้งก้อน
use super::*;
use crate::app::long_path::{beside, named};

/// เขียนไฟล์ตามที่ขอ · replace คนกดยืนยันเขียนทับในกล่องของ Windows แล้ว เขียนลงไฟล์ชั่วคราวข้างกันแล้วย้ายทับ ไฟล์เดิมไม่ค้างครึ่งไฟล์
/// ไม่ replace ชื่อชนต่อท้าย (2) แบบเดิม (AUDIT ข้อ 112 · เดิมเปลี่ยนชื่อเองทุกครั้ง กดเขียนทับแล้วได้ไฟล์ชื่อใหม่)
pub(crate) fn write_out(want: &Path, data: &[u8], replace: bool) -> Result<String, String> {
    write_out_with(want, replace, |f| {
        std::io::Write::write_all(f, data).map_err(|e| format!("บันทึกไม่ได้: {e}"))
    })
}

/// เขียนไฟล์ด้วยตัวเขียนที่ส่งมา กติกาชื่อกับเขียนทับแบบเดียวกับ write_out
/// ไฟล์ใหญ่ เช่น TIFF 16 bit เขียนทีละแถบลงไฟล์ตรง ไม่ต้องกองทั้งไฟล์ในหน่วยความจำ (BUGS ข้อ 174.12)
/// เขียนไม่สำเร็จ ไฟล์ที่เขียนค้างครึ่งไฟล์ถูกลบ ไฟล์เดิมไม่ถูกแตะ
pub(crate) fn write_out_with(
    want: &Path,
    replace: bool,
    fill: impl FnOnce(&mut std::fs::File) -> Result<(), String>,
) -> Result<String, String> {
    if replace {
        let tmp = beside(want, &format!(".tmp-{}", std::process::id()));
        let mut f = std::fs::File::create(&tmp).map_err(|e| format!("บันทึกไม่ได้: {e}"))?;
        if let Err(e) = fill(&mut f) {
            drop(f);
            let _ = std::fs::remove_file(&tmp);
            return Err(e);
        }
        drop(f);
        std::fs::rename(&tmp, want).map_err(|e| {
            let _ = std::fs::remove_file(&tmp);
            format!("บันทึกทับไฟล์เดิมไม่ได้: {e}")
        })?;
        return Ok(want.display().to_string());
    }
    // ไม่เขียนทับ ชื่อชนต่อท้าย (2) (3)
    let stem = want
        .file_stem()
        .map_or_else(|| "กราฟเสียง".into(), |s| s.to_string_lossy().to_string());
    let ext = want
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    let dir = want
        .parent()
        .map(std::path::Path::to_path_buf)
        .unwrap_or_default();
    // ชื่อยาวเกินที่ Windows รับ ย่อให้ ไม่ใช่บันทึกไม่ได้ (BUGS ข้อ 1505 · รายงานตรวจรวมข้อ 105)
    let mut target = named(&dir, &stem, &ext);
    let mut i = 2;
    while target.exists() {
        target = named(&dir, &stem, &format!(" ({i}){ext}"));
        i += 1;
    }
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|e| format!("บันทึกไม่ได้: {e}"))?;
    if let Err(e) = fill(&mut f) {
        drop(f);
        let _ = std::fs::remove_file(&target);
        return Err(e);
    }
    Ok(target.display().to_string())
}
