//! บันทึกไฟล์ซับแบบปลอดภัย ไฟล์ทำค้าง สำรองไฟล์เดิม และกันไฟล์ที่ถูกแก้ข้างนอก
//! แยกจาก subtitle/subdoc/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R6 (BUGS ข้อ 977.6) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;
use crate::app::long_path;

// ---------------------------------------------------------------- ไฟล์

pub(super) fn stamp(p: &Path) -> (u64, u64) {
    let m = std::fs::metadata(p).ok();
    let size = m.as_ref().map_or(0, std::fs::Metadata::len);
    let mtime = m
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64);
    (size, mtime)
}

/// ไฟล์ชั่วคราวข้างไฟล์ปลายทาง ชื่อไม่ชนใคร
pub(crate) fn partial_of(target: &Path) -> PathBuf {
    let tail = format!(".{}.partial", crate::cover::poster_image::unique());
    long_path::beside(target, &tail)
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub path: String,
    pub enc: Enc,
    /// ตัวอักษรที่รหัสเดิมเก็บไม่ได้ จึงเปลี่ยนเป็น UTF-8
    pub bad_char: Option<String>,
    pub source: Source,
    /// ไดรฟ์ที่ไม่มีถังขยะ (แฟลชไดรฟ์ ไดรฟ์เครือข่าย) ไฟล์เดิมเก็บเป็นไฟล์นี้ข้างกัน · ไดรฟ์ในเครื่องลงถังขยะ ได้ None (AUDIT 2026-12-12 ข้อ 63)
    pub backup: Option<String>,
}

/// ชื่อไฟล์สำรองของไฟล์เดิมที่ยังไม่มีในโฟลเดอร์ · <ชื่อ>.bak <ชื่อ>.bak2 <ชื่อ>.bak3 ไม่ทับไฟล์สำรองรอบก่อน
pub fn backup_name(target: &Path) -> PathBuf {
    (1..)
        .map(|n| {
            if n == 1 {
                long_path::beside(target, ".bak")
            } else {
                long_path::beside(target, &format!(".bak{n}"))
            }
        })
        .find(|p| !p.exists())
        .unwrap_or_else(|| long_path::beside(target, ".bak"))
}

/// ชนิดไฟล์ที่หน้าแก้ซับเขียนเองได้ นอกนั้นแปลงตอนเปิด เขียนทับแล้วเนื้อไม่ตรงนามสกุล
fn written_here(file: &Path) -> bool {
    file.extension().is_some_and(|e| {
        ["srt", "ass", "ssa", "vtt", "txt"]
            .iter()
            .any(|k| e.eq_ignore_ascii_case(k))
    })
}

