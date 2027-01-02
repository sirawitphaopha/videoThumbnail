//! จับคู่รูปปก งานระดับไฟล์บนดิสก์ เทียบที่อยู่ ค่า hash ภาพเล็ก เขียนแบบไม่ทับ แทนไฟล์ของโปรแกรมเอง ลงถังขยะ
//! แยกจาก save.rs ตอนจัดรูปแบบ (BUGS ข้อ 856)
use super::*;
use crate::app::inflight;
use crate::app::long_path::with_tail;

pub(crate) fn same_file(a: &Path, b: &Path) -> bool {
    a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase()
}

/// ปกนี้ใช้ไฟล์นี้เป็นไฟล์ที่เก็บหรือรูปต้นทางไหม
pub(crate) fn holds(c: &LinkedCover, f: &str) -> bool {
    let p = Path::new(f);
    same_file(Path::new(&c.source), p)
        || c.file
            .as_deref()
            .is_some_and(|x| same_file(Path::new(x), p))
}

/// ปกนี้ใช้ไฟล์นี้อยู่ไหม ช่องไหนก็ได้ ทั้งไฟล์ที่เก็บ รูปต้นทาง และสำเนาในโปรแกรม
/// ไฟล์ในโปรแกรมตั้งชื่อตามค่า hash รูปเดียวกันจึงเป็นไฟล์เดียวกันข้ามช่องได้ เช่นสำเนาของปกเก่าคือไฟล์หลักของปกใหม่ (AUDIT 12 พ.ย. 2569 ข้อ 1)
pub(crate) fn uses(c: &LinkedCover, f: &str) -> bool {
    holds(c, f)
        || c.app_copy
            .as_deref()
            .is_some_and(|x| same_file(Path::new(x), Path::new(f)))
}

pub(crate) fn sha_of(bytes: &[u8]) -> String {
    crate::media::probe::hex(&Sha256::digest(bytes))
}

pub(crate) fn file_sha(p: &Path) -> Option<String> {
    fs::read(p).ok().map(|b| sha_of(&b))
}

pub(super) fn safe_id(id: &str) -> String {
    id.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' {
                c
            } else {
                '_'
            }
        })
        .take(80)
        .collect()
}

/// ภาพเล็กของปกจับคู่ สูง 450 คงสัดส่วน แบบเดียวกับปกในไฟล์ · ชื่อมีค่า hash เปลี่ยนรูปแล้วหน้าจอไม่ได้ภาพเก่าค้าง
pub(super) fn write_thumb(
    env: &WriteEnv,
    id: &str,
    orient: &str,
    img: &image::RgbImage,
    sha: &str,
) -> Result<(PathBuf, f32), String> {
    fs::create_dir_all(env.thumbs).map_err(|e| e.to_string())?;
    let (w, h) = img.dimensions();
    let nw = ((w as f64 * 450.0 / h.max(1) as f64).round() as u32).max(1);
    let small = crate::app::imgresize::rgb(img, nw, 450, crate::app::imgresize::Q::Smooth);
    let out = env
        .thumbs
        .join(format!("{}-l{orient}-{}-a.jpg", safe_id(id), &sha[..12]));
    fs::write(&out, pi::encode(&small, "jpg", 85)?).map_err(|e| e.to_string())?;
    Ok((out, w as f32 / h.max(1) as f32))
}

/// เขียนไฟล์ชั่วคราวให้เสร็จ · เขียนไม่จบ (ดิสก์เต็ม ไดรฟ์หลุด) ลบของที่ค้างทันที
/// งานจบแล้วชื่อออกจากทะเบียน ตัวกวาดตอนเปิดครั้งหน้าไม่รู้จัก เดิมค้างข้างหนังเรื่องละไฟล์ กดซ้ำได้เพิ่มอีกชุด (BUGS ข้อ 1534)
pub(super) fn fill(
    temp: &Path,
    write: impl FnOnce(&Path) -> std::io::Result<()>,
) -> Result<(), String> {
    write(temp).map_err(|e| {
        let _ = fs::remove_file(temp);
        crate::app::drives::write_failed("เขียนไฟล์รูปไม่ได้", temp, &e)
    })
}

