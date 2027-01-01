//! ใบงานย้ายที่เก็บ · เขียนก่อนเริ่มคัดลอก ลบเมื่อย้ายจบ ไฟดับกลางทางแล้วเปิดใหม่ ทำต่อหรือคืนที่เดิมให้เอง (BUGS ข้อ 1526)
//! เดิมไม่มีใบงาน ดับระหว่างสลับแล้วปกว่างทั้งคลัง ข้อมูลค้างใน .old โดยไม่มีใครบอก
//! 🔴 ลบเฉพาะสองอย่าง ของเดิมที่ที่ใหม่มีครบแล้ว กับสำเนาที่โปรแกรมคัดลอกเองในรอบที่ยังไม่ได้สลับ
//! ห้ามใช้ unsafe / unwrap / expect

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};

use super::home::{
    PARTS, all_there, beside, check_copy, copy_one, drop_empty, files_of, looks_same,
    make_junction, rename_wait, same_bytes, same_path, why,
};

const FILE: &str = "home-move.json";

/// โฟลเดอร์หนึ่งที่กำลังย้าย · link ตำแหน่งใน AppData · from ที่อยู่จริงก่อนย้าย · to ที่ใหม่
#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub(super) struct Part {
    pub link: PathBuf,
    pub from: PathBuf,
    pub to: PathBuf,
}

impl Part {
    /// เดิมเป็นทางเชื่อมอยู่แล้ว ย้ายต่อจากที่อื่น
    fn was_link(&self) -> bool {
        !same_path(&self.link, &self.from)
    }

    /// ที่พักของเดิมระหว่างสลับ
    pub fn old(&self) -> PathBuf {
        if self.was_link() {
            self.from.clone()
        } else {
            beside(&self.link, ".old")
        }
    }

    /// สลับไปที่ใหม่แล้วหรือยัง · ย้ายกลับ AppData ที่ใหม่คือตำแหน่ง link เอง
    fn switched(&self) -> bool {
        match fs::read_link(&self.link) {
            Ok(at) => same_path(&at, &self.to),
            Err(_) => {
                same_path(&self.to, &beside(&self.link, ".moving"))
                    && self.link.is_dir()
                    && !self.to.exists()
            }
        }
    }
}

/// จดก่อนเริ่มคัดลอก · จดไม่ได้ไม่ย้าย
pub(super) fn note(local: &Path, parts: &[Part]) -> Result<(), String> {
    let (at, tmp) = (local.join(FILE), local.join("home-move.json.partial"));
    let text = serde_json::to_vec_pretty(parts).map_err(|e| format!("จดใบงานย้ายที่เก็บไม่ได้ {e}"))?;
    fs::write(&tmp, text)
        .and_then(|()| fs::rename(&tmp, &at))
        .map_err(|e| why("จดใบงานย้ายที่เก็บ", &at, &e))
}

pub(super) fn done(local: &Path) {
    let _ = fs::remove_file(local.join(FILE));
}

/// โฟลเดอร์ที่ย้ายค้างอยู่ · ไม่มีใบงาน (ค้างจากรุ่นก่อน) ดูจากของเดิมที่เหลือโดยไม่มีตัวจริง
fn waiting(local: &Path) -> Vec<Part> {
    let noted = fs::read(local.join(FILE))
        .ok()
        .and_then(|b| serde_json::from_slice::<Vec<Part>>(&b).ok());
    noted.unwrap_or_else(|| {
        PARTS
            .iter()
            .map(|p| local.join(p))
            .filter(|link| fs::symlink_metadata(link).is_err() && beside(link, ".old").is_dir())
            .map(|link| Part {
                from: link.clone(),
                to: link.clone(),
                link,
            })
            .collect()
    })
}

/// เก็บงานย้ายที่ค้างให้จบ · สลับไปแล้วเก็บตกแล้วลบของเดิม ยังไม่สลับคืนที่เดิมแล้วลบสำเนา
/// ทำไม่ได้ (เช่นไดรฟ์ไม่ได้ต่อ) ใบงานยังอยู่ ลองใหม่ตอนเปิดครั้งหน้า
pub(super) fn finish(local: &Path) -> Result<(), String> {
    let bad: Vec<String> = waiting(local)
        .iter()
        .filter_map(|p| settle_one(p).err())
        .collect();
    if bad.is_empty() {
        done(local);
        return Ok(());
    }
    Err(bad.join(" · "))
}