/// บันทึก · mode "replace" เขียนทับไฟล์ที่เปิดอยู่ (ไฟล์เดิมลงถังขยะ) · "new" ไฟล์ใหม่ห้ามมีอยู่แล้ว (ตอบ "exists")
/// ก่อนเขียนทับเช็กว่าไฟล์ไม่ได้ถูกแก้จากที่อื่นหลังเปิด (ตอบ "changed") เว้นแต่ force
pub fn save(doc: &SubDoc, target: &Path, mode: &str, force: bool) -> Result<Saved, String> {
    let (bytes, enc, bad) = to_bytes(doc);
    if mode == "replace" {
        let src = doc
            .source
            .as_ref()
            .filter(|s| !s.in_movie)
            .ok_or("ซับนี้อยู่ในไฟล์หนัง บันทึกทับไม่ได้ ต้องบันทึกเป็นไฟล์ใหม่")?;
        if Path::new(&src.path) != target {
            return Err("บันทึกทับได้เฉพาะไฟล์ที่เปิดอยู่".into());
        }
        if !written_here(target) {
            return Err("ซับชนิดนี้เปิดดูได้อย่างเดียว ต้องบันทึกเป็นไฟล์ใหม่ชนิดอื่น".into());
        }
        if !target.exists() {
            return Err("missing".into());
        }
        if !force && stamp(target) != (src.size, src.mtime) {
            return Err("changed".into());
        }
        if !crate::app::outfile::not_in_use(target) {
            return Err("ไฟล์ซับถูกเปิดอยู่ในโปรแกรมอื่น ปิดโปรแกรมนั้นก่อนแล้วกดบันทึกใหม่".into());
        }
    } else if target.exists() {
        return Err("exists".into());
    }
    let partial = partial_of(target);
    // จดไว้ ไฟดับกลางทาง ตอนเปิดครั้งหน้าลบไฟล์ที่เขียนไม่ครบ หรือย้ายไฟล์ที่ตรวจครบแล้วเข้าชื่อจริงถ้าไฟล์เดิมลงถังขยะไปแล้ว (BUGS ข้อ 162.4)
    let tracked =
        crate::app::inflight::track(&partial, Some(target), crate::app::inflight::Kind::Temp)?;
    {
        use std::io::Write;
        let mut f = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&partial)
            .map_err(|e| format!("เขียนไฟล์ไม่ได้ {e}"))?;
        f.write_all(&bytes)
            .and_then(|_| f.sync_all())
            .map_err(|e| {
                let _ = std::fs::remove_file(&partial);
                format!("เขียนไฟล์ไม่ได้ {e}")
            })?;
    }
    // อ่านกลับต้องได้ไบต์ที่ตั้งใจเขียน
    if std::fs::read(&partial).ok().as_deref() != Some(&bytes[..]) {
        let _ = std::fs::remove_file(&partial);
        return Err("เขียนแล้วอ่านกลับไม่ตรง ไฟล์เดิมยังอยู่ครบ".into());
    }
    tracked.ready()?;
    let mut backup = None;
    let has_bin = crate::app::outfile::drive_is_fixed(target) && crate::app::trash::takes(target);
    if mode == "replace" && !has_bin {
        // แฟลชไดรฟ์กับไดรฟ์เครือข่ายไม่มีถังขยะ ส่งลงถังแล้วไฟล์หายถาวร · เก็บไฟล์เดิมเป็น .bak ข้างกันแทน แล้วบอกบนจอ (AUDIT 2026-12-12 ข้อ 63)
        // ที่อยู่ยาวเกินที่ถังขยะรับก็ทางเดียวกัน เดิมบันทึกไม่ได้เลยสักครั้ง (BUGS ข้อ 1526)
        let bak = backup_name(target);
        crate::cover::rename::move_no_replace(target, &bak).map_err(|p| {
            let _ = std::fs::remove_file(&partial);
            format!(
                "เก็บไฟล์เดิมเป็น {} ไม่สำเร็จ {}  ไฟล์เดิมยังอยู่ครบ",
                bak.display(),
                p.title
            )
        })?;
        crate::cover::rename::move_no_replace(&partial, target).map_err(|p| {
            format!(
                "เอาไฟล์ใหม่มาแทนไม่สำเร็จ {}  ไฟล์เดิมอยู่ที่ {} ไฟล์ใหม่อยู่ที่ {}",
                p.title,
                bak.display(),
                partial.display()
            )
        })?;
        backup = Some(bak.display().to_string());
    } else if mode == "replace" {
        // ไฟล์เดิมลงถังขยะด้วยชื่อจริง (กู้คืนได้) แล้วเอาไฟล์ใหม่มาแทน · ย้ายไม่สำเร็จ ไฟล์เดิมยังอยู่ในถังขยะ ไฟล์ใหม่อยู่ที่ .partial
        crate::app::outfile::to_trash(target).inspect_err(|_e| {
            let _ = std::fs::remove_file(&partial);
        })?;
        crate::cover::rename::move_no_replace(&partial, target).map_err(|p| {
            format!(
                "เอาไฟล์ใหม่มาแทนไม่สำเร็จ {}  ไฟล์เดิมอยู่ในถังขยะ ไฟล์ใหม่อยู่ที่ {}",
                p.title,
                partial.display()
            )
        })?;
    } else if let Err(p) = crate::cover::rename::move_no_replace(&partial, target) {
        let _ = std::fs::remove_file(&partial);
        return Err(if p.kind == "duplicate" {
            "exists".into()
        } else {
            p.title
        });
    }
    crate::app::actlog::note(
        "บันทึกไฟล์ซับ",
        &format!(
            "{} ({}{})",
            target.display(),
            enc.charset,
            if bad.is_some() {
                " เปลี่ยนรหัสเพราะมีตัวอักษรที่รหัสเดิมเก็บไม่ได้"
            } else {
                ""
            }
        ),
    );
    let (size, mtime) = stamp(target);
    Ok(Saved {
        path: target.display().to_string(),
        enc,
        bad_char: bad.map(|c| c.to_string()),
        source: Source {
            path: target.display().to_string(),
            in_movie: false,
            size,
            mtime,
            tid: None,
        },
        backup,
    })
}
