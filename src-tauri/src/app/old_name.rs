//! ย้ายข้อมูลจากชื่อเดิม ชั้นหนัง (identifier com.pkh.movieshelf) ไปชื่อใหม่ Medikammer (com.pkh.medikammer)
//! พี่กันเคาะชื่อใหม่และสั่ง *"เปลี่ยนทุกจุด เริ่มเลย"* 7 ธ.ค. 2569 (BUGS ข้อ 297 · ROADMAP ข้อ 65)
//! ทำครั้งเดียวตอนเปิดโปรแกรม ก่อน Tauri สร้างโฟลเดอร์ของชื่อใหม่ (ถ้าสร้างก่อน จะย้ายไม่ได้เพราะปลายทางมีอยู่แล้ว)
//! ① ย้ายโฟลเดอร์ทั้งก้อนด้วย rename ไดรฟ์เดียวกัน ไม่คัดลอก ไม่กินที่ · ปลายทางมีอยู่แล้วไม่แตะ ของเดิมอยู่ครบ
//! ② ไฟล์ .json ชั้นบนสุดของโฟลเดอร์ที่ย้าย (library.json เก็บที่อยู่ปกกับเฟรมแบบเต็ม) แก้ชื่อโฟลเดอร์เดิมเป็นชื่อใหม่
//! ③ ตัวแปลงที่ผู้ใช้ใส่เอง %LOCALAPPDATA%\ชั้นหนัง\ตัวแปลง ย้ายไป %LOCALAPPDATA%\Medikammer\ตัวแปลง
//! ข้อมูลในเบราว์เซอร์ของหน้าจอ (localStorage) อยู่ในโฟลเดอร์ EBWebView ของ local จึงย้ายตามไปด้วย

use std::fs;
use std::path::{Path, PathBuf};

use crate::app::outfile::write_synced;

pub const OLD_ID: &str = "com.pkh.movieshelf";
pub const NEW_ID: &str = "com.pkh.medikammer";
pub const OLD_NAME: &str = "ชั้นหนัง";
pub const NEW_NAME: &str = "Medikammer";
/// โฟลเดอร์ตัวแปลงที่ผู้ใช้ใส่เอง ใต้ %LOCALAPPDATA%\<ชื่อโปรแกรม>
pub const ENC_DIR: &str = "ตัวแปลง";

/// ผลการย้ายแต่ละโฟลเดอร์ ไว้จดลงบันทึกการใช้งาน
#[derive(Debug, PartialEq, Eq)]
pub enum Moved {
    /// ไม่มีของเดิม หรือปลายทางมีอยู่แล้ว ไม่ต้องทำอะไร
    Skip,
    /// ย้ายแล้ว แก้ที่อยู่ในไฟล์ json กี่ไฟล์
    Done(usize),
}

/// อยู่ในโฟลเดอร์ที่ย้ายจนกว่าแก้ที่อยู่ในไฟล์ครบ · ล้มกลางทางเปิดครั้งหน้าทำต่อ
/// เดิมเห็นว่าโฟลเดอร์ใหม่มีแล้วก็ข้าม ที่อยู่ปกในคลังชี้โฟลเดอร์ที่ไม่มีแล้วตลอดไป (BUGS ข้อ 1534)
const UNFINISHED: &str = "rename-unfinished";

/// ย้ายโฟลเดอร์เดียว แล้วแก้ข้อความ old เป็น new ในไฟล์ .json ชั้นบนสุด
fn move_dir(old: &Path, new: &Path, fix: &[(&str, &str)]) -> Result<Moved, String> {
    if new.join(UNFINISHED).exists() {
        return fix_all(new, fix).map(Moved::Done);
    }
    if !old.is_dir() || new.exists() {
        return Ok(Moved::Skip);
    }
    let stays = |e: String| format!("{e} ของเดิมยังอยู่ที่เดิม");
    if let Some(p) = new.parent() {
        fs::create_dir_all(p)
            .map_err(|e| stays(format!("สร้างโฟลเดอร์ {} ไม่ได้ {e}", p.display())))?;
    }
    let mark = old.join(UNFINISHED);
    fs::write(&mark, "").map_err(|e| stays(format!("เขียน {} ไม่ได้ {e}", mark.display())))?;
    fs::rename(old, new).map_err(|e| {
        let _ = fs::remove_file(&mark);
        stays(format!(
            "ย้าย {} ไป {} ไม่ได้ {e}",
            old.display(),
            new.display()
        ))
    })?;
    fix_all(new, fix).map(Moved::Done)
}

/// แก้ทุกไฟล์ในโฟลเดอร์ที่ย้ายมาแล้ว ทำซ้ำได้ · ครบแล้วเอาป้ายค้างออก
fn fix_all(new: &Path, fix: &[(&str, &str)]) -> Result<usize, String> {
    let fixed = fix_paths(new, fix)
        .map_err(|e| format!("{e} ข้อมูลย้ายมาแล้ว เปิดโปรแกรมครั้งหน้าแก้ที่อยู่ที่เหลือต่อ"))?;
    let _ = fs::remove_file(new.join(UNFINISHED));
    Ok(fixed)
}

