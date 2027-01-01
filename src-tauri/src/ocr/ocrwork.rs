//! งาน OCR ที่ทำค้างไว้ เก็บลงไฟล์ระหว่างอ่าน ปิดโปรแกรมแล้วเปิดซับเดิมทำต่อได้ (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 172)
//! เดิมผลอยู่ในหน่วยความจำอย่างเดียว อ่านไปครึ่งเรื่องแล้วโปรแกรมปิด ต้องอ่านใหม่ทั้งหมด
//! เนื้อในเป็นของหน้าจอ (src/lib/ocr/keep.ts) ฝั่งนี้เก็บกับคืนให้ตรงไฟล์ ไม่แตะไฟล์ซับและไฟล์หนัง
//!
//! งานผูกกับที่อยู่ เลขประจำไฟล์ และแทร็ก ไม่ผูกกับขนาดหรือเวลาแก้ ใส่ปกหรือเปลี่ยนชื่อแล้วงานไม่หาย (BUGS ข้อ 1525)
//! 🔴 เป็นซับเดิมจริงไหม หน้าจอตัดสินจากภาพซับทุกภาพ ฝั่งนี้คืนทุกงานที่เข้าข่าย ตรงที่สุดมาก่อน
use std::path::{Path, PathBuf};

use serde::de::IgnoredAny;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

use crate::app::actlog;
use crate::app::moved::Pair;
use crate::app::winutil::lasting_id;
use crate::scene::key;

/// เก็บไว้กี่เรื่อง เกินแล้วทิ้งเรื่องที่ไม่ได้แตะนานสุด
const KEEP: usize = 30;

/// บรรทัดแรกของไฟล์งาน บรรทัดที่เหลือคือเนื้องานของหน้าจอ
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
struct Head {
    path: String,
    ff: u64,
    /// ไม่มีคือตอนเก็บเปิดไฟล์ซับไม่ได้
    id: Option<String>,
}

fn named(dir: &Path, seed: &str, ext: &str) -> PathBuf {
    let name = crate::media::probe::hex(&Sha256::digest(seed.as_bytes()));
    dir.join(format!("{}.{ext}", &name[..24]))
}

fn slot(dir: &Path, path: &str, ff: u64) -> PathBuf {
    named(dir, &format!("{}|{ff}", key(path)), "work")
}

/// ชื่อไฟล์งานของรุ่น 0.14.9 ผูกกับขนาดและเวลาแก้ เนื้องานล้วนไม่มีบรรทัดหัว
fn old_slot(dir: &Path, path: &str, ff: u64) -> Option<PathBuf> {
    let m = std::fs::metadata(path).ok()?;
    let changed = m.modified().ok()?;
    let changed = changed.duration_since(std::time::UNIX_EPOCH).ok()?;
    let seed = format!("{path}|{ff}|{}|{}", m.len(), changed.as_secs());
    Some(named(dir, &seed, "json"))
}

fn write(dir: &Path, head: &Head, work: &str) -> Result<(), String> {
    let to = slot(dir, &head.path, head.ff);
    let first = serde_json::to_string(head).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let (part, bak) = (to.with_extension("partial"), to.with_extension("bak"));
    crate::app::outfile::write_synced(&part, format!("{first}\n{work}").as_bytes())
        .and_then(|()| {
            // ของรอบก่อนเก็บเป็น .bak ไฟดับแล้วไฟล์หลักใช้ไม่ได้ยังมีของเมื่อสามวินาทีก่อน (BUGS ข้อ 1526)
            if to.exists() {
                std::fs::rename(&to, &bak)?;
            }
            std::fs::rename(&part, &to)
        })
        .map_err(|e| format!("เก็บผล OCR ที่ทำค้างไว้ไม่ได้ {e}"))
}

fn save(dir: &Path, path: &str, ff: u64, work: &str) -> Result<(), String> {
    let head = Head {
        path: path.into(),
        ff,
        id: lasting_id(Path::new(path)),
    };
    write(dir, &head, work)?;
    if let Some(old) = old_slot(dir, path, ff) {
        let _ = std::fs::remove_file(old);
    }
    prune(dir);
    Ok(())
}

/// ไฟล์งานทุกไฟล์ เก่าสุดก่อน
fn files(dir: &Path) -> Vec<PathBuf> {
    let all = std::fs::read_dir(dir).into_iter().flatten().flatten();
    let mut all: Vec<_> = all
        .map(|e| (e.metadata().and_then(|m| m.modified()).ok(), e.path()))
        .filter(|(_, p)| {
            p.extension()
                .is_some_and(|x| x == "work" || x == "json" || x == "bak")
        })
        // ไฟล์หลักหายไปเหลือแต่ .bak นับเป็นงานเดียวกัน
        .map(|(at, p)| {
            let main = p.with_extension("work");
            (
                at,
                if p.extension().is_some_and(|x| x == "bak") {
                    main
                } else {
                    p
                },
            )
        })
        .collect();
    all.sort_by(|a, b| a.1.cmp(&b.1).then(b.0.cmp(&a.0)));
    all.dedup_by(|a, b| a.1 == b.1);
    all.sort();
    all.into_iter().map(|(_, path)| path).collect()
}