fn settle_one(p: &Part) -> Result<(), String> {
    let old = p.old();
    if p.switched() {
        if !old.is_dir() {
            return Ok(());
        }
        catch_up(&old, &p.link).map_err(|e| format!("{e} ไฟล์ที่ยังไม่ได้ย้ายอยู่ที่ {}", old.display()))?;
        return drop_old(p, &old);
    }
    back(p)?;
    if same_path(&p.to, &p.link) || !p.to.exists() {
        return Ok(());
    }
    if !p.link.is_dir() {
        return Err(format!("{} เปิดไม่ได้ ไดรฟ์อาจถอดออกอยู่", p.from.display()));
    }
    fs::remove_dir_all(&p.to).map_err(|e| why("ลบสำเนา", &p.to, &e))?;
    if !p.to.starts_with(p.link.parent().unwrap_or(&p.link)) {
        drop_empty(&p.to, 3);
    }
    Ok(())
}

/// ลบของเดิมหลังดูซ้ำว่าที่ใหม่มีครบ
pub(super) fn drop_old(p: &Part, old: &Path) -> Result<(), String> {
    if !all_there(old, &p.link) {
        return Err(format!("ที่ใหม่ยังไม่ครบ ของเดิมอยู่ที่ {}", old.display()));
    }
    fs::remove_dir_all(old).map_err(|e| why("ลบของเดิมที่", old, &e))?;
    if p.was_link() {
        drop_empty(old, 3);
    }
    Ok(())
}

/// คืนตำแหน่งเดิมให้เหมือนก่อนสลับ
pub(super) fn back(p: &Part) -> Result<(), String> {
    let old = p.old();
    if p.was_link() {
        if fs::read_link(&p.link).is_ok_and(|at| same_path(&at, &p.from)) {
            return Ok(());
        }
        clear_way(&p.link, &old)?;
        return make_junction(&p.link, &p.from);
    }
    if !old.is_dir() {
        return Ok(());
    }
    clear_way(&p.link, &old)?;
    rename_wait(&old, &p.link)
}

/// เอาของที่ขวางตำแหน่ง link ออก · คำสั่งอื่นสร้างโฟลเดอร์ขึ้นมาตอนตำแหน่งนี้ว่างอยู่ชั่วครู่
/// ไฟล์ที่ into ยังไม่มีย้ายตามไปด้วย ชื่อซ้ำแต่เนื้อไม่ตรงเก็บทั้งโฟลเดอร์ไว้ข้าง ๆ ชื่อ .made ไม่ลบทิ้ง
pub(super) fn clear_way(link: &Path, into: &Path) -> Result<(), String> {
    if fs::symlink_metadata(link).is_err() {
        return Ok(());
    }
    if fs::read_link(link).is_ok() {
        return fs::remove_dir(link).map_err(|e| why("ถอดทางเชื่อม", link, &e));
    }
    let mut clash = false;
    for (rel, _) in files_of(link)? {
        let (a, b) = (link.join(&rel), into.join(&rel));
        if b.exists() {
            clash |= !same_bytes(&a, &b).unwrap_or(false);
        } else {
            copy_one(&a, &b)?;
        }
    }
    if !clash {
        return fs::remove_dir_all(link).map_err(|e| why("ลบ", link, &e));
    }
    let aside = (1..)
        .map(|n| beside(link, &format!(".made{n}")))
        .find(|p| !p.exists())
        .unwrap_or_else(|| beside(link, ".made"));
    rename_wait(link, &aside)
}

/// ที่ใหม่ถูกแก้หลังสลับแล้ว · ไดรฟ์ FAT32 จดเวลาเป็นเลขคู่ของวินาทีและปัดขึ้น จึงเผื่อสองวินาที ไดรฟ์อื่นเทียบตรง ๆ
fn saved_later(old: &Path, new: &Path) -> bool {
    let when = |p: &Path| fs::metadata(p).and_then(|m| m.modified()).ok();
    let (Some(a), Some(b)) = (when(old), when(new)) else {
        return false;
    };
    let rounded = b
        .duration_since(UNIX_EPOCH)
        .is_ok_and(|at| at.as_secs() % 2 == 0 && at.subsec_nanos() == 0);
    let spare = Duration::from_secs(if rounded { 2 } else { 0 });
    b.duration_since(a).is_ok_and(|later| later > spare)
}

/// เก็บไฟล์ที่เพิ่มหรือเปลี่ยนระหว่างคัดลอก · หลังสลับแล้วที่ใหม่ถูกเขียนต่อได้ ไฟล์ที่ที่ใหม่ใหม่กว่าไม่แตะ
pub(super) fn catch_up(old: &Path, link: &Path) -> Result<(), String> {
    for (rel, _) in files_of(old)? {
        let (a, b) = (old.join(&rel), link.join(&rel));
        if !looks_same(&a, &b) && !saved_later(&a, &b) {
            check_copy(&a, &b)?;
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "home_left_tests.rs"]
mod tests;