/// วางไบต์ลงไฟล์ใหม่แบบไม่มีจังหวะทับ · เขียนไฟล์ชั่วคราวข้าง ๆ แล้วย้ายแบบไม่แทนที่
pub(crate) fn write_new(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let temp = with_tail(target, &format!(".{}.partial", pi::unique()));
    // จดไว้ ไฟดับกลางทาง ตอนเปิดครั้งหน้าลบหรือย้ายเข้าชื่อจริง (BUGS ข้อ 162.4)
    let t = inflight::track(&temp, Some(target), inflight::Kind::Temp)?;
    fill(&temp, |f| fs::write(f, bytes))?;
    t.ready()?;
    if let Err(p) = crate::cover::rename::move_no_replace(&temp, target) {
        let _ = fs::remove_file(&temp);
        return Err(p.title);
    }
    Ok(())
}

/// ชื่อที่ย้ายปกรุ่นก่อนไปหลบ ลงท้ายด้วยนามสกุลเดิม ลงถังขยะแล้วกู้คืนได้เป็นรูปที่เปิดได้
/// (BUGS ข้อ 174.13 · เดิมแทนนามสกุลเป็น .old กู้คืนแล้ว Windows เปิดไม่ได้) · ตัวคืนไฟล์ค้างของ inflight ดูคำว่า .old ในชื่อ ยังเจอเหมือนเดิม
pub(crate) fn old_name(target: &Path) -> PathBuf {
    match target.extension().map(|e| e.to_string_lossy().into_owned()) {
        Some(ext) if !ext.is_empty() => with_tail(target, &format!(".{}.old.{ext}", pi::unique())),
        _ => with_tail(target, &format!(".{}.old", pi::unique())),
    }
}

/// แทนไฟล์ของโปรแกรมเอง · ไฟล์ใหม่เขียนเสร็จก่อน ค่อยเอาของเก่าออก พังกลางทางของเก่ากลับที่เดิม
pub(crate) fn replace_own(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let temp = with_tail(target, &format!(".{}.partial", pi::unique()));
    let t = inflight::track(&temp, Some(target), inflight::Kind::Temp)?;
    fill(&temp, |f| fs::write(f, bytes))?;
    t.ready()?;
    let old = old_name(target);
    // ปกรุ่นก่อนที่ย้ายหลบ ไฟดับก่อนไฟล์ใหม่เข้าที่ ตอนเปิดครั้งหน้าย้ายกลับ (BUGS ข้อ 162.4)
    let mut keep_old = inflight::track(&old, Some(target), inflight::Kind::Old)?;
    if let Err(p) = crate::cover::rename::move_no_replace(target, &old) {
        let _ = fs::remove_file(&temp);
        return Err(p.title);
    }
    if let Err(p) = crate::cover::rename::move_no_replace(&temp, target) {
        let _ = crate::cover::rename::move_no_replace(&old, target);
        let _ = fs::remove_file(&temp);
        return Err(p.title);
    }
    // ไฟล์รุ่นก่อนลงถังขยะ กู้คืนได้ (AUDIT 12 พ.ย. 2569 ข้อ 11 · เดิมลบถาวร ไฟล์ครอปเดิมหายกู้ไม่ได้)
    // ลงถังไม่ได้ ไฟล์อยู่ข้างกันต่อ to_trash จดลงบันทึกการใช้งานแล้ว ไม่ลบถาวร (BUGS ข้อ 1416 1526)
    if crate::app::outfile::to_trash(&old).is_err() {
        keep_old.leave();
    }
    Ok(())
}

/// ลบไฟล์ที่โปรแกรมทำเองลงถังขยะ ถ้ายังไม่ถูกแก้ · คืนข้อความเมื่อไม่ลบ
pub(crate) fn trash_own(f: &Path, sha: &Option<String>) -> Option<String> {
    if !f.exists() {
        return None;
    }
    if file_sha(f) != *sha {
        return Some(format!(
            "{} ถูกแก้หลังโปรแกรมทำไว้ ไม่ลบให้",
            f.file_name().unwrap_or_default().to_string_lossy()
        ));
    }
    if !crate::app::outfile::drive_is_fixed(f.parent().unwrap_or(Path::new(""))) {
        return Some(format!(
            "{} อยู่บนไดรฟ์ที่ไม่มีถังขยะ ไม่ลบให้ ลบเองได้",
            f.file_name().unwrap_or_default().to_string_lossy()
        ));
    }
    crate::app::outfile::to_trash(f).err().map(|e| {
        format!(
            "{} {e}",
            f.file_name().unwrap_or_default().to_string_lossy()
        )
    })
}

#[cfg(test)]
#[path = "diskfile_tests.rs"]
mod tests;