fn read(file: &Path) -> Option<(Head, String)> {
    read_one(file).or_else(|| read_one(&file.with_extension("bak")))
}

fn read_one(file: &Path) -> Option<(Head, String)> {
    let all = std::fs::read_to_string(file).ok()?;
    let (first, work) = all.split_once('\n')?;
    Some((serde_json::from_str(first).ok()?, whole(work)?))
}

/// เขียนค้างครึ่งไฟล์ไม่ใช่งานที่ทำต่อได้
fn whole(work: &str) -> Option<String> {
    serde_json::from_str::<IgnoredAny>(work).ok()?;
    Some(work.to_string())
}

/// งานของไฟล์นี้ แทร็กนี้มาก่อน แล้วแทร็กอื่นของไฟล์เดียวกัน (เติมเสียงแล้วเลขแทร็กซับเลื่อน)
fn load(dir: &Path, path: &str, ff: u64) -> Vec<String> {
    let id = lasting_id(Path::new(path));
    let mut mine: Vec<(Head, String)> = files(dir)
        .iter()
        .rev()
        .filter_map(|file| read(file))
        .filter(|(head, _)| key(&head.path) == key(path) || (id.is_some() && head.id == id))
        .collect();
    mine.sort_by_key(|(head, _)| (head.ff != ff, key(&head.path) != key(path)));
    let old = old_slot(dir, path, ff).and_then(|file| std::fs::read_to_string(file).ok());
    let old = old.and_then(|work| whole(&work));
    mine.into_iter().map(|(_, work)| work).chain(old).collect()
}

/// ไฟล์ที่โปรแกรมเปลี่ยนชื่อ ย้าย หรือห่อใหม่ คู่ละ (ที่เดิม ที่สุดท้าย) ทุกคู่พร้อมกัน · คืนจำนวนงานที่ตามไป
fn moved(dir: &Path, ends: &[Pair]) -> Result<usize, String> {
    let mut going = vec![];
    for file in files(dir) {
        let Some((head, work)) = read(&file) else {
            continue;
        };
        if let Some((_, to)) = ends.iter().find(|(from, _)| key(from) == key(&head.path)) {
            going.push((file, head, work, to));
        }
    }
    // เขียนครบก่อนลบของเดิม สองไฟล์สลับชื่อกันจะได้ไม่ทับกัน
    let mut kept = vec![];
    for (_, head, work, to) in &going {
        let head = Head {
            path: (*to).clone(),
            ff: head.ff,
            id: lasting_id(Path::new(to)),
        };
        write(dir, &head, work)?;
        kept.push(slot(dir, to, head.ff));
    }
    for (file, ..) in going.iter().filter(|(file, ..)| !kept.contains(file)) {
        let _ = std::fs::remove_file(file);
        let _ = std::fs::remove_file(file.with_extension("bak"));
    }
    Ok(going.len())
}

pub fn followed(app: &AppHandle, ends: &[Pair]) {
    if let Err(why) = dir_of(app).and_then(|dir| moved(&dir, ends)) {
        actlog::note("ย้ายงาน OCR ที่ทำค้างตามไฟล์ไม่ได้", &why);
    }
}

fn prune(dir: &Path) {
    let all = files(dir);
    for old in &all[..all.len().saturating_sub(KEEP)] {
        let _ = std::fs::remove_file(old);
        let _ = std::fs::remove_file(old.with_extension("bak"));
    }
}

fn dir_of(app: &AppHandle) -> Result<PathBuf, String> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    Ok(local.join("ocr-work"))
}

#[tauri::command(async)]
pub fn ocr_work_save(app: AppHandle, path: &str, ff: u64, work: &str) -> Result<(), String> {
    save(&dir_of(&app)?, path, ff, work)
}

/// ผลที่ทำค้างไว้ที่อาจเป็นของซับนี้ · ไม่มีหรืออ่านไม่ได้คืนว่าง เริ่มงานใหม่ได้ตามปกติ
#[tauri::command(async)]
pub fn ocr_work_load(app: AppHandle, path: &str, ff: u64) -> Result<Vec<String>, String> {
    Ok(load(&dir_of(&app)?, path, ff))
}

#[cfg(test)]
#[path = "ocrwork_tests.rs"]
mod tests;
