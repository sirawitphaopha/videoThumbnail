//! รายชื่อตัวเข้ารหัสในค่าตั้ง เพิ่ม แก้แถวเดิม และเอาออก (BUGS ข้อ 1154) · ที่นี่แก้แค่รายชื่อในหน่วยความจำ cmds.rs เป็นคนบันทึก
use std::fs::Metadata;
use std::path::Path;
use std::time::UNIX_EPOCH;

use super::EncoderExe;
use super::probe::Identity;
use crate::vencode::EncodeSet;

/// ขนาดกับเวลาแก้ไฟล์ มิลลิวินาที ใช้รู้ว่าไฟล์ถูกแทนด้วยอีกตัวหลังลองผ่าน · ไม่มีไฟล์ได้ None
pub fn stamp(path: &Path) -> Option<(u64, u64)> {
    let meta = std::fs::metadata(path).ok().filter(Metadata::is_file)?;
    let since = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;
    Some((meta.len(), since.as_millis() as u64))
}

/// Windows ไม่แยกตัวใหญ่ตัวเล็กในที่อยู่
fn same_path(a: &str, b: &str) -> bool {
    let clean = |s: &str| s.replace('/', "\\").to_lowercase();
    clean(a) == clean(b)
}

/// ลงรายชื่อ · ที่อยู่เดิมแก้แถวเดิม · ตัวเดียวกันที่ไฟล์เก่าหายไปแล้วคือย้ายไฟล์ ใช้เลขเดิม เรื่องในคิวที่เลือกไว้ใช้ต่อได้
pub fn put(set: &mut EncodeSet, path: &str, who: Identity, now: u64) -> Result<EncoderExe, String> {
    let (bytes, modified) = stamp(path.as_ref()).ok_or("ไฟล์หายไประหว่างลอง")?;
    let moved = |e: &EncoderExe| {
        (e.codec.as_str(), e.version.as_str(), e.bytes) == (who.codec, who.version.as_str(), bytes)
            && stamp(e.path.as_ref()).is_none()
    };
    let here = set.exes.iter().position(|e| same_path(&e.path, path));
    let at = here.or_else(|| set.exes.iter().position(moved));
    let kept = at.and_then(|i| set.exes.get(i)).map(|e| e.id.clone());
    let made = EncoderExe {
        // มีเวลาอยู่ในเลข จึงไม่ซ้ำกับตัวที่เคยเอาออกไป
        id: kept.unwrap_or_else(|| format!("{}-{now:x}", who.codec)),
        codec: who.codec.into(),
        path: path.into(),
        name: who.name,
        version: who.version,
        modded: who.modded,
        adds: who.adds,
        switches: who.switches,
        bytes,
        modified,
        tried: now.to_string(),
    };
    match at.and_then(|i| set.exes.get_mut(i)) {
        Some(row) => row.clone_from(&made),
        None => set.exes.push(made.clone()),
    }
    // ลองใหม่แล้วกลายเป็นตัวของอีกชนิด ใช้เป็นค่าตั้งต้นของชนิดเดิมต่อไม่ได้
    set.exe_default
        .retain(|codec, id| *id != made.id || *codec == made.codec);
    Ok(made)
}

/// เอาออกจากรายชื่อและค่าตั้งต้น ไม่แตะไฟล์
pub fn remove(set: &mut EncodeSet, id: &str) {
    set.exes.retain(|e| e.id != id);
    set.exe_default.retain(|_, chosen| chosen != id);
}

#[cfg(test)]
#[path = "list_tests.rs"]
mod tests;