fn fix_paths(new: &Path, fix: &[(&str, &str)]) -> Result<usize, String> {
    let mut fixed = 0;
    for entry in fs::read_dir(new).map_err(|e| e.to_string())?.flatten() {
        let p = entry.path();
        if p.extension().and_then(|x| x.to_str()) != Some("json")
            && !p.to_string_lossy().ends_with(".json.bak")
        {
            continue;
        }
        let text = match fs::read_to_string(&p) {
            Ok(text) => text,
            Err(e) if e.kind() == std::io::ErrorKind::InvalidData => continue,
            Err(e) => return Err(format!("อ่าน {} ไม่ได้ {e}", p.display())),
        };
        let mut out = text.clone();
        for (a, b) in fix {
            out = out.replace(a, b);
        }
        if out != text {
            // เขียนไฟล์ข้าง ๆ ก่อนแล้วสลับ ไฟล์ไม่ขาดกลางทางถ้าไฟดับ
            let tmp = p.with_extension("rename-tmp");
            write_synced(&tmp, out.as_bytes())
                .map_err(|e| format!("เขียน {} ไม่ได้ {e}", tmp.display()))?;
            fs::rename(&tmp, &p).map_err(|e| format!("แทน {} ไม่ได้ {e}", p.display()))?;
            fixed += 1;
        }
    }
    Ok(fixed)
}

/// ย้ายข้อมูลทั้งชุด roaming คือ %APPDATA% local คือ %LOCALAPPDATA% (แยกเป็นพารามิเตอร์ให้เทสใช้โฟลเดอร์ชั่วคราวได้)
pub fn migrate(roaming: &Path, local: &Path) -> Vec<(PathBuf, Result<Moved, String>)> {
    // ที่อยู่ในไฟล์ json เขียนแบบ JSON ทับเครื่องหมาย \ เป็น \\ จึงแก้ทั้งสองแบบ
    let enc_old_j = format!("{OLD_NAME}\\\\{ENC_DIR}");
    let enc_new_j = format!("{NEW_NAME}\\\\{ENC_DIR}");
    let enc_old = format!("{OLD_NAME}\\{ENC_DIR}");
    let enc_new = format!("{NEW_NAME}\\{ENC_DIR}");
    let fix: Vec<(&str, &str)> = vec![
        (OLD_ID, NEW_ID),
        (&enc_old_j, &enc_new_j),
        (&enc_old, &enc_new),
    ];
    let jobs = [
        (roaming.join(OLD_ID), roaming.join(NEW_ID)),
        (local.join(OLD_ID), local.join(NEW_ID)),
        (
            local.join(OLD_NAME).join(ENC_DIR),
            local.join(NEW_NAME).join(ENC_DIR),
        ),
    ];
    jobs.into_iter()
        .map(|(o, n)| {
            let r = move_dir(&o, &n, &fix);
            (n, r)
        })
        .collect()
}

/// เรียกตอนต้น run() ก่อนสร้างโปรแกรม · ล้มก็เปิดโปรแกรมต่อ ของเดิมยังอยู่ที่เดิมครบ ข้อความเก็บไว้จดลงบันทึกทีหลัง
/// ตัวตรวจ check-install ตั้ง MEDIKAMMER_NO_MIGRATE=1 ตัวที่ติดตั้งเพื่อเทสจะได้ไม่ย้ายข้อมูลจริงของพี่กัน
/// (ถ้าย้าย ตอนคืนของหลังเทสตัวตรวจลบไฟล์ตั้งค่าของชื่อใหม่ทิ้ง ข้อมูลหาย · เจอก่อนสร้างตัวติดตั้ง 0.12.0)
pub fn migrate_from_env() -> Vec<String> {
    if std::env::var("MEDIKAMMER_NO_MIGRATE").as_deref() == Ok("1") {
        return Vec::new();
    }
    let (Some(r), Some(l)) = (
        std::env::var_os("APPDATA"),
        std::env::var_os("LOCALAPPDATA"),
    ) else {
        return Vec::new();
    };
    migrate(Path::new(&r), Path::new(&l))
        .into_iter()
        .filter_map(|(dir, res)| match res {
            Ok(Moved::Skip) => None,
            Ok(Moved::Done(n)) => Some(format!(
                "ย้ายข้อมูลจากชื่อเดิมไป {} แล้ว แก้ที่อยู่ในไฟล์ {n} ไฟล์",
                dir.display()
            )),
            Err(e) => Some(format!("ย้ายข้อมูลจากชื่อเดิมไม่ครบ {e}")),
        })
        .collect()
}

#[cfg(test)]
#[path = "old_name_tests.rs"]
mod tests;
